// What the Boss leaves on the desk that can hurt you, apart from his own body (src/bossFight.ts decides when):
//   WAVES    a slam's shockwave: a thin ring of dust and fire rolling out across the desk. It hurts only at desk height,
//            in a thin band: jump it as it passes.
//   ROLLERS  his fountain pen and his cigar (assets/models/roll-*.glb, cut from the set's own models), swatted so they
//            roll across the desk from one edge to the other, side by side so they cover its whole depth: jump them.
//   BURNS    places on fire: where a stamp landed, where a flicked ember fell, the burning papers of phase 2, the edges
//            of the desk in phase 3. Standing in one hurts.
//   EMBERS   burning things he flicks onto the desk (a warning ring where each will fall). One in each volley burns a
//            cold white-blue and stays lying there: walk into it and press E to send it back into his face.
//   SHOT     the cold ember on its way back to him.
// Everything is pooled (made once, parked out of sight when unused). Each client runs these for its own player only.
import {
  Billboard, BillboardMode, engine, Entity, GltfContainer, ParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace,
  Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { emitter, emitterOn } from './budget'
import { burst, decal, lay, paint, park, quad, sfx, TEX, warnCloser, warnLane, warnRing } from './fightFx'
import { DESK } from './office'

/** half the desk's size (from its middle) */
export const EDGE_X = 25
export const EDGE_Z = 10
/** the invisible wall at the back of the desk, in front of his chest (bossFight.ts): nobody stands behind it */
export const BACK_Z = DESK.z + 9.3
export type Hurt = (from: Vector3, power: number, what: string) => void

const flat = (a: Vector3, x: number, z: number) => Math.hypot(a.x - x, a.z - z)
const feet = (p: Vector3) => p.y - DESK.y
const onDesk = (p: Vector3) => Math.abs(p.x - DESK.x) < EDGE_X + 0.5 && Math.abs(p.z - DESK.z) < EDGE_Z + 0.5 && p.y > DESK.y - 1

// ───────────────────────── waves ─────────────────────────
type Wave = { x: number; z: number; r: number; speed: number; delay: number; max: number; ring: Entity; dust: Entity[]; hit: boolean; live: boolean; near: boolean }
const waves: Wave[] = []
const WAVE_BAND = 0.75 // half the band that hurts
const WAVE_HIGH = 0.45 // feet higher than this over the desk clear it
const DUST = 12

/** A shockwave from (x, z), starting after `delay`, rolling out at `speed` m/s across the whole desk. */
export function spawnWave(x: number, z: number, speed: number, delay = 0): void {
  let w = waves.find((q) => !q.live)
  if (!w) {
    const ring = quad(TEX('closer'), Color3.create(1, 0.55, 0.2), 4.2, 1)
    const dust: Entity[] = []
    for (let i = 0; i < DUST; i++) {
      const d = quad(TEX('smoke'), Color3.create(0.75, 0.55, 0.38), 0.5, 0.75)
      Billboard.create(d, { billboardMode: BillboardMode.BM_Y })
      dust.push(d)
    }
    w = { x, z, r: 0, speed, delay, max: 0, ring, dust, hit: false, live: true, near: false }
    waves.push(w)
  }
  // far enough to pass the desk's farthest corner
  const cx = Math.max(Math.abs(x - (DESK.x - EDGE_X)), Math.abs(x - (DESK.x + EDGE_X)))
  const cz = Math.max(Math.abs(z - (DESK.z - EDGE_Z)), Math.abs(z - (DESK.z + EDGE_Z)))
  Object.assign(w, { x, z, r: 0.5, speed, delay, max: Math.hypot(cx, cz) + 1, hit: false, live: true, near: false })
}

function runWaves(dt: number, p: Vector3 | null, hurt: Hurt): void {
  for (const w of waves) {
    if (!w.live) continue
    if (w.delay > 0) {
      w.delay -= dt
      continue
    }
    const before = w.r
    w.r += w.speed * dt
    if (w.r > w.max) {
      w.live = false
      park(w.ring)
      for (const d of w.dust) park(d)
      continue
    }
    lay(w.ring, w.x, w.z, w.r * 2, w.r * 2, 0, 0.1)
    // a curtain of dust stands on the ring (only where the ring is over the desk)
    for (let i = 0; i < DUST; i++) {
      const a = (i / DUST) * Math.PI * 2 + w.r * 0.05
      const x = w.x + Math.cos(a) * w.r
      const z = w.z + Math.sin(a) * w.r
      const tr = Transform.getMutable(w.dust[i])
      if (Math.abs(x - DESK.x) > EDGE_X || Math.abs(z - DESK.z) > EDGE_Z) {
        tr.scale = Vector3.Zero()
        continue
      }
      tr.position = Vector3.create(x, DESK.y + 0.55, z)
      tr.rotation = Quaternion.Identity()
      const s = 1.6 + Math.min(1.2, w.r * 0.04)
      tr.scale = Vector3.create(s * 1.4, s * 0.8, 1)
    }
    if (!p || w.hit || !onDesk(p)) continue
    const d = flat(p, w.x, w.z)
    if (!w.near && d - w.r < 7 && d > w.r) {
      w.near = true
      console.log('[fight] wave near')
    }
    if (d > before - WAVE_BAND && d < w.r + WAVE_BAND && feet(p) < WAVE_HIGH) {
      w.hit = true
      hurt(Vector3.create(w.x, DESK.y, w.z), 0.8, 'wave')
    }
  }
}

// ───────────────────────── rollers ─────────────────────────
type Kind = 'pen' | 'cigar'
type Roller = { kind: Kind; e: Entity; lane: Entity; z: number; x: number; y: number; dir: number; speed: number; delay: number; ang: number; hit: boolean; live: boolean; near: boolean }
const rollers: Roller[] = []
const ROLL = { pen: { src: 'assets/models/roll-pen.glb', scale: 1.6, r: 0.33, len: 4.4 }, cigar: { src: 'assets/models/roll-cigar.glb', scale: 1.5, r: 0.36, len: 4.3 } }
const WARN_T = 1.0 // seconds a lane shows before its roller comes
/** what stands on the desk (office.ts `solid`): a roller bumps over it */
const PROPS = [
  { x: DESK.x - 13, z: DESK.z + 1, hw: 2.2, hd: 2.2, top: 0.9 }, // the lamp's foot
  { x: DESK.x + 19, z: DESK.z + 1.5, hw: 2.6, hd: 2.6, top: 2.4 }, // the telephone
  { x: DESK.x - 8.5, z: DESK.z + 6, hw: 1.85, hd: 1.85, top: 0.7 }, // the ashtray
  { x: DESK.x + 12.5, z: DESK.z + 6.8, hw: 1.2, hd: 1.2, top: 2 } // the mug
]
/** the lanes a rack of rollers takes, side by side, from the front edge to his chin (their middles) */
export const LANES = [DESK.z - 7.15, DESK.z - 2.45, DESK.z + 2.25, DESK.z + 6.95]

/** A roller in the lane centred on z, coming from the left (dir 1) or right (dir -1) edge, after `delay`. */
export function spawnRoller(kind: Kind, z: number, dir: number, speed: number, delay: number): void {
  let r = rollers.find((q) => !q.live && q.kind === kind)
  if (!r) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z), scale: Vector3.Zero() })
    GltfContainer.create(e, { src: ROLL[kind].src })
    r = { kind, e, lane: warnLane(), z, x: 0, y: 0, dir, speed, delay, ang: 0, hit: false, live: true, near: false }
    rollers.push(r)
  }
  Object.assign(r, { z, dir, speed, delay: delay + WARN_T, x: DESK.x - dir * (EDGE_X + 2), y: DESK.y + ROLL[kind].r, ang: Math.random() * 360, hit: false, live: true, near: false })
}

function runRollers(dt: number, p: Vector3 | null, hurt: Hurt): void {
  for (const r of rollers) {
    if (!r.live) continue
    const k = ROLL[r.kind]
    if (r.delay > 0) {
      r.delay -= dt
      // its lane lights up at the edge it will come from, chevrons pointing the way it will roll
      if (r.delay < WARN_T) {
        const len = 14
        lay(r.lane, DESK.x - r.dir * (EDGE_X - len / 2), r.z, k.len, len, r.dir > 0 ? -90 : 90, 0.08)
      } else park(r.lane)
      if (r.delay <= 0) {
        park(r.lane)
        sfx('whoosh', Vector3.create(r.x, DESK.y + 1, r.z), 0.6, 0.7 + Math.random() * 0.2)
      }
      continue
    }
    r.x += r.dir * r.speed * dt
    r.ang += ((r.speed * dt) / k.r) * (180 / Math.PI)
    // bump over whatever stands on the desk
    let floor = 0
    for (const b of PROPS) if (Math.abs(r.z - b.z) < b.hd + k.len / 2 && Math.abs(r.x - b.x) < b.hw + k.r) floor = Math.max(floor, b.top)
    const past = Math.abs(r.x - DESK.x) > EDGE_X
    const want = past ? r.y - DESK.y - 6 * dt * 3 : floor + k.r
    r.y = past ? r.y - 9 * dt : DESK.y + (r.y - DESK.y + (want - (r.y - DESK.y)) * Math.min(1, dt * 14))
    const tr = Transform.getMutable(r.e)
    tr.position = Vector3.create(r.x, r.y, r.z)
    tr.scale = Vector3.create(k.scale, k.scale, k.scale)
    // its length lies along z; it turns about that axis as it rolls
    tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, 0, -r.dir * r.ang), Quaternion.fromEulerDegrees(0, 90, 0))
    if (r.y < DESK.y - 12 || Math.abs(r.x - DESK.x) > EDGE_X + 10) {
      r.live = false
      park(r.e)
      continue
    }
    if (!p || r.hit || !onDesk(p)) continue
    // (logged for the test bot: a roller in this player's lane about to reach them)
    if (!r.near && Math.abs(p.z - r.z) < k.len / 2 + 0.3 && (p.x - r.x) * r.dir > 0 && (p.x - r.x) * r.dir < 14) {
      r.near = true
      console.log('[fight] roller near')
    }
    if (Math.abs(p.z - r.z) < k.len / 2 + 0.3 && Math.abs(p.x - r.x) < k.r + 0.4 && p.y - r.y < k.r * 0.55) {
      r.hit = true
      hurt(Vector3.create(r.x - r.dir * 2, DESK.y, p.z), 0.8, 'roll')
    }
  }
}

// ───────────────────────── burns ─────────────────────────
type Burn = { e: Entity; glow: Entity; x: number; z: number; r: number; left: number; on: number; live: boolean; kind: string }
const burns: Burn[] = []
const BURN_GRACE = 0.25

function burnEmitter(e: Entity, r: number, cold = false) {
  emitter(e, {
    active: false, loop: true, rate: 26 + r * 10, maxParticles: 60, lifetime: 0.9, gravity: -1,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(r * 1.3, 0.2, r * 1.3) }),
    initialVelocitySpeed: { start: 0.2, end: 0.8 }, additionalForce: Vector3.create(0, 3.4, 0),
    initialSize: { start: 0.9, end: 1.7 }, sizeOverTime: { start: 0.8, end: 1.6 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 70),
    initialColor: cold ? { start: Color4.create(0.85, 0.95, 1, 1), end: Color4.create(0.55, 0.8, 1, 1) } : { start: Color4.create(1, 0.92, 0.75, 1), end: Color4.create(1, 0.7, 0.45, 1) },
    colorOverTime: cold ? { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.3, 0.55, 1, 0) } : { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.75, 0.22, 0.06, 0) },
    texture: { src: TEX('flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 64 / 0.9 },
    blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
}

/** Fire on the desk at (x, z), `r` metres round, for `life` seconds (Infinity: until cleared). */
export function spawnBurn(x: number, z: number, r: number, life: number, kind = 'fire'): void {
  let b = burns.find((q) => !q.live)
  if (!b) {
    if (burns.length >= 10) {
      // the oldest gives way
      b = burns.filter((q) => q.left !== Infinity).sort((a, c) => a.left - c.left)[0]
      if (!b) return
    } else {
      const e = engine.addEntity()
      Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
      burnEmitter(e, 2.4)
      b = { e, glow: quad(TEX('glow'), Color3.create(1, 0.45, 0.12), 2.4, 0.8), x, z, r, left: life, on: 0, live: true, kind }
      burns.push(b)
    }
  }
  Object.assign(b, { x, z, r, left: life, on: 0, live: true, kind })
  Transform.getMutable(b.e).position = Vector3.create(x, DESK.y + 0.15, z)
  emitterOn(b.e, true)
  lay(b.glow, x, z, r * 2.8, r * 2.8, 0, 0.12)
  decal('scorch', x, z, r * 2.2, Math.min(life, 30))
}
/** is something burning within r of (x, z)? */
export function burningAt(x: number, z: number, r: number): boolean {
  return burns.some((b) => b.live && Math.hypot(b.x - x, b.z - z) < b.r + r)
}
export function clearBurns(kind?: string): void {
  for (const b of burns) {
    if (!b.live || (kind && b.kind !== kind)) continue
    b.live = false
    emitterOn(b.e, false)
    park(b.glow)
  }
}

function runBurns(dt: number, p: Vector3 | null, hurt: Hurt): void {
  for (const b of burns) {
    if (!b.live) continue
    b.left -= dt
    if (b.left <= 0) {
      b.live = false
      emitterOn(b.e, false)
      park(b.glow)
      continue
    }
    if (!p || !onDesk(p)) continue
    if (flat(p, b.x, b.z) < b.r && feet(p) < 1.2) {
      b.on += dt
      if (b.on > BURN_GRACE) {
        b.on = 0
        hurt(Vector3.create(b.x, DESK.y, b.z), 0.7, 'burn')
      }
    } else b.on = 0
  }
}

// ── the burning edges of phase 3: a band along the front and both sides ──
let edges: Entity[] = []
let edgesOn = false
export const EDGE_BAND = 2.2
export function burningEdges(on: boolean): void {
  if (!edges.length) {
    const strip = (x: number, z: number, w: number, d: number) => {
      const e = engine.addEntity()
      Transform.create(e, { position: Vector3.create(x, DESK.y + 0.2, z) })
      emitter(e, {
        active: false, loop: true, rate: Math.min(90, (w * d) / 1.2), maxParticles: 110, lifetime: 1.0, gravity: -1.3,
        simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
        shape: ParticleSystem.Shape.Box({ size: Vector3.create(w, 0.3, d) }),
        initialVelocitySpeed: { start: 0.2, end: 1 }, additionalForce: Vector3.create(0, 3.6, 0),
        initialSize: { start: 1.2, end: 2.2 }, sizeOverTime: { start: 0.8, end: 1.7 },
        initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 60),
        initialColor: { start: Color4.create(1, 0.92, 0.75, 1), end: Color4.create(1, 0.7, 0.45, 1) },
        colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.7, 0.2, 0.06, 0) },
        texture: { src: TEX('flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 64 },
        blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
      })
      return e
    }
    edges = [
      strip(DESK.x, DESK.z - EDGE_Z + EDGE_BAND / 2, EDGE_X * 2, EDGE_BAND),
      strip(DESK.x - EDGE_X + EDGE_BAND / 2, DESK.z, EDGE_BAND, EDGE_Z * 2 - 1),
      strip(DESK.x + EDGE_X - EDGE_BAND / 2, DESK.z, EDGE_BAND, EDGE_Z * 2 - 1)
    ]
  }
  edgesOn = on
  for (const e of edges) emitterOn(e, on)
}
let edgeOn = 0
function runEdges(dt: number, p: Vector3 | null, hurt: Hurt): void {
  if (!edgesOn || !p || !onDesk(p) || feet(p) > 1.2) {
    edgeOn = 0
    return
  }
  const fromFront = p.z - (DESK.z - EDGE_Z)
  const fromSide = EDGE_X - Math.abs(p.x - DESK.x)
  if (fromFront < EDGE_BAND || fromSide < EDGE_BAND) {
    edgeOn += dt
    if (edgeOn > BURN_GRACE) {
      edgeOn = 0
      // thrown back toward the middle
      hurt(Vector3.create(p.x + (fromSide < EDGE_BAND ? Math.sign(p.x - DESK.x) * 3 : 0), DESK.y, fromFront < EDGE_BAND ? p.z - 3 : p.z), 0.8, 'edge')
    }
  } else edgeOn = 0
}

// ───────────────────────── embers ─────────────────────────
type Ember = {
  ball: Entity; mark: Entity; closer: Entity; from: Vector3; x: number; z: number; t: number; delay: number; flight: number
  cold: boolean; life: number; live: boolean; landed: boolean
}
const embers: Ember[] = []
const EMBER_R = 2.4
const COLD = Color3.create(0.6, 0.85, 1)
const HOT = Color3.create(1, 0.5, 0.15)
let coldFire: Entity | null = null

/** A burning thing flicked from `from` to (x, z): lands after delay + flight. `cold`: the one you can send back, lying
 *  there `life` seconds. */
export function spawnEmber(from: Vector3, x: number, z: number, delay: number, flight: number, cold: boolean, life: number): void {
  let m = embers.find((q) => !q.live)
  if (!m) {
    const ball = quad(TEX('glow'), HOT, 1.2, 1)
    Billboard.create(ball, { billboardMode: BillboardMode.BM_ALL })
    m = { ball, mark: warnRing(), closer: warnCloser(), from, x, z, t: 0, delay, flight, cold, life, live: true, landed: false }
    embers.push(m)
  }
  Object.assign(m, { from, x, z, t: 0, delay, flight, cold, life, live: true, landed: false })
}
/** the cold ember lying on the desk now, if any (you can send it back) */
export function coldEmber(): { x: number; z: number; left: number } | null {
  const m = embers.find((q) => q.live && q.cold && q.landed)
  return m ? { x: m.x, z: m.z, left: m.life } : null
}
/** pick the cold ember up (it is gone from the desk); returns where it was */
export function takeColdEmber(): Vector3 | null {
  const m = embers.find((q) => q.live && q.cold && q.landed)
  if (!m) return null
  m.live = false
  park(m.ball)
  if (coldFire) emitterOn(coldFire, false)
  return Vector3.create(m.x, DESK.y + 1, m.z)
}
export function clearEmbers(): void {
  for (const m of embers) {
    m.live = false
    park(m.ball)
    park(m.mark)
    park(m.closer)
  }
  if (coldFire) emitterOn(coldFire, false)
}

function runEmbers(dt: number, p: Vector3 | null, hurt: Hurt): void {
  for (const m of embers) {
    if (!m.live) continue
    m.t += dt
    if (!m.landed) {
      const k = (m.t - m.delay) / m.flight
      // the mark where it will fall, a ring closing on it
      const c = Math.max(0, Math.min(1, m.t / (m.delay + m.flight)))
      lay(m.mark, m.x, m.z, EMBER_R * 2, EMBER_R * 2, 0, 0.07)
      lay(m.closer, m.x, m.z, EMBER_R * 2 * (2.2 - 1.2 * c), EMBER_R * 2 * (2.2 - 1.2 * c), 0, 0.09)
      if (k < 0) {
        park(m.ball)
        continue
      }
      const to = Vector3.create(m.x, DESK.y + 0.6, m.z)
      const at = Vector3.lerp(m.from, to, Math.min(1, k))
      const tr = Transform.getMutable(m.ball)
      tr.position = Vector3.create(at.x, at.y + Math.sin(Math.min(1, k) * Math.PI) * 7, at.z)
      tr.rotation = Quaternion.Identity()
      const s = m.cold ? 1.8 : 1.3
      tr.scale = Vector3.create(s, s, 1)
      if (k >= 1) {
        m.landed = true
        park(m.mark)
        park(m.closer)
        burst(to, 'embers', m.cold ? 0.5 : 0.8)
        sfx('fire', to, 0.7, m.cold ? 1.4 : 1.1)
        if (p && onDesk(p) && flat(p, m.x, m.z) < EMBER_R && feet(p) < 2) hurt(to, 0.8, 'ember')
        if (!m.cold) {
          m.live = false
          park(m.ball)
          spawnBurn(m.x, m.z, EMBER_R * 0.85, 2.6, 'ember')
        } else {
          // it lies there, burning cold: the one to send back
          console.log(`[fight] cold ember at ${m.x.toFixed(1)},${m.z.toFixed(1)}`)
          paintBall(m.ball, COLD, 1.1)
          if (!coldFire) {
            coldFire = engine.addEntity()
            Transform.create(coldFire, { position: to })
            burnEmitter(coldFire, 1.2, true)
          }
          Transform.getMutable(coldFire).position = Vector3.create(m.x, DESK.y + 0.2, m.z)
          emitterOn(coldFire, true)
        }
      } else paintBall(m.ball, m.cold ? COLD : HOT, m.cold ? 2.0 : 1.2)
      continue
    }
    // a cold one lying on the desk: it throbs, then fizzles out
    m.life -= dt
    const tr = Transform.getMutable(m.ball)
    const s = 0.9 + 0.2 * Math.sin(m.t * 7)
    tr.position = Vector3.create(m.x, DESK.y + 0.7, m.z)
    tr.scale = Vector3.create(s, s, 1)
    if (m.life <= 0) {
      m.live = false
      park(m.ball)
      if (coldFire) emitterOn(coldFire, false)
      burst(Vector3.create(m.x, DESK.y + 0.5, m.z), 'dust', 0.5)
    }
  }
}
const painted = new Map<Entity, string>()
/** recolour a glowing ball (one material write when its colour changes) */
function paintBall(e: Entity, c: Color3, glow: number) {
  const key = `${c.r},${c.g},${c.b}`
  if (painted.get(e) === key) return
  painted.set(e, key)
  paint(e, TEX('glow'), c, glow, 1)
}

// ───────────────────────── the shot back ─────────────────────────
type Shot = { e: Entity; from: Vector3; to: () => Vector3; t: number; len: number; done: () => void; live: boolean }
let shot: Shot | null = null
/** The cold ember flies from `from` to where `to()` says (his face, read every frame), then `done()`. */
export function spawnShot(from: Vector3, to: () => Vector3, len: number, done: () => void): void {
  if (!shot) {
    const e = quad(TEX('glow'), COLD, 6, 1)
    Billboard.create(e, { billboardMode: BillboardMode.BM_ALL })
    shot = { e, from, to, t: 0, len, done, live: true }
  }
  Object.assign(shot, { from, to, t: 0, len, done, live: true })
  sfx('whoosh', from, 1, 1.4)
}
function runShot(dt: number): void {
  if (!shot || !shot.live) return
  shot.t += dt
  const k = Math.min(1, shot.t / shot.len)
  const to = shot.to()
  const at = Vector3.lerp(shot.from, to, k * k * (3 - 2 * k))
  const tr = Transform.getMutable(shot.e)
  tr.position = Vector3.create(at.x, at.y + Math.sin(k * Math.PI) * 3, at.z)
  tr.scale = Vector3.create(3, 3, 1)
  if (k >= 1) {
    shot.live = false
    park(shot.e)
    shot.done()
  }
}

// ───────────────────────── all of it ─────────────────────────
export function clearHazards(): void {
  for (const w of waves) {
    w.live = false
    park(w.ring)
    for (const d of w.dust) park(d)
  }
  for (const r of rollers) {
    r.live = false
    park(r.e)
    park(r.lane)
  }
  clearEmbers()
  clearBurns()
}
/** One frame of every hazard; `p` is this client's player (null when it cannot be hurt now). */
export function runHazards(dt: number, p: Vector3 | null, hurt: Hurt): void {
  runWaves(dt, p, hurt)
  runRollers(dt, p, hurt)
  runBurns(dt, p, hurt)
  runEdges(dt, p, hurt)
  runEmbers(dt, p, hurt)
  runShot(dt)
}
