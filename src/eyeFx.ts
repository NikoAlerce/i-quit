// What comes out of the Boss's eyes (src/bossFight.ts says where his eyes are each frame, from the table of
// src/bossSockets.ts, and when):
//   FIRE    the fire of his eyes, born deep in the sockets: a live coal at the back of each, then flames rising in it,
//           filling it, spilling over the brow as his rage grows (src/office.ts keeps the level: 0 the coal alone;
//           1..3), a flare and a gout of fire when it steps up.
//   BEAMS   his 'eyes' attack: two beams from the sockets converging on a point on the desk. A thin aiming line first
//           (the tell), then each a blinding thread in a red glow (fx-beam streaming along crossed planes), flickering;
//           where they meet the desk sparks hiss off a molten glow, and a burning GROOVE is left behind (fx-groove)
//           that stays dangerous GROOVE_HURT seconds.
import { Billboard, BillboardMode, engine, Entity, ParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { emitter, emitterOn } from './budget'
import { crossed, lay, paint, park, quad, span, stream, TEX } from './fightFx'
import { DESK, eyeColor, eyeFireLevel, eyeFlaring } from './office'

export type Eyes = { P: Vector3; N: Vector3; up: Vector3; head: Vector3 }

// ───────────────────────── the fire of his eyes ─────────────────────────
// Everything is born INSIDE the orbit, deep behind its rim, so the bone hides its root and it is seen through the
// opening: at the back of each socket a live coal (fx-eyecoal, a billboard: the rim cuts it like the socket's own
// edge) and its glow on the socket's walls; above it the flames (the flipbook fx-flamejet, world-space particles that
// rise UP whatever way his head lies), small and kept in the socket at the first level, filling it and rising out of
// the top of the opening at the second, spilling over the upper rim and licking up the brow at the third. The model's
// own eye glow and flame cards are hidden (src/office.ts).
/** how deep in the socket things sit, metres behind the eye's point (the orbit's back wall is ~0.8 m behind it) */
const COAL_DEPTH = 0.62
const LEVELS = [
  // per level: particles a second, size from, size to, life, rise (m/s²), how far forward of straight up they leave,
  // how deep they are born (m behind the eye's point), the coal's size
  { rate: 0, s0: 0, s1: 0, life: 0.5, rise: 0, lean: 0, depth: 0.4, coal: 0.62 },
  { rate: 16, s0: 0.28, s1: 0.5, life: 0.42, rise: 1.4, lean: 0, depth: 0.42, coal: 0.7 },
  { rate: 26, s0: 0.7, s1: 1.2, life: 0.7, rise: 3.2, lean: 1.1, depth: 0.12, coal: 0.74 },
  { rate: 34, s0: 1.2, s1: 2.3, life: 1.0, rise: 5.0, lean: 1.8, depth: -0.12, coal: 0.78 }
]
type EyeFire = { flames: Entity; coal: Entity; wall: Entity }
let eyeFires: EyeFire[] = []
let flameKey = ''
let fireT = 0
function flameDef(level: number, c: Color3, flare: boolean) {
  const L = LEVELS[level]
  const k = flare ? 1.3 : 1
  return {
    active: L.rate > 0, loop: true, rate: L.rate * k, maxParticles: 40, lifetime: L.life, gravity: 0,
    // (local: the flames stay in his sockets when his head jerks, instead of trailing in the air)
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_LOCAL, shape: ParticleSystem.Shape.Cone({ angle: 18, radius: 0.12 }),
    initialVelocitySpeed: { start: 0.7, end: 1.6 }, additionalForce: Vector3.create(0, L.rise * k, 0),
    initialSize: { start: L.s0 * k, end: L.s1 * k }, sizeOverTime: { start: 0.6, end: 1.2 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 60),
    initialColor: { start: Color4.create(c.r, c.g, c.b, 1), end: Color4.create(c.r, c.g * 0.85, c.b * 0.8, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.55, 0.25, 0) },
    // (white-blue in the last phase: the white flipbook takes the tint, the orange one cannot)
    texture: { src: TEX(c.b > c.r ? 'flamewhite' : 'flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 30 / L.life }, // (the young, bright half)
    blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  }
}
const billboard = (tex: string, c: Color3, glow: number, alpha: number) => {
  const e = quad(TEX(tex), c, glow, alpha)
  Billboard.create(e, { billboardMode: BillboardMode.BM_ALL })
  Transform.getMutable(e).rotation = Quaternion.Identity()
  return e
}
/** his face's own frame from the eye table: which way it looks (out of the sockets) */
function facing(eyes: Eyes): Vector3 {
  const up = Vector3.normalize(Vector3.subtract(eyes.up, eyes.head))
  const side = Vector3.normalize(Vector3.subtract(eyes.P, eyes.N))
  let fwd = Vector3.normalize(Vector3.cross(up, side))
  const mid = Vector3.lerp(eyes.P, eyes.N, 0.5)
  if (Vector3.dot(fwd, Vector3.subtract(mid, eyes.head)) < 0) fwd = Vector3.scale(fwd, -1)
  return fwd
}
/** the fire of his eyes this frame (`eyes` null: he is nowhere to be seen) */
export function runEyeFire(eyes: Eyes | null, dt = 1 / 30): void {
  fireT += dt
  if (!eyeFires.length) {
    eyeFires = [0, 1].map(() => {
      const flames = engine.addEntity()
      Transform.create(flames, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
      return {
        flames,
        coal: billboard('eyecoal', Color3.create(1, 0.75, 0.55), 1.0, 1),
        wall: billboard('pool', Color3.create(0.9, 0.3, 0.1), 0.8, 0.55)
      }
    })
  }
  const lv = eyeFireLevel()
  const level = Math.max(0, lv)
  const flare = eyeFlaring() && lv >= 0
  const c = eyeColor()
  const key = `${level},${flare},${c.r},${c.g},${c.b}`
  if (key !== flameKey) {
    flameKey = key
    const l = flare ? Math.min(3, level + 1) : level
    for (const f of eyeFires) emitter(f.flames, flameDef(l, c, flare))
  }
  const on = !!eyes && (lv >= 1 || flare)
  for (const f of eyeFires) emitterOn(f.flames, on)
  if (!eyes || lv < 0) {
    for (const f of eyeFires) {
      park(f.coal)
      park(f.wall)
    }
    return
  }
  const fwd = facing(eyes)
  const L = LEVELS[flare ? Math.min(3, level + 1) : level]
  ;[eyes.P, eyes.N].forEach((eye, i) => {
    const f = eyeFires[i]
    // the coal at the back of the socket, breathing; its glow on the socket's walls just in front of it
    const breathe = 0.85 + 0.12 * Math.sin(fireT * 2.3 + i * 1.9) + 0.05 * Math.sin(fireT * 7.1 + i)
    const back = Vector3.add(eye, Vector3.scale(fwd, -COAL_DEPTH))
    const ct = Transform.getMutable(f.coal)
    ct.position = back
    const cs = L.coal * breathe
    ct.scale = Vector3.create(cs, cs, 1)
    const wt = Transform.getMutable(f.wall)
    wt.position = Vector3.add(eye, Vector3.scale(fwd, -COAL_DEPTH + 0.12))
    const ws = (0.95 + 0.25 * level) * breathe
    wt.scale = Vector3.create(ws, ws, 1)
    // the flames, born inside the socket, leaving upward (and a little out of it at the higher levels)
    const ft = Transform.getMutable(f.flames)
    ft.position = Vector3.add(eye, Vector3.add(Vector3.scale(fwd, -L.depth), Vector3.create(0, -0.08, 0)))
    const dir = Vector3.normalize(Vector3.add(Vector3.create(0, 1, 0), Vector3.scale(fwd, Math.max(0.06, L.lean))))
    ft.rotation = Quaternion.fromLookAt(ft.position, Vector3.add(ft.position, dir))
  })
}

// ───────────────────────── the beams ─────────────────────────
type Beam = { root: Entity; core: Entity[]; sheath: Entity[]; glow: Entity[]; flare: Entity }
let beamsMade: Beam[] = []
let sparks!: Entity
let smoke!: Entity
let molten!: Entity
let ball!: Entity
const flareQuad = (c: Color3, glow: number) => {
  const e = quad(TEX('impact'), c, glow, 1)
  Billboard.create(e, { billboardMode: BillboardMode.BM_ALL })
  Transform.getMutable(e).rotation = Quaternion.Identity()
  return e
}
let beamT = 0
function makeBeams() {
  beamsMade = [0, 1].map(() => {
    const root = engine.addEntity()
    Transform.create(root, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
    // a blinding thread, a turbulent sheath of fire running down it (the heat shimmers along it), a wide red glow
    const core = crossed(root, TEX('beam'), Color3.create(1, 0.95, 0.9), 1.0, 1, 3)
    const sheath = crossed(root, TEX('flow'), Color3.create(1, 0.55, 0.3), 0.9, 0.7, 2.2, 3)
    const glow = crossed(root, TEX('beam'), Color3.create(1, 0.3, 0.1), 0.7, 0.32, 1.5)
    for (const e of core) stream(e, -1, 4.5)
    for (const e of sheath) stream(e, -1, 6)
    for (const e of glow) stream(e, -1, 2.2)
    for (const e of [...core, ...sheath, ...glow]) Transform.getMutable(e).scale = Vector3.Zero()
    return { root, core, sheath, glow, flare: flareQuad(Color3.create(1, 0.75, 0.55), 1.0) }
  })
  sparks = engine.addEntity()
  Transform.create(sparks, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
  emitter(sparks, {
    active: false, loop: true, rate: 130, maxParticles: 70, lifetime: 0.55, gravity: 1.6,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Cone({ angle: 75, radius: 0.4 }),
    initialVelocitySpeed: { start: 5, end: 13 },
    initialSize: { start: 0.16, end: 0.47 }, sizeOverTime: { start: 1, end: 0.3 },
    initialColor: { start: Color4.create(1, 0.95, 0.8, 1), end: Color4.create(1, 0.6, 0.2, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.3, 0.05, 0) },
    texture: { src: TEX('streak') }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: false, faceTravelDirection: true
  })
  smoke = engine.addEntity()
  Transform.create(smoke, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
  emitter(smoke, {
    active: false, loop: true, rate: 12, maxParticles: 22, lifetime: 1.7, gravity: -0.2,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 0.5 }),
    initialVelocitySpeed: { start: 0.3, end: 1 }, additionalForce: Vector3.create(0, 2.2, 0),
    initialSize: { start: 1.2, end: 2 }, sizeOverTime: { start: 0.6, end: 2.6 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 40),
    initialColor: { start: Color4.create(0.2, 0.17, 0.15, 0.7), end: Color4.create(0.12, 0.1, 0.09, 0.6) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.8, 0.8, 0.8, 0) },
    texture: { src: TEX('smokepuff') }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 16 / 1.7 },
    blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  })
  molten = quad(TEX('pool'), Color3.create(1, 0.8, 0.5), 1.6, 1)
  ball = flareQuad(Color3.create(1, 0.92, 0.8), 1.0)
}
/** Lay the beams from his eyes to `to` (on the desk): 'aim' a thin line each (the tell), 'fire' the beams, 'off'. */
export function beams(eyes: Eyes | null, to: Vector3, mode: 'off' | 'aim' | 'fire', dt: number): void {
  if (!beamsMade.length) makeBeams()
  beamT += dt
  if (!eyes || mode === 'off') {
    for (const b of beamsMade) {
      for (const e of [...b.core, ...b.sheath, ...b.glow]) Transform.getMutable(e).scale = Vector3.Zero()
      park(b.flare)
    }
    emitterOn(sparks, false)
    emitterOn(smoke, false)
    park(molten)
    park(ball)
    return
  }
  const hit = Vector3.create(to.x, DESK.y + 0.05, to.z)
  ;[eyes.P, eyes.N].forEach((from, i) => {
    const b = beamsMade[i]
    const tr = Transform.getMutable(b.root)
    tr.position = from
    tr.rotation = Quaternion.fromLookAt(from, hit)
    const len = Vector3.distance(from, hit)
    // it flickers and throbs: the thread, its sheath and its glow swell and thin, the two eyes out of step
    const fl = 1 + 0.18 * Math.sin(beamT * 41 + i * 2) + 0.12 * Math.sin(beamT * 67 + i) + 0.1 * (Math.random() - 0.5)
    const pulse = 1 + 0.3 * Math.sin(beamT * 19 + i * 1.7)
    if (mode === 'aim') {
      span(b.core, 0, len, 0.22 * fl)
      span(b.sheath, 0, 0, 0)
      span(b.glow, 0, 0, 0)
      park(b.flare)
    } else {
      span(b.core, -0.3, len + 0.3, 0.75 * fl)
      span(b.sheath, -0.3, len + 0.3, 1.7 * pulse)
      span(b.glow, -0.3, len + 0.3, 3.4 * pulse * (0.9 + 0.1 * fl))
      // a flare burning at the socket
      const f = Transform.getMutable(b.flare)
      f.position = from
      const s = 4.2 * fl
      f.scale = Vector3.create(s, s, 1)
    }
  })
  if (mode === 'fire') {
    // where they meet: a white-hot ball, sparks spraying, smoke, the desk glowing round it
    Transform.getMutable(sparks).position = Vector3.create(hit.x, DESK.y + 0.15, hit.z)
    Transform.getMutable(sparks).rotation = Quaternion.fromEulerDegrees(-90, 0, 0)
    emitterOn(sparks, true)
    Transform.getMutable(smoke).position = Vector3.create(hit.x, DESK.y + 0.8, hit.z)
    emitterOn(smoke, true)
    const s = 6.5 * (0.85 + 0.15 * Math.sin(beamT * 29))
    lay(molten, hit.x, hit.z, s, s, beamT * 40, 0.12)
    const bt = Transform.getMutable(ball)
    bt.position = Vector3.create(hit.x, DESK.y + 0.55, hit.z)
    const bs = 3.6 * (0.8 + 0.2 * Math.sin(beamT * 37) + 0.1 * Math.random())
    bt.scale = Vector3.create(bs, bs, 1)
  } else {
    emitterOn(sparks, false)
    emitterOn(smoke, false)
    park(molten)
    park(ball)
  }
}

/** make the beams and the groove's pool before they are needed (a fresh plane draws black until its picture loads) */
export function prewarmEyeFx(): void {
  if (!beamsMade.length) makeBeams()
  while (groove.length < GROOVE_N) groove.push({ e: quad(TEX('groove'), Color3.create(1, 0.8, 0.55), 1.4, 1), x: 0, z: 0, age: 99, shown: 0 })
}

// ───────────────────────── the groove it burns ─────────────────────────
const GROOVE_N = 44
const GROOVE_STEP = 0.6 // a stretch every this many metres it moves
const GROOVE_LEN = 2
const GROOVE_W = 1.5
const GROOVE_LIFE = 4.5 // it glows, cools and fades over this
export const GROOVE_HURT = 3 // and burns whoever stands in it this long
type Seg = { e: Entity; x: number; z: number; age: number; shown: number }
const groove: Seg[] = []
let grooveNext = 0
let last: Vector3 | null = null
/** the beams' point moved to (x, z): lay the groove behind it */
export function grooveTo(x: number, z: number): void {
  if (!last) {
    last = Vector3.create(x, 0, z)
    return
  }
  const dx = x - last.x
  const dz = z - last.z
  const d = Math.hypot(dx, dz)
  if (d < GROOVE_STEP) return
  if (groove.length < GROOVE_N) prewarmEyeFx()
  const s = groove[grooveNext++ % GROOVE_N]
  s.x = (x + last.x) / 2
  s.z = (z + last.z) / 2
  s.age = 0
  s.shown = -1
  lay(s.e, s.x, s.z, Math.max(GROOVE_LEN, d * 1.4), GROOVE_W, (Math.atan2(-dz, dx) * 180) / Math.PI, 0.1 + (grooveNext % 7) * 0.003)
  last = Vector3.create(x, 0, z)
}
/** the beams stopped: the next groove starts afresh */
export function grooveBreak(): void {
  last = null
}
/** is (x, z) in a stretch of groove still hot enough to burn? */
export function grooveBurns(x: number, z: number): boolean {
  return groove.some((s) => s.age < GROOVE_HURT && Math.hypot(s.x - x, s.z - z) < GROOVE_W * 0.6)
}
export function clearGroove(): void {
  for (const s of groove) {
    s.age = 99
    park(s.e)
  }
  last = null
}
let fade = 0
/** the groove cools (a material write a few times a second at most) */
export function runGroove(dt: number): void {
  fade += dt
  for (const s of groove) s.age += dt
  if (fade < 0.15) return
  fade = 0
  for (const s of groove) {
    if (s.shown === 0) continue
    if (s.age >= GROOVE_LIFE) {
      park(s.e)
      s.shown = 0
      continue
    }
    // white-hot, then orange, then a dull red seam fading into char
    const k = s.age / GROOVE_LIFE
    const q = Math.max(1, Math.round((1 - k) * 6)) / 6
    if (q !== s.shown) {
      s.shown = q
      paint(s.e, TEX('groove'), Color3.create(1, 0.45 + 0.4 * q, 0.2 + 0.4 * q), 0.5 + 1.0 * q, 0.35 + 0.65 * q)
    }
  }
}
