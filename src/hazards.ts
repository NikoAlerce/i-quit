// What the Boss leaves on the desk that can hurt you, apart from his own body (src/bossFight.ts decides when):
//   WAVES    a slam's shockwave: a wall of fire racing out across the desk, knee to waist high. It hurts only in a
//            thin band at the flames and below their height: jump it as it passes.
//   ROLLERS  his fountain pen and his cigar (assets/models/roll-*.glb, cut from the set's own models), swatted so they
//            roll across the desk from one edge to the other, side by side so they cover its whole depth: jump them.
//   BURNS    places on fire: where a stamp landed, where a flicked ember fell, the burning papers of phase 2, the edges
//            of the desk in phase 3. Standing in one hurts.
//   EMBERS   the burning stubs of his cigar he flicks onto the desk (scorch and cinders mark where each will fall).
//            One in each volley burns a cold white-blue and stays lying there: walk into it and press E to send it back
//            into his face.
//   SHOT     the cold stub on its way back to him, trailing fire.
//   (the waves are walls of fire, the embers the burning stubs of his cigar: see each section)
// Everything is pooled (made once, parked out of sight when unused). Each client runs these for its own player only.
import {
  engine, Entity, GltfContainer, GltfNodeModifiers, Material, MeshCollider, MeshRenderer, ParticleSystem, PBParticleSystem_BlendMode,
  PBParticleSystem_SimulationSpace, Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { emitter, emitterOn } from './budget'
import { Device, onDevice } from './device'
import { burst, decal, flash, lay, park, quad, sfx, stream, streamPlane, TEX, warnCloser, warnLane, warnRing } from './fightFx'
import { DESK } from './office'

/** half the desk's size (from its middle) */
export const EDGE_X = 25
export const EDGE_Z = 10
/** the invisible wall at the back of the desk, in front of his chest (bossFight.ts): nobody stands behind it */
export const BACK_Z = DESK.z + 9.3
/** where the fight is fought: a glowing line across the desk and down both sides that nobody crosses while he fights
 *  (bossFight.ts). Everything he does reaches every spot inside it; the front of the desk beyond it is out of his
 *  reach (slid forward, his fists land 15.6 m at most from his pivot, his forearm sweeps 16.5 m to each side); his
 *  slumped forearms, the way up to his skull, lie inside it. */
export const FRONT_Z = DESK.z - 4
export const SIDE_X = 16
export type Hurt = (from: Vector3, power: number, what: string) => void

const flat = (a: Vector3, x: number, z: number) => Math.hypot(a.x - x, a.z - z)
// ── the jump against what passes: the fight's jump (bossFight.ts JUMP_FIGHT) measured in the Explorer goes 1.42 m up
// and 0.77 s in the air (so its gravity is 19.2). Whatever runs, rolls or sweeps along the desk hurts feet lower than
// the height that a jump clears for only DODGE_WINDOW seconds in all: a jump started that much early or late (in all)
// still clears it; more, and it hurts. `d` is the time the thing takes to pass over one spot.
export const JUMP_APEX = 1.42
export const JUMP_G = 19.2
export const DODGE_WINDOW = 0.3
/** the window by phase: room while you learn him, the most in phase 2 (stamps, waves and sweeps together), a little less at the end */
const WINDOW_BY_PHASE = [0.3, 0.4, 0.42, 0.36]
let dodgeWindow = DODGE_WINDOW
/** the phase the hazards are tuned for (the window above; phase 1's shockwaves stand lower) */
let hzPhase = 1
export function hazardsPhase(ph: number): void {
  hzPhase = ph
  dodgeWindow = WINDOW_BY_PHASE[ph] ?? DODGE_WINDOW
}
export function clearHeight(d: number): number {
  const h = (dodgeWindow + d) / 2
  // (never under 0.6 m: a thing that passes so slowly that no jump stays over it that long is not jumped, it is run from)
  return Math.max(0.6, JUMP_APEX - (JUMP_G * h * h) / 2)
}
const feet = (p: Vector3) => p.y - DESK.y
const onDesk = (p: Vector3) => Math.abs(p.x - DESK.x) < EDGE_X + 0.5 && Math.abs(p.z - DESK.z) < EDGE_Z + 0.5 && p.y > DESK.y - 1

// ───────────────────────── waves ─────────────────────────
// A wall of fire racing out across the desk: a ring of standing flames (a curtain of fire, fx-curtain by
// tools/make_vfx.py, on panels laid end to end round the ring, the picture running on unbroken from one to the next and
// drifting slowly along it), its light and a charred trail on the wood under it (fx-firering), sparks thrown up and
// dust kicked out along it. Only the stretch over the desk burns. What hurts is what is drawn: a band WAVE_BAND either
// side of the flames, up to the height a jump clears for 0.3 s (clearHeight).
type Wave = {
  x: number; z: number; r: number; speed: number; delay: number; max: number; ring: Entity; segs: Entity[]; back: Entity[]; sparks: Entity[]; dust: Entity[]
  hit: boolean; live: boolean; near: boolean; turn: number
  /** its two rings of panels (fewer, wider ones on a phone) */
  rf: Ring; rb: Ring
}
// (a panel's picture is laid by index, so a wave's panels go round the ring in order from where it starts: w.turn)
const waves: Wave[] = []
const WAVE_BAND = 0.75 // half the band that hurts
// two rings of panels: the front (narrow panels, so the ring stays round at every radius) and, just behind it, a lower
// ring of wider ones showing another stretch of the picture drifting the other way: the fire has depth edge on
const RINGS = {
  front: { n: 72, len: 1.15, u: 0.085, u0: 0, drift: 0.025, back: 0, tall: 1, glow: 1.0, col: Color3.create(1, 0.82, 0.62) },
  back: { n: 40, len: 2.1, u: 0.15, u0: 3.3, drift: -0.035, back: 0.75, tall: 0.72, glow: 0.85, col: Color3.create(1, 0.66, 0.45) }
}
type Ring = typeof RINGS.front
// on a phone (which counts every material in the scene, and allows 500) the same curtain in panels twice as wide: half
// as many, the picture across each twice as long, so it reads the same; only its curve is a little more faceted
const RINGS_LEAN = {
  front: { ...RINGS.front, n: 36, len: RINGS.front.len * 2, u: RINGS.front.u * 2 },
  back: { ...RINGS.back, n: 20, len: RINGS.back.len * 2, u: RINGS.back.u * 2 }
}
function panels(r: Ring): Entity[] {
  return Array.from({ length: r.n }, (_, i) => {
    // panel i shows the stretch of the picture after panel i - 1's: laid in order they make one unbroken curtain
    const e = streamPlane(TEX('curtain'), r.col, r.glow, 1, 1)
    const u0 = (r.u0 + i * r.u) % 8
    const u1 = u0 + r.u
    MeshRenderer.setPlane(e, [u0, 0, u0, 1, u1, 1, u1, 0, u0, 0, u0, 1, u1, 1, u1, 0])
    stream(e, Math.sign(r.drift), Math.abs(r.drift))
    return e
  })
}
/** lay a ring of panels round the wave at radius `rad`, `h` tall, only over the desk; returns the angles it burns at */
function layRing(w: Wave, es: Entity[], r: Ring, rad: number, h: number): number[] {
  const on: number[] = []
  let k = 0
  if (rad > 0.3) {
    const count = Math.max(6, Math.floor((Math.PI * 2 * rad) / r.len))
    const step = (Math.PI * 2) / count
    const chord = 2 * rad * Math.sin(step / 2) + 0.03
    for (let i = 0; i < count && k < es.length; i++) {
      const a = w.turn + (i + 0.5) * step
      const x = w.x + Math.cos(a) * rad
      const z = w.z + Math.sin(a) * rad
      if (Math.abs(x - DESK.x) > EDGE_X - 0.3 || Math.abs(z - DESK.z) > EDGE_Z - 0.3) continue
      on.push(a)
      const tr = Transform.getMutable(es[k++])
      tr.position = Vector3.create(x, DESK.y + h / 2 - 0.06, z)
      tr.rotation = Quaternion.fromEulerDegrees(0, -90 - (a * 180) / Math.PI, 0)
      tr.scale = Vector3.create(chord, h, 1)
    }
  }
  for (let q = k; q < es.length; q++) park(es[q])
  return on
}
const FLAME_H = 1.75 // how tall the curtain stands (its body to about a metre, its tongues to 1.6 m)
const WAVE_SPARKS = 4
const WAVE_DUST = 3

function waveSparks(): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
  emitter(e, {
    active: false, loop: true, rate: 32, maxParticles: 28, lifetime: 0.8, gravity: 0.9,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(2.4, 0.3, 0.6) }),
    initialVelocitySpeed: { start: 2.5, end: 6 }, additionalForce: Vector3.create(0, 4, 0),
    initialSize: { start: 0.26, end: 0.78 }, sizeOverTime: { start: 1, end: 0.2 },
    initialColor: { start: Color4.create(1, 0.9, 0.6, 1), end: Color4.create(1, 0.5, 0.12, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.25, 0.05, 0) },
    texture: { src: TEX('streak') }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: false, faceTravelDirection: true
  })
  return e
}
function waveDust(): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
  emitter(e, {
    active: false, loop: true, rate: 9, maxParticles: 14, lifetime: 1.5, gravity: -0.1,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(3, 0.4, 0.8) }),
    initialVelocitySpeed: { start: 0.4, end: 1.4 }, additionalForce: Vector3.create(0, 0.8, 0),
    initialSize: { start: 1.2, end: 2.2 }, sizeOverTime: { start: 0.6, end: 2.0 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 40),
    initialColor: { start: Color4.create(0.3, 0.22, 0.16, 0.55), end: Color4.create(0.18, 0.14, 0.11, 0.45) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.6, 0.6, 0.6, 0) },
    texture: { src: TEX('smokepuff') }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 10 },
    blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  })
  return e
}

/** A shockwave from (x, z), starting after `delay`, rolling out at `speed` m/s across the whole desk (or `reach` m). */
export function spawnWave(x: number, z: number, speed: number, delay = 0, reach = Infinity): void {
  let w = waves.find((q) => !q.live)
  if (!w) {
    const ring = quad(TEX('firering'), Color3.create(1, 0.7, 0.45), 0.75, 0.9)
    const set = Device.mobile ? RINGS_LEAN : RINGS
    const rf = set.front
    const rb = set.back
    const segs = panels(rf)
    const back = panels(rb)
    const sparks = Array.from({ length: WAVE_SPARKS }, waveSparks)
    const dust = Array.from({ length: WAVE_DUST }, waveDust)
    w = { x, z, r: 0, speed, delay, max: 0, ring, segs, back, sparks, dust, hit: false, live: true, near: false, turn: 0, rf, rb }
    waves.push(w)
  }
  // far enough to pass the desk's farthest corner
  const cx = Math.max(Math.abs(x - (DESK.x - EDGE_X)), Math.abs(x - (DESK.x + EDGE_X)))
  const cz = Math.max(Math.abs(z - (DESK.z - EDGE_Z)), Math.abs(z - (DESK.z + EDGE_Z)))
  Object.assign(w, { x, z, r: 0.5, speed, delay, max: Math.min(reach, Math.hypot(cx, cz) + 1), hit: false, live: true, near: false, turn: Math.random() * Math.PI * 2 })
}
/** the shockwaves rolling now: centre and radius (for the camera) */
export const wavesNow = () => waves.filter((w) => w.live && w.delay <= 0).map((w) => ({ x: w.x, z: w.z, r: w.r }))
/** The same wall of fire, harmless: what a stomp on his temple sends across the desk. */
export function spawnRing(x: number, z: number, speed: number): void {
  spawnWave(x, z, speed, 0)
  const w = waves.find((q) => q.live && q.x === x && q.z === z && q.r === 0.5)
  if (w) w.hit = true
}
function endWave(w: Wave): void {
  w.live = false
  park(w.ring)
  for (const e of [...w.segs, ...w.back]) park(e)
  for (const e of [...w.sparks, ...w.dust]) emitterOn(e, false)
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
      endWave(w)
      continue
    }
    // the light of the front and the char behind it, on the wood (the picture's front is at 0.95 of its radius)
    // (only while all of it is over the desk: a flat picture cannot stop at the desk's edge)
    const s = (w.r * 2) / 0.95
    const room = Math.min(EDGE_X - Math.abs(w.x - DESK.x), EDGE_Z - Math.abs(w.z - DESK.z))
    if (w.r < room + 1.5) lay(w.ring, w.x, w.z, s, s, (w.turn * 180) / Math.PI, 0.1)
    else park(w.ring)
    // the flames, two rings of them, only where they are over the desk; they stand up as the wave leaves the fist and
    // sink a little as it runs out
    const h = FLAME_H * (hzPhase === 1 ? 0.7 : 1) * Math.min(1, 0.4 + w.r / 5) * (1 - 0.25 * Math.max(0, w.r / w.max - 0.6))
    const on = layRing(w, w.segs, w.rf, w.r, h)
    layRing(w, w.back, w.rb, w.r - w.rb.back, h * w.rb.tall)
    // sparks and dust spread along the lit stretch
    const fx = [...w.sparks, ...w.dust]
    fx.forEach((e, i) => {
      if (!on.length) return emitterOn(e, false)
      const a = on[Math.floor(((i + 0.5) / fx.length) * on.length)]
      const tr = Transform.getMutable(e)
      tr.position = Vector3.create(w.x + Math.cos(a) * w.r, DESK.y + 0.3, w.z + Math.sin(a) * w.r)
      tr.rotation = Quaternion.fromEulerDegrees(0, 90 - (a * 180) / Math.PI, 0)
      emitterOn(e, true)
    })
    if (!p || w.hit || !onDesk(p)) continue
    const d = flat(p, w.x, w.z)
    if (!w.near && d - w.r < 7 && d > w.r) {
      w.near = true
      console.log('[fight] wave near')
    }
    if (d > before - WAVE_BAND && d < w.r + WAVE_BAND && feet(p) < clearHeight((WAVE_BAND * 2) / w.speed)) {
      w.hit = true
      console.log(`[fight] wave burns feet at ${feet(p).toFixed(2)} m (clear ${clearHeight((WAVE_BAND * 2) / w.speed).toFixed(2)}), ${(d - w.r).toFixed(2)} m from its flames`)
      hurt(Vector3.create(w.x, DESK.y, w.z), 0.8, 'wave')
    }
  }
}

// ───────────────────────── rollers ─────────────────────────
type Kind = 'pen' | 'cigar' | 'mug'
type Roller = { kind: Kind; e: Entity; lane: Entity; z: number; x: number; y: number; dir: number; speed: number; delay: number; ang: number; hit: boolean; live: boolean; near: boolean; stopX: number | null; rest: boolean }
const rollers: Roller[] = []
const ROLL: Record<Kind, { src: string; scale: number; r: number; len: number }> = {
  pen: { src: 'assets/models/roll-pen.glb', scale: 1.6, r: 0.33, len: 4.4 },
  cigar: { src: 'assets/models/roll-cigar.glb', scale: 1.5, r: 0.36, len: 4.3 },
  // his coffee mug on its side (assets/models/roll-mug.glb, cut from the set): 1.7 m tall rolling, the one you must jump
  mug: { src: 'assets/models/roll-mug.glb', scale: 1, r: 0.86, len: 1.95 }
}
const WARN_T = 1.0 // seconds a lane shows before its roller comes
/** what stands on the desk (office.ts `solid`): a roller bumps over it */
const PROPS = [
  { x: DESK.x - 13, z: DESK.z + 1, hw: 2.2, hd: 2.2, top: 0.9 }, // the lamp's foot
  { x: DESK.x + 19, z: DESK.z + 1.5, hw: 2.6, hd: 2.6, top: 2.4 }, // the telephone
  { x: DESK.x - 8.5, z: DESK.z + 6, hw: 1.85, hd: 1.85, top: 0.7 }, // the ashtray
  { x: DESK.x + 12.5, z: DESK.z + 6.8, hw: 1.2, hd: 1.2, top: 2 } // the mug
]
/** the lanes a rack of rollers takes, side by side, from the front edge to his chin (their middles) */
export const LANES = [FRONT_Z + 1.9, FRONT_Z + 6.4, FRONT_Z + 10.9]

/** A roller in the lane centred on z, coming from the left (dir 1) or right (dir -1) edge, after `delay`. */
export function spawnRoller(kind: Kind, z: number, dir: number, speed: number, delay: number): void {
  let r = rollers.find((q) => !q.live && q.kind === kind)
  if (!r) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z), scale: Vector3.Zero() })
    GltfContainer.create(e, { src: ROLL[kind].src })
    r = { kind, e, lane: warnLane(), z, x: 0, y: 0, dir, speed, delay, ang: 0, hit: false, live: true, near: false, stopX: null, rest: false }
    rollers.push(r)
  }
  Object.assign(r, { z, dir, speed, delay: delay + WARN_T, x: DESK.x - dir * (EDGE_X + 2), y: DESK.y + ROLL[kind].r, ang: Math.random() * 360, hit: false, live: true, near: false, stopX: null, rest: false })
}
/** His mug, swatted off its place at (x, z): it rolls along x in direction dir, slows and stops at stopX, and stays
 *  there on its side (a solid thing: cover from his fire, something to stand on). */
export function spawnMug(x: number, z: number, dir: number, speed: number, stopX: number): void {
  spawnRoller('mug', z, dir, speed, -WARN_T)
  const r = rollers.find((q) => q.kind === 'mug' && q.live)!
  Object.assign(r, { x, stopX })
  mugAt = null
}
let mugAt: Vector3 | null = null
let mugSolid: Entity | null = null

// ───────────────────────── his things, swatted ─────────────────────────
// His mug and his pen, batted off their places by his hand (clips swatMug / swatPen): each leaves his hand with its
// speed, flies a moment, lands, rolls at the players (on its side, turning about its own length), slows and stays
// where it stops for the rest of the run (the mug a solid thing: cover from his fire). Jump them as they roll.
type Thrown = { kind: Kind; e: Entity; gone: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; ang: number; stage: 'fly' | 'roll' | 'rest'; stopAt: number; rolled: number; hit: boolean; near: boolean }
const thrown: Thrown[] = []
/** Throw `kind` from where it stands (at, on the desk) along the desk direction (dx, dz) at `speed`, to stop `dist` on. */
export function swatProp(kind: Kind, at: Vector3, dx: number, dz: number, speed: number, dist: number): void {
  let t = thrown.find((q) => q.kind === kind)
  if (!t) {
    const e = engine.addEntity()
    Transform.create(e, { position: at, scale: Vector3.Zero() })
    GltfContainer.create(e, { src: ROLL[kind].src })
    t = { kind, e, gone: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ang: 0, stage: 'fly', stopAt: 0, rolled: 0, hit: false, near: false }
    thrown.push(t)
  }
  const n = Math.hypot(dx, dz) || 1
  Object.assign(t, { gone: true, x: at.x, y: DESK.y + ROLL[kind].r + 0.3, z: at.z, vx: (dx / n) * speed, vz: (dz / n) * speed, vy: 4.5, ang: 0, stage: 'fly', stopAt: dist, rolled: 0, hit: false, near: false })
  if (kind === 'mug') mugAt = null
}
function runThrown(dt: number, p: Vector3 | null, hurt: Hurt): void {
  for (const t of thrown) {
    if (t.stage === 'rest') continue
    const k = ROLL[t.kind]
    const sp = Math.hypot(t.vx, t.vz)
    if (t.stage === 'fly') {
      t.vy -= 20 * dt
      t.y += t.vy * dt
      if (t.y <= DESK.y + k.r) {
        t.y = DESK.y + k.r
        t.stage = 'roll'
        sfx('slam', Vector3.create(t.x, DESK.y, t.z), 1, t.kind === 'mug' ? 0.9 : 1)
        burst(Vector3.create(t.x, DESK.y + 0.3, t.z), 'dust', 0.5)
      }
    } else {
      // rolling: slows so it comes to rest where it was meant to
      const left = t.stopAt - t.rolled
      const want = Math.max(0, Math.min(sp, left * 2.2 + 0.3))
      if (sp > 0.01) {
        t.vx *= want / sp
        t.vz *= want / sp
      }
      if (left <= 0.05 || want < 0.05) {
        t.stage = 'rest'
        sfx('slam', Vector3.create(t.x, DESK.y, t.z), 0.9, 1)
        console.log(`[fight] ${t.kind} rests at ${t.x.toFixed(1)},${t.z.toFixed(1)}`)
        if (t.kind === 'mug') {
          mugAt = Vector3.create(t.x, DESK.y, t.z)
          if (!mugSolid) {
            mugSolid = engine.addEntity()
            Transform.create(mugSolid, { position: mugAt })
            MeshCollider.setBox(mugSolid)
          }
          const st = Transform.getMutable(mugSolid)
          st.position = Vector3.create(t.x, DESK.y + k.r, t.z)
          st.rotation = Quaternion.fromEulerDegrees(0, (Math.atan2(t.vx, t.vz) * 180) / Math.PI + 90, 0)
          st.scale = Vector3.create(k.len, k.r * 2, k.r * 2)
        }
      }
    }
    const step = Math.hypot(t.vx, t.vz) * dt
    t.x += t.vx * dt
    t.z += t.vz * dt
    t.rolled += t.stage === 'roll' ? step : 0
    t.ang += (step / k.r) * (180 / Math.PI)
    // off the desk's edge: it falls away
    if (Math.abs(t.x - DESK.x) > EDGE_X || t.z < DESK.z - EDGE_Z) {
      t.vy = Math.min(t.vy, 0) - 20 * dt
      t.y += t.vy * dt
      t.stage = t.y < DESK.y - 15 ? 'rest' : t.stage
    }
    // on its side, its length across the way it goes, turning about it
    const heading = (Math.atan2(t.vx, t.vz) * 180) / Math.PI
    const tr = Transform.getMutable(t.e)
    tr.position = Vector3.create(t.x, t.y, t.z)
    tr.scale = Vector3.create(k.scale, k.scale, k.scale)
    tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, heading, 0), Quaternion.fromEulerDegrees(t.ang, 0, 0))
    if (!p || t.hit || !onDesk(p) || t.stage === 'rest') continue
    // across its length (it lies across the way it goes): how far ahead of it, how far along it
    const ux = t.vx / (Math.hypot(t.vx, t.vz) || 1)
    const uz = t.vz / (Math.hypot(t.vx, t.vz) || 1)
    const ahead = (p.x - t.x) * ux + (p.z - t.z) * uz
    const across = Math.abs((p.x - t.x) * uz - (p.z - t.z) * ux)
    if (!t.near && across < k.len / 2 + 0.3 && ahead > 0 && ahead < 14) {
      t.near = true
      console.log(`[fight] ${t.kind} near`)
    }
    const top = t.kind === 'mug' ? t.y - DESK.y + k.r : t.y - DESK.y - k.r + clearHeight((2 * (k.r + 0.4)) / (Math.hypot(t.vx, t.vz) || 1))
    if (across < k.len / 2 + 0.3 && Math.abs(ahead) < k.r + 0.4 && feet(p) < top) {
      t.hit = true
      hurt(Vector3.create(t.x - ux * 2, DESK.y, t.z - uz * 2), 0.8, 'roll')
    }
  }
}
/** a swatted prop's time to reach `p` (for the test switch), Infinity if none is coming */
function thrownPass(p: Vector3): number {
  let best = Infinity
  for (const t of thrown) {
    if (t.stage === 'rest' || t.hit) continue
    const k = ROLL[t.kind]
    const v = Math.hypot(t.vx, t.vz) || 1
    const ux = t.vx / v
    const uz = t.vz / v
    const ahead = (p.x - t.x) * ux + (p.z - t.z) * uz
    const across = Math.abs((p.x - t.x) * uz - (p.z - t.z) * ux)
    if (across < k.len / 2 + 0.3 && ahead > -0.2) best = Math.min(best, Math.max(0, ahead) / v)
  }
  return best
}
/** whether a prop of his is still standing in its place (not swatted yet this run) */
export const propSwatted = (kind: Kind) => thrown.some((t) => t.kind === kind && t.gone)
/** where the mug lies after it stopped (null while it has not been swatted, or is still rolling) */
export const mugResting = () => mugAt
/** something of his is coming, travelling or landing on the desk now (a roller, a shockwave, a thrown prop, a stub in
 *  the air): for the dead-air count */
export function anyLive(): boolean {
  return rollers.some((r) => r.live && !r.rest) || waves.some((w) => w.live) || thrown.some((t) => t.gone && t.stage !== 'rest') || embers.some((m) => m.live && !m.landed)
}
/** a pen still to come at any of these players (not yet sent, or not yet past them the way it rolls) */
export function rollersComing(ps: Vector3[]): boolean {
  return rollers.some((r) => r.live && !r.rest && !r.hit && (r.delay > 0 || ps.some((p) => (p.x - r.x) * r.dir > -1.5)))
}
/** (the test player's hook) the swatted mug rolling at `p` (too tall to jump): which way to step out of its path */
export function mugComing(p: Vector3): { x: number; z: number } | null {
  for (const t of thrown) {
    if (t.kind !== 'mug' || t.stage === 'rest' || t.hit) continue
    const v = Math.hypot(t.vx, t.vz) || 1
    const ux = t.vx / v
    const uz = t.vz / v
    const ahead = (p.x - t.x) * ux + (p.z - t.z) * uz
    const across = (p.x - t.x) * uz - (p.z - t.z) * ux
    if (ahead > -1 && ahead < 12 && Math.abs(across) < ROLL.mug.len / 2 + 1.5) return { x: uz * Math.sign(across || 1), z: -ux * Math.sign(across || 1) }
  }
  return null
}
/** (the test player's hook) every stub still in the air: where each will land */
export const stubsFalling = () => embers.filter((m) => m.live && !m.landed && !m.cold).map((m) => ({ x: m.x, z: m.z }))
/** (the test player's hook) a stub about to land near `p`: where, and in how long */
export function stubComing(p: Vector3): { x: number; z: number; t: number } | null {
  for (const m of embers) {
    if (!m.live || m.landed || m.cold) continue
    if (flat(p, m.x, m.z) < EMBER_R + 1.6) return { x: m.x, z: m.z, t: Math.max(0, m.delay + m.flight - m.t) }
  }
  return null
}
/** (the test player's hook) seconds until the middle of the next thing that a JUMP clears is over `p`: a roller or a
 *  shockwave (not the mug, not a stub: those are stepped away from) */
export function jumpPass(p: Vector3): number {
  let best = Infinity
  for (const r of rollers) {
    if (!r.live || r.delay > 0 || r.rest || r.hit) continue
    const k = ROLL[r.kind]
    const gap = (p.x - r.x) * r.dir
    if (Math.abs(p.z - r.z) < k.len / 2 + 0.3 && gap > -0.2) best = Math.min(best, Math.max(0, gap) / r.speed)
  }
  for (const w of waves) {
    if (!w.live || w.hit || flat(p, w.x, w.z) > w.max + 0.5) continue
    const gap = flat(p, w.x, w.z) - w.r
    if (gap > -0.2) best = Math.min(best, Math.max(0, gap) / w.speed + Math.max(0, w.delay))
  }
  return best
}
/** the test switch's hook: seconds until the middle of the next roller or shockwave is over `p` (Infinity if none) */
export function nextPass(p: Vector3): number {
  let best = thrownPass(p)
  for (const r of rollers) {
    if (!r.live || r.delay > 0 || r.rest || r.hit) continue
    const k = ROLL[r.kind]
    const gap = (p.x - r.x) * r.dir
    if (Math.abs(p.z - r.z) < k.len / 2 + 0.3 && gap > -0.2) best = Math.min(best, Math.max(0, gap) / r.speed)
  }
  // a stub about to land at their feet (it hurts feet lower than 2 m when it strikes)
  for (const m of embers) {
    if (!m.live || m.landed || m.cold) continue
    if (flat(p, m.x, m.z) < EMBER_R + 0.5) best = Math.min(best, Math.max(0, m.delay + m.flight - m.t))
  }
  for (const w of waves) {
    if (!w.live || w.hit) continue
    const gap = flat(p, w.x, w.z) - w.r
    if (gap > -0.2) best = Math.min(best, Math.max(0, gap) / w.speed + Math.max(0, w.delay))
  }
  return best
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
    if (r.rest) continue
    // the mug slows as it comes to its stop, and stays
    if (r.stopX !== null) {
      const left = (r.stopX - r.x) * r.dir
      r.speed = Math.max(0, Math.min(r.speed, left * 1.6 + 0.4))
      if (left <= 0.05) {
        r.rest = true
        r.hit = true
        mugAt = Vector3.create(r.x, DESK.y, r.z)
        if (!mugSolid) {
          mugSolid = engine.addEntity()
          Transform.create(mugSolid, { position: mugAt })
          MeshCollider.setBox(mugSolid)
        }
        const st = Transform.getMutable(mugSolid)
        st.position = Vector3.create(r.x, DESK.y + k.r, r.z)
        st.scale = Vector3.create(k.r * 2, k.r * 2, k.len)
        sfx('slam', mugAt, 0.5, 1.4)
        console.log(`[fight] mug rests at ${r.x.toFixed(1)},${r.z.toFixed(1)}`)
        continue
      }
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
    // (a pen hurts feet lower than its own top and a hand's breadth: a jump on the tell always clears it)
    const penTop = Math.min(clearHeight((2 * (k.r + 0.4)) / Math.max(1, r.speed)), 2 * k.r + 0.12)
    if (Math.abs(p.z - r.z) < k.len / 2 + 0.3 && Math.abs(p.x - r.x) < k.r + 0.4 && feet(p) < penTop) {
      r.hit = true
      console.log(`[fight] roller hits feet at ${feet(p).toFixed(2)} m (clear ${penTop.toFixed(2)}), ${((p.x - r.x) * r.dir).toFixed(2)} m ahead of its middle, ${r.speed.toFixed(1)} m/s, ${r.kind}`)
      hurt(Vector3.create(r.x - r.dir * 2, DESK.y, p.z), 0.8, 'roll')
    }
  }
}

// ───────────────────────── burns ─────────────────────────
type Burn = { e: Entity; glow: Entity; x: number; z: number; r: number; left: number; on: number; live: boolean; kind: string }
const burns: Burn[] = []
export const BURN_GRACE = 0.45

function burnEmitter(e: Entity, r: number, cold = false) {
  emitter(e, {
    // a patch of fire: few, broad flames, slow, overlapping (no sparkle of small sprites)
    active: false, loop: true, rate: 12 + r * 5, maxParticles: 36, lifetime: 1.1, gravity: -0.6,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(r * 1.2, 0.2, r * 1.2) }),
    initialVelocitySpeed: { start: 0.1, end: 0.4 }, additionalForce: Vector3.create(0, 2.2, 0),
    initialSize: { start: 1.5, end: 2.6 }, sizeOverTime: { start: 0.7, end: 1.4 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 70),
    initialColor: cold ? { start: Color4.create(0.85, 0.95, 1, 1), end: Color4.create(0.55, 0.8, 1, 1) } : { start: Color4.create(1, 0.9, 0.72, 1), end: Color4.create(1, 0.7, 0.45, 1) },
    colorOverTime: cold ? { start: Color4.create(1, 1, 1, 0.9), end: Color4.create(0.3, 0.55, 1, 0) } : { start: Color4.create(1, 1, 1, 0.85), end: Color4.create(0.7, 0.2, 0.05, 0) },
    texture: { src: TEX(cold ? 'flamewhite' : 'flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 64 / 1.1 },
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
      b = { e, glow: quad(TEX('pool'), Color3.create(1, 0.6, 0.35), 1.6, 0.8), x, z, r, left: life, on: 0, live: true, kind }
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
/** the test switch's hook (TEST_AUTOPLAY): which way to step to get out of what is about to hurt `p` here: a stub
 *  about to land on them, a burn they stand in, the burning edges. null: nothing. */
export function threatAt(p: Vector3): { x: number; z: number } | null {
  for (const b of burns) {
    if (!b.live) continue
    const d = flat(p, b.x, b.z)
    if (d < b.r + 0.8) return { x: (p.x - b.x) / (d || 1), z: (p.z - b.z) / (d || 1) }
  }
  if (edgesOn) {
    if (p.z - (DESK.z - EDGE_Z) < EDGE_BAND + 1) return { x: 0, z: 1 }
    if (EDGE_X - Math.abs(p.x - DESK.x) < EDGE_BAND + 1) return { x: -Math.sign(p.x - DESK.x), z: 0 }
  }
  return null
}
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
        active: false, loop: true, rate: Math.min(70, (w * d) / 1.6), maxParticles: 80, lifetime: 1.0, gravity: -1.3,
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
// What he flicks is the burning stub of his own cigar (assets/models/fx-stub.glb, tools/blender/build_stub.py): it
// tumbles through the air trailing fire and smoke, strikes the desk (the gameplay is all at that moment and place),
// bounces, rolls to rest and cools from orange to grey. The one you can send back burns a cold white-blue.
type Stub = { stub: Entity; coal: string }
type Ember = Stub & {
  fire: Entity; smoke: Entity; mark: Entity; closer: Entity; from: Vector3; x: number; z: number; t: number; delay: number
  flight: number; cold: boolean; life: number; live: boolean; landed: boolean
  // after it strikes the desk: where it is, how it moves, how it lies
  px: number; py: number; pz: number; vx: number; vz: number; vy: number; roll: number; yaw: number; spin: Vector3; rest: number
}
const embers: Ember[] = []
const EMBER_R = 2.1
const STUB_S = 1.6 // how big the stub is drawn (a giant's cigar: about a player's height long)
const STUB_R = 0.22 * STUB_S // its radius (it lies on its side)
const COOL_T = 2.6 // a hot stub cools to grey over this, then crumbles away
let coldFire: Entity | null = null
/** the cold one's own light on the desk under it, throbbing: the thing to pick up */
let coldGlow: Entity | null = null
const hideCold = () => {
  if (coldFire) emitterOn(coldFire, false)
  if (coldGlow) park(coldGlow)
}

/** the live ring of the stub: as modelled (hot), cooling, grey, or cold white-blue (one material write per change) */
function coal(m: Stub, state: 'hot' | 'warm' | 'dim' | 'grey' | 'cold'): void {
  if (m.coal === state) return
  m.coal = state
  if (state === 'hot') {
    GltfNodeModifiers.deleteFrom(m.stub)
    return
  }
  const tex = Material.Texture.Common({ src: state === 'cold' ? 'assets/textures/fx-coalcold.png' : 'assets/textures/fx-coal.png' })
  const grey = state === 'grey'
  GltfNodeModifiers.createOrReplace(m.stub, {
    modifiers: [
      {
        path: 'coal',
        material: {
          material: {
            $case: 'pbr',
            pbr: {
              texture: tex, emissiveTexture: grey ? undefined : tex,
              albedoColor: grey ? Color4.create(0.3, 0.29, 0.28, 1) : Color4.create(1, 1, 1, 1),
              emissiveColor: grey ? Color3.create(0.16, 0.155, 0.15) : Color3.create(1, 1, 1),
              emissiveIntensity: grey ? 1 : state === 'cold' ? 1 : state === 'warm' ? 0.55 : 0.25, roughness: 0.95, castShadows: false
            }
          }
        }
      }
    ]
  })
}
/** fire and smoke trailing off the lit end (they ride on the stub, the particles stay where they were shed) */
function trail(stub: Entity, cold: boolean, big = false): [Entity, Entity] {
  const fire = engine.addEntity()
  Transform.create(fire, { parent: stub, position: Vector3.create(0.5, 0, 0) })
  emitter(fire, {
    active: false, loop: true, rate: big ? 110 : 90, maxParticles: big ? 70 : 44, lifetime: big ? 0.6 : 0.5, gravity: -0.3,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 0.15 }),
    initialVelocitySpeed: { start: 0.2, end: 0.8 },
    initialSize: big ? { start: 1.6, end: 2.6 } : { start: 1.3, end: 2.0 }, sizeOverTime: { start: 0.7, end: 1.5 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 120),
    initialColor: cold ? { start: Color4.create(0.85, 0.95, 1, 1), end: Color4.create(0.6, 0.85, 1, 1) } : { start: Color4.create(1, 0.95, 0.8, 1), end: Color4.create(1, 0.75, 0.5, 1) },
    colorOverTime: cold ? { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.35, 0.6, 1, 0) } : { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.8, 0.25, 0.06, 0) },
    texture: { src: TEX(cold ? 'flamewhite' : 'flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 64 / (big ? 0.6 : 0.5) },
    blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
  const smoke = engine.addEntity()
  Transform.create(smoke, { parent: stub, position: Vector3.create(0.55, 0, 0) })
  emitter(smoke, {
    active: false, loop: true, rate: big ? 26 : 14, maxParticles: big ? 40 : 24, lifetime: 1.5, gravity: -0.15,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 0.1 }),
    initialVelocitySpeed: { start: 0.1, end: 0.4 }, additionalForce: Vector3.create(0, 0.6, 0),
    initialSize: { start: 0.5, end: 0.9 }, sizeOverTime: { start: 0.6, end: 3.2 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 35),
    initialColor: { start: Color4.create(0.32, 0.29, 0.27, 0.6), end: Color4.create(0.2, 0.18, 0.17, 0.5) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.7, 0.7, 0.72, 0) },
    texture: { src: TEX('smokepuff') }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 16 / 1.5 },
    blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  })
  return [fire, smoke]
}
function newStub(): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z), scale: Vector3.Zero() })
  GltfContainer.create(e, { src: 'assets/models/fx-stub.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  return e
}

/** A burning thing flicked from `from` to (x, z): lands after delay + flight. `cold`: the one you can send back, lying
 *  there `life` seconds. */
export function spawnEmber(from: Vector3, x: number, z: number, delay: number, flight: number, cold: boolean, life: number): void {
  let m = embers.find((q) => !q.live && q.cold === cold)
  if (!m) {
    const stub = newStub()
    const [fire, smoke] = trail(stub, cold)
    m = {
      stub, fire, smoke, mark: warnRing(), closer: warnCloser(), from, x, z, t: 0, delay, flight, cold, life, live: true, landed: false,
      px: 0, py: 0, pz: 0, vx: 0, vz: 0, vy: 0, roll: 0, yaw: 0, spin: Vector3.Zero(), rest: 0, coal: ''
    }
    embers.push(m)
  }
  Object.assign(m, {
    from, x, z, t: 0, delay, flight, cold, life, live: true, landed: false, rest: 0, px: x, pz: z,
    spin: Vector3.create(300 + Math.random() * 500, Math.random() * 360, 200 + Math.random() * 400)
  })
  coal(m, cold ? 'cold' : 'hot')
}
/** the cold ember lying on the desk now, if any (you can send it back) */
export function coldEmber(): { x: number; z: number; left: number } | null {
  const m = embers.find((q) => q.live && q.cold && q.landed)
  return m ? { x: m.px, z: m.pz, left: m.life } : null
}
function parkEmber(m: Ember): void {
  m.live = false
  park(m.stub)
  park(m.mark)
  park(m.closer)
  emitterOn(m.fire, false)
  emitterOn(m.smoke, false)
}
/** pick the cold ember up (it is gone from the desk); returns where it was */
export function takeColdEmber(): Vector3 | null {
  const m = embers.find((q) => q.live && q.cold && q.landed)
  if (!m) return null
  parkEmber(m)
  hideCold()
  return Vector3.create(m.px, DESK.y + 1, m.pz)
}
export function clearEmbers(): void {
  for (const m of embers) parkEmber(m)
  hideCold()
}

function runEmbers(dt: number, p: Vector3 | null, hurt: Hurt): void {
  for (const m of embers) {
    if (!m.live) continue
    m.t += dt
    if (!m.landed) {
      const k = (m.t - m.delay) / m.flight
      // the mark where it will fall, a ring of cinders closing on it
      const c = Math.max(0, Math.min(1, m.t / (m.delay + m.flight)))
      lay(m.mark, m.x, m.z, EMBER_R * 2, EMBER_R * 2, m.t * 8, 0.07)
      lay(m.closer, m.x, m.z, EMBER_R * 2 * (2.2 - 1.2 * c), EMBER_R * 2 * (2.2 - 1.2 * c), -m.t * 30, 0.09)
      if (k < 0) {
        park(m.stub)
        continue
      }
      const to = Vector3.create(m.x, DESK.y + STUB_R, m.z)
      const kk = Math.min(1, k)
      const at = Vector3.lerp(m.from, to, kk)
      const tr = Transform.getMutable(m.stub)
      tr.position = Vector3.create(at.x, at.y + Math.sin(kk * Math.PI) * 7, at.z)
      tr.rotation = Quaternion.fromEulerDegrees(m.spin.x * m.t, m.spin.y, m.spin.z * m.t)
      tr.scale = Vector3.create(STUB_S, STUB_S, STUB_S)
      emitterOn(m.fire, true)
      emitterOn(m.smoke, true)
      if (k >= 1) {
        m.landed = true
        park(m.mark)
        park(m.closer)
        // it strikes: sparks and ash thrown up, a scorch where it hit
        burst(to, 'embers', m.cold ? 0.7 : 1.0)
        if (m.cold) {
          burst(to, 'dust', 0.45)
          decal('scorch', m.x, m.z, 3.2, 12)
        }
        sfx('fire', to, 0.7, m.cold ? 1.4 : 1.1)
        if (p && onDesk(p) && flat(p, m.x, m.z) < EMBER_R && feet(p) < 2) hurt(to, 0.8, 'ember')
        // it bounces on along the way it flew, and rolls to rest
        const dx = m.x - m.from.x
        const dz = m.z - m.from.z
        const n = Math.hypot(dx, dz) || 1
        const v = m.cold ? 2.2 : 4 + Math.random() * 2
        Object.assign(m, { px: m.x, py: STUB_R, pz: m.z, vx: (dx / n) * v, vz: (dz / n) * v, vy: 3.2, yaw: (Math.atan2(dx, dz) * 180) / Math.PI, roll: 0 })
        if (!m.cold) spawnBurn(m.x, m.z, EMBER_R * 0.85, 2.6, 'ember')
        else {
          console.log(`[fight] cold ember at ${m.x.toFixed(1)},${m.z.toFixed(1)}`)
          if (!coldFire) {
            coldFire = engine.addEntity()
            Transform.create(coldFire, { position: to })
            burnEmitter(coldFire, 1.0, true)
          }
          emitterOn(coldFire, true)
          if (!coldGlow) coldGlow = quad(TEX('glow'), Color3.create(0.45, 0.72, 1), 1.6, 0.9)
        }
      }
      continue
    }
    // on the desk: it bounces, rolls, slows; the hot ones cool and crumble, the cold one throbs and waits
    roll(m, dt)
    if (m.cold) {
      m.life -= dt
      if (coldFire) Transform.getMutable(coldFire).position = Vector3.create(m.px, DESK.y + 0.25, m.pz)
      if (coldGlow) {
        const g = 5 + 1.2 * Math.sin(m.t * 6)
        lay(coldGlow, m.px, m.pz, g, g, m.t * 20, 0.11)
      }
      if (m.life <= 0) {
        parkEmber(m)
        hideCold()
        burst(Vector3.create(m.px, DESK.y + 0.5, m.pz), 'dust', 0.5)
      }
      continue
    }
    m.rest += dt
    const k = m.rest / COOL_T
    coal(m, k < 0.3 ? 'hot' : k < 0.6 ? 'warm' : k < 0.9 ? 'dim' : 'grey')
    emitterOn(m.fire, k < 0.5)
    if (k > 1.6) parkEmber(m)
    else if (k > 1.3) {
      // it crumbles to ash
      const s = Math.max(0.01, 1 - (k - 1.3) / 0.3) * STUB_S
      Transform.getMutable(m.stub).scale = Vector3.create(s, s * 0.7, s)
    }
  }
}
/** a stub on the desk: bounce, roll along, slow down, stop at the desk's edges */
function roll(m: Ember, dt: number): void {
  m.vy -= 22 * dt
  m.py += m.vy * dt
  if (m.py <= STUB_R) {
    m.py = STUB_R
    m.vy = Math.abs(m.vy) > 1.5 ? -m.vy * 0.32 : 0
  }
  const drag = Math.exp(-dt * (m.py > STUB_R + 0.01 ? 0.3 : 2.2))
  m.vx *= drag
  m.vz *= drag
  m.px = Math.max(DESK.x - EDGE_X + 1, Math.min(DESK.x + EDGE_X - 1, m.px + m.vx * dt))
  m.pz = Math.max(DESK.z - EDGE_Z + 1, Math.min(BACK_Z - 1, m.pz + m.vz * dt))
  const v = Math.hypot(m.vx, m.vz)
  m.roll += ((v * dt) / STUB_R) * (180 / Math.PI)
  const tr = Transform.getMutable(m.stub)
  tr.position = Vector3.create(m.px, DESK.y + m.py, m.pz)
  // lying on its side, across the way it rolls, turning about its length
  if (m.rest < 2 * COOL_T) {
    tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, m.yaw, 0), Quaternion.fromEulerDegrees(m.roll, 0, 0))
    if (m.rest < 1.3 * COOL_T) tr.scale = Vector3.create(STUB_S, STUB_S, STUB_S)
  }
}

// ───────────────────────── the shot back ─────────────────────────
// The same stub, its cold coal blazing, flung back at his face trailing fire; it bursts there.
type Shot = Stub & { fire: Entity; smoke: Entity; from: Vector3; to: () => Vector3; t: number; len: number; done: () => void; live: boolean }
let shot: Shot | null = null
/** The cold ember flies from `from` to where `to()` says (his face, read every frame), then `done()`. */
export function spawnShot(from: Vector3, to: () => Vector3, len: number, done: () => void): void {
  if (!shot) shot = makeShot()
  Object.assign(shot, { from, to, t: 0, len, done, live: true })
  coal(shot, 'cold')
  emitterOn(shot.fire, true)
  emitterOn(shot.smoke, true)
  sfx('whoosh', from, 1, 1.4)
}
function makeShot(): Shot {
  const stub = newStub()
  const [fire, smoke] = trail(stub, true, true)
  return { stub, coal: '', fire, smoke, from: Vector3.Zero(), to: () => Vector3.Zero(), t: 0, len: 1, done: () => {}, live: false }
}
function runShot(dt: number): void {
  if (!shot || !shot.live) return
  shot.t += dt
  const k = Math.min(1, shot.t / shot.len)
  const to = shot.to()
  const at = Vector3.lerp(shot.from, to, k * k * (3 - 2 * k))
  const tr = Transform.getMutable(shot.stub)
  tr.position = Vector3.create(at.x, at.y + Math.sin(k * Math.PI) * 3, at.z)
  tr.rotation = Quaternion.fromEulerDegrees(shot.t * 900, shot.t * 140, shot.t * 520)
  tr.scale = Vector3.create(STUB_S * 1.2, STUB_S * 1.2, STUB_S * 1.2)
  if (k >= 1) {
    shot.live = false
    park(shot.stub)
    emitterOn(shot.fire, false)
    emitterOn(shot.smoke, false)
    // it bursts on his face
    burst(to, 'fire', 1.6)
    flash(to, 7)
    shot.done()
  }
}

// ── the cold stub in a player's hands: burning blue over their head while they carry it, then thrown along their aim
// with an arc (THROW_G pulls it down) and a travel time, so a moving head must be led. It hits only if it passes
// within the target's radius (tested along each frame's step); otherwise it falls on the desk and burns out.
let carried: (Stub & { fire: Entity; smoke: Entity; on: boolean }) | null = null
export function carryStub(at: Vector3 | null, spin = 0): void {
  if (!carried) {
    const stub = newStub()
    const [fire, smoke] = trail(stub, true)
    carried = { stub, coal: '', fire, smoke, on: false }
    coal(carried, 'cold')
  }
  if (!at) {
    if (carried.on) {
      carried.on = false
      park(carried.stub)
      emitterOn(carried.fire, false)
      emitterOn(carried.smoke, false)
    }
    return
  }
  const tr = Transform.getMutable(carried.stub)
  tr.position = at
  tr.rotation = Quaternion.fromEulerDegrees(15, spin, 75)
  tr.scale = Vector3.create(STUB_S * 0.7, STUB_S * 0.7, STUB_S * 0.7)
  if (!carried.on) {
    carried.on = true
    emitterOn(carried.fire, true)
    emitterOn(carried.smoke, true)
  }
}
export const THROW_G = 12
type Throw = { home?: number; closest?: number; at: Vector3; v: Vector3; t: number; target: () => { at: Vector3; r: number }; hit: (at: Vector3) => void; miss: (at: Vector3) => void }
let thrw: Throw | null = null
export function throwStub(from: Vector3, v: Vector3, target: () => { at: Vector3; r: number }, hit: (at: Vector3) => void, miss: (at: Vector3) => void, home = 0): void {
  if (!shot) shot = makeShot()
  shot.live = false
  thrw = { at: from, v, t: 0, target, hit, miss, home }
  coal(shot, 'cold')
  emitterOn(shot.fire, true)
  emitterOn(shot.smoke, true)
  sfx('whoosh', from, 1, 1.4)
}
function endThrow(): void {
  thrw = null
  if (!shot) return
  park(shot.stub)
  emitterOn(shot.fire, false)
  emitterOn(shot.smoke, false)
}
function runThrow(dt: number): void {
  if (!thrw || !shot) return
  const w = thrw
  const prev = w.at
  if (w.home && w.t < w.home) {
    // (thrown at his head: it arrives where his head is when it gets there, on the same kind of arc)
    const left = Math.max(0.06, w.home - w.t)
    const tg0 = w.target().at
    w.v = Vector3.create((tg0.x - prev.x) / left, (tg0.y - prev.y) / left + (THROW_G * left) / 2, (tg0.z - prev.z) / left)
  }
  w.v = Vector3.create(w.v.x, w.v.y - THROW_G * dt, w.v.z)
  w.at = Vector3.add(prev, Vector3.scale(w.v, dt))
  w.t += dt
  const tr = Transform.getMutable(shot.stub)
  tr.position = w.at
  tr.rotation = Quaternion.fromEulerDegrees(w.t * 900, w.t * 140, w.t * 520)
  tr.scale = Vector3.create(STUB_S * 1.2, STUB_S * 1.2, STUB_S * 1.2)
  const tg = w.target()
  const sx = w.at.x - prev.x
  const sy = w.at.y - prev.y
  const sz = w.at.z - prev.z
  const L2 = sx * sx + sy * sy + sz * sz || 1e-6
  const k = Math.max(0, Math.min(1, ((tg.at.x - prev.x) * sx + (tg.at.y - prev.y) * sy + (tg.at.z - prev.z) * sz) / L2))
  const q = Vector3.create(prev.x + sx * k, prev.y + sy * k, prev.z + sz * k)
  w.closest = Math.min(w.closest ?? 99, Vector3.distance(q, tg.at))
  if (Vector3.distance(q, tg.at) < tg.r) {
    endThrow()
    burst(q, 'fire', 1.6)
    flash(q, 7)
    w.hit(q)
  } else if (w.at.y < DESK.y + 0.25 || w.t > 3) {
    // it falls short or wide: it lands, sputters and burns out
    endThrow()
    const at = Vector3.create(w.at.x, DESK.y + 0.2, w.at.z)
    burst(at, 'embers', 0.7)
    burst(at, 'dust', 0.4)
    if (Math.abs(at.x - DESK.x) < EDGE_X && Math.abs(at.z - DESK.z) < EDGE_Z) decal('scorch', at.x, at.z, 2.2, 6)
    sfx('fire', at, 0.5, 1.5)
    console.log(`[fight] (the stub passed ${(w.closest ?? 99).toFixed(2)} m from his head's middle at its nearest, after ${w.t.toFixed(2)} s)`)
    w.miss(at)
  }
}

// ───────────────────────── all of it ─────────────────────────
/** Make the pools before the fight needs them, so no effect shows up the first time with its pictures still loading
 *  (a fresh plane draws opaque black until its texture is in) */
export function prewarmHazards(): void {
  // (the pools are made before the client has said whether it is a phone; on a phone their rings are made again, lean)
  onDevice(() => {
    if (!Device.mobile) return
    for (const w of waves) {
      if (w.rf === RINGS_LEAN.front) continue
      for (const e of [...w.segs, ...w.back]) engine.removeEntity(e)
      w.rf = RINGS_LEAN.front
      w.rb = RINGS_LEAN.back
      w.segs = panels(w.rf)
      w.back = panels(w.rb)
      if (!w.live) for (const e of [...w.segs, ...w.back]) park(e)
    }
    console.log(`[fight] a phone: the shockwaves' rings rebuilt with ${RINGS_LEAN.front.n} + ${RINGS_LEAN.back.n} panels`)
  })
  const far = Vector3.create(DESK.x, DESK.y + 30, DESK.z)
  for (let i = 0; i < 3; i++) spawnWave(DESK.x, DESK.z, 1, 999)
  for (let i = 0; i < 6; i++) spawnEmber(far, DESK.x, DESK.z, 999, 1, i === 5, 0)
  for (let i = 0; i < 4; i++) spawnBurn(DESK.x, DESK.z - 300, 1, 1, 'warm')
  if (!shot) shot = makeShot()
  if (!coldGlow) coldGlow = quad(TEX('glow'), Color3.create(0.45, 0.72, 1), 1.6, 0.9)
  if (!coldFire) {
    coldFire = engine.addEntity()
    Transform.create(coldFire, { position: far })
    burnEmitter(coldFire, 1.3, true)
  }
  for (const w of waves) endWave(w)
  clearEmbers()
  clearBurns()
}

export function clearHazards(): void {
  for (const w of waves) endWave(w)
  endThrow()
  carryStub(null)
  for (const r of rollers) {
    r.live = false
    r.rest = false
    park(r.e)
    park(r.lane)
  }
  mugAt = null
  if (mugSolid) Transform.getMutable(mugSolid).scale = Vector3.Zero()
  for (const t of thrown) {
    t.stage = 'rest'
    t.gone = false
    park(t.e)
  }
  clearEmbers()
  clearBurns()
}
/** One frame of every hazard; `p` is this client's player (null when it cannot be hurt now). */
export function runHazards(dt: number, p: Vector3 | null, hurt: Hurt): void {
  runWaves(dt, p, hurt)
  runRollers(dt, p, hurt)
  runThrown(dt, p, hurt)
  runThrow(dt)
  runBurns(dt, p, hurt)
  runEdges(dt, p, hurt)
  runEmbers(dt, p, hurt)
  runShot(dt)
}
