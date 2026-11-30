// What comes out of the Boss's eyes (src/bossFight.ts says where his eyes are each frame, from the table of
// src/bossSockets.ts, and when):
//   FIRE    the fire round his eyeballs: a glow on the socket's walls behind each, flames licking out between the
//           ball and the rim, wreathing the eye as his rage grows (src/office.ts keeps the level: 0 the glow alone;
//           1..3), a flare and a gout of fire when it steps up.
//   BEAMS   his 'eyes' attack: two beams from the sockets converging on a point on the desk. A thin aiming line first
//           (the tell), then each a blinding thread in a red glow (fx-beam streaming along crossed planes), flickering;
//           where they meet the desk sparks hiss off a molten glow, and a burning GROOVE is left behind (fx-groove)
//           that stays dangerous GROOVE_HURT seconds.
import { Animator, Billboard, BillboardMode, engine, Entity, ParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { emitter, emitterOn } from './budget'
import { crossed, lay, paint, park, quad, span, stream, TEX } from './fightFx'
import { bossModel, DESK, EYE_FIRE, eyeColor, eyeFireLevel, eyeFlaring, eyeRisers } from './office'
import { camNow } from './fightCam'
import { SOCKETS, sockets } from './bossSockets'

export type Eyes = { P: Vector3; N: Vector3; up: Vector3; head: Vector3 }

// ───────────────────────── where the Explorer really has his eyes ─────────────────────────
// The fight's own clock of his clip (src/bossFight.ts `ct`) looks up one clip alone, from when it asked for it. The
// Explorer: (1) puts a clip whose state is written with `shouldReset` back to its first frame on EVERY write of the
// Animator that carries it, not only when it starts (until 30 Nov the fight sent it with every crossfade write, and the
// new clip stood on its first frame through the whole blend while the fight's clock ran on: the fire ran 0.3 s of his
// clip ahead of his skull, metres off in a sweep or a pound); (2) through a blend he is a mix of the clip he leaves and
// the one he enters. Here: a clock per clip kept the way the Explorer keeps it, from what his Animator holds at the END
// of each tick (what goes out to the Explorer: a late system, after the fight has written), and the table looked up for
// every clip with weight, mixed by those weights.
/** how the Explorer treats `shouldReset`: 'write' on every update of the Animator, 'start' only from stopped to playing */
const RESET_ON = 'write' as 'write' | 'start'
/** TEST: a log line a frame while he plays a big move (the first two of each clip in a session); false in play */
const LOG_EYES = false
/** TEST: every other clip he plays, the fire placed the old way (the fight's clock), to compare; false in play */
const TEST_AB = false
let abClip = ''
let abOld = false
/** a clip's clock: t as the Explorer runs it, ts as the fight's own clock would (for the log) */
type Clock = { clip: string; t: number; ts: number; playing: boolean; ended: boolean; speed: number; loop: boolean; weight: number }
const clocks = new Map<string, Clock>()
let animSeen = ''
const logged = new Map<string, number>()
let logClip = ''
const LOG_CLIPS = ['sweep', 'scytheL', 'scytheR', 'slam', 'poundP', 'poundN', 'chop', 'roar', 'tantrum', 'lean']
let clocksOn = false
let clocksSystem = false
/** his clips' clocks at the end of a tick: time runs on with the states the Explorer had, then what the tick wrote to
 *  his Animator applies (a system that runs after every other: the fight writes his clips in its own) */
function runClocks(dt: number): void {
  const b = bossModel()
  const a = b ? Animator.getOrNull(b) : null
  clocksOn = !!a
  if (!a) return
  for (const c of clocks.values()) {
    if (!c.playing || c.ended) continue
    c.t += dt * c.speed
    c.ts += dt * c.speed
    const len = SOCKETS[c.clip]?.len ?? 0
    if (!c.loop && len > 0 && c.t >= len) {
      c.t = len
      c.ended = true
    }
  }
  const key = JSON.stringify(a.states)
  if (key === animSeen) return
  animSeen = key
  for (const s of a.states) {
    let c = clocks.get(s.clip)
    if (!c) {
      c = { clip: s.clip, t: 0, ts: 0, playing: false, ended: false, speed: 1, loop: true, weight: 0 }
      clocks.set(s.clip, c)
    }
    const playing = !!s.playing
    const start = playing && !c.playing
    if (playing && s.shouldReset && (RESET_ON === 'write' || start)) {
      c.t = 0
      c.ended = false
    } else if (start && c.ended) {
      // (a clip that ran out is wound back to its start by the Explorer: played again, it starts over)
      c.t = 0
      c.ended = false
    }
    // (the fight's own idea, for the log: a reset only as the clip starts)
    if (playing && s.shouldReset && start) c.ts = 0
    c.playing = playing
    c.speed = s.speed ?? 1
    c.loop = s.loop ?? true
    c.weight = s.weight ?? 1
  }
}
/** a world point in his pivot's metres (`pt` the pivot's transform) */
function toLocal(p: Vector3, pt: { position: Vector3; rotation: Quaternion }): Vector3 {
  const r = pt.rotation
  return Vector3.rotate(Vector3.subtract(p, pt.position), Quaternion.create(-r.x, -r.y, -r.z, r.w))
}
/** the table's points (src/bossSockets.ts `sockets`: eyes, head, cigar) as the Explorer shows him `ahead` seconds on:
 *  every clip with weight, at its own clock, mixed by the weights; in his pivot's metres, unturned (null: his Animator
 *  is not there). src/bossFight.ts eyesNow can take its points from here instead of its own clip clock. */
export function socketsShown(ahead = 0): [number, number, number][] | null {
  return shown(ahead)?.q ?? null
}
function shown(lead: number): { q: [number, number, number][]; top: Clock } | null {
  let w = 0
  const acc: [number, number, number][] = [0, 1, 2, 3, 4, 5].map(() => [0, 0, 0])
  let top: Clock | null = null
  for (const c of clocks.values()) {
    if (!c.playing || c.weight <= 0 || !SOCKETS[c.clip]) continue
    const q = sockets(c.clip, c.t + (c.ended ? 0 : lead * c.speed), c.loop)
    for (let i = 0; i < acc.length; i++) for (let k = 0; k < 3; k++) acc[i][k] += q[i][k] * c.weight
    w += c.weight
    if (!top || c.weight > top.weight) top = c
  }
  if (w <= 0 || !top) return null
  return { q: acc.map((a) => [a[0] / w, a[1] / w, a[2] / w]), top }
}
/** his eyes as the Explorer shows them, in his pivot's metres */
function eyesShown(lead: number): Eyes | null {
  const s = shown(lead)
  if (!s) return null
  const v = (i: number) => Vector3.create(s.q[i][0], s.q[i][1], s.q[i][2])
  const e = { P: v(0), N: v(1), up: v(2), head: v(3) }
  if (LOG_EYES) logEyes(s.top, e, lead)
  return e
}
let logT = 0
let oldP: Vector3 | null = null
function logEyes(top: Clock, e: Eyes, lead: number) {
  if (top.clip !== logClip) {
    logClip = top.clip
    logged.set(top.clip, (logged.get(top.clip) ?? 0) + 1)
  }
  if (!LOG_CLIPS.includes(top.clip) || (logged.get(top.clip) ?? 0) > 2) return
  const naive = sockets(top.clip, top.ts + lead * top.speed, top.loop)[0]
  const d = Math.hypot(naive[0] - e.P.x, naive[1] - e.P.y, naive[2] - e.P.z)
  const f = (n: number) => n.toFixed(2)
  const mix = [...clocks.values()].filter((c) => c.playing && c.weight > 0).map((c) => `${c.clip}*${f(c.weight)}@${f(c.t)}`).join('+')
  const old = oldP ? ` old ${f(oldP.x)},${f(oldP.y)},${f(oldP.z)}` : ''
  console.log(`[eyefx] t=${f(logT)} ${top.clip} explorer t=${f(top.t)} fight t=${f(top.ts)} x${f(top.speed)} mix ${mix} eyeP table ${f(e.P.x)},${f(e.P.y)},${f(e.P.z)} fight-clock ${f(naive[0])},${f(naive[1])},${f(naive[2])} off ${f(d)} m${old}`)
}

// ───────────────────────── the fire of his eyes ─────────────────────────
// His eyes are eyeballs in the model now; the fire burns AROUND each one, never in front of it: a glow on the socket's
// walls behind the ball (a billboard set deeper than the ball: the ball hides its middle, the bone its outside, so
// what shows is a rim of light between the ball and the orbit), and flames (the flipbook fx-flamejet, particles that
// ride with the socket) born behind and above the ball, licking out between it and the upper rim, more and taller as
// his rage grows, until at the top the whole eye is wreathed and trails fire. Placed every frame from the eye table
// (src/bossSockets.ts: the eyeballs' own bones), looked up a frame ahead (the renderer shows what we send a frame late).
const LEVELS = [
  // per level: particles a second, size from, size to, life, rise, lean out of the socket, how far round the ball they
  // are born (0 over its top only .. 1 all round), the glow's size and strength
  { rate: 0, s0: 0, s1: 0, life: 0.5, rise: 0, lean: 0, round: 0, glow: 1.2, gk: 0.55 },
  // (1 and 2 bigger than they were: from the fight's camera the small flame of phase 1 did not read at all)
  { rate: 20, s0: 0.55, s1: 0.95, life: 0.5, rise: 2.4, lean: 0.3, round: 0, glow: 1.55, gk: 0.9 },
  { rate: 26, s0: 0.75, s1: 1.35, life: 0.65, rise: 3.4, lean: 0.5, round: 0.4, glow: 1.8, gk: 1 },
  { rate: 32, s0: 0.9, s1: 1.9, life: 0.8, rise: 4.8, lean: 0.7, round: 1, glow: 2.1, gk: 1 }
]
/** the eyeball's radius (metres, the Boss at 20 times a man) and how far behind its middle the glow sits */
const BALL_R = 0.42
const GLOW_BACK = 0.55
type EyeFire = { flames: Entity; glow: Entity; glowKey: string }
let eyeFires: EyeFire[] = []
let flameKey = ''
let fireT = 0
function flameDef(level: number, c: Color3, flare: boolean) {
  const L = LEVELS[level]
  const k = flare ? 1.3 : 1
  return {
    active: L.rate > 0, loop: true, rate: L.rate * k, maxParticles: 34, lifetime: L.life, gravity: 0,
    // (local: the flames stay in his sockets when his head jerks, instead of trailing in the air)
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_LOCAL,
    shape: L.round > 0 ? ParticleSystem.Shape.Sphere({ radius: BALL_R * (0.9 + 0.4 * L.round) }) : ParticleSystem.Shape.Cone({ angle: 25, radius: BALL_R * 0.6 }),
    initialVelocitySpeed: { start: 0.4, end: 1.0 }, additionalForce: Vector3.create(0, L.rise * k, 0),
    initialSize: { start: L.s0 * k, end: L.s1 * k }, sizeOverTime: { start: 0.6, end: 1.2 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 60),
    initialColor: { start: Color4.create(c.r, c.g, c.b, 1), end: Color4.create(c.r, c.g * 0.85, c.b * 0.8, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.55, 0.25, 0) },
    // (white-blue in the last phase: the white flipbook takes the tint, the orange one cannot)
    texture: { src: TEX(c.b > c.r ? 'flamewhite' : 'flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 30 / L.life },
    blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  }
}
const billboard = (tex: string, c: Color3, glow: number, alpha: number) => {
  const e = quad(TEX(tex), c, glow, alpha)
  Billboard.create(e, { billboardMode: BillboardMode.BM_ALL })
  Transform.getMutable(e).rotation = Quaternion.Identity()
  return e
}
/** his face's own frame from the eye table: which way it looks (out of the sockets) and its up */
function frameOf(eyes: Eyes): { fwd: Vector3; up: Vector3 } {
  const up = Vector3.normalize(Vector3.subtract(eyes.up, eyes.head))
  const side = Vector3.normalize(Vector3.subtract(eyes.P, eyes.N))
  let fwd = Vector3.normalize(Vector3.cross(up, side))
  const mid = Vector3.lerp(eyes.P, eyes.N, 0.5)
  if (Vector3.dot(fwd, Vector3.subtract(mid, eyes.head)) < 0) fwd = Vector3.scale(fwd, -1)
  return { fwd, up }
}
let eyesQuiet = false
/** the fire of his eyes is in models (src/office.ts EYE_FIRE 'model'): the table-placed flames and glow are off */
const MODEL_FIRE = () => EYE_FIRE === 'model'
/** close shots of him (the opening, the lobby): no flames and no glow of ours, only the model's own fire cards */
export function quietEyes(q: boolean): void {
  eyesQuiet = q
}
/** the fire of his eyes this frame (`eyes` null: he is nowhere to be seen) */
export function runEyeFire(eyes: Eyes | null, dt = 1 / 30): void {
  fireT += dt
  logT += dt
  if (!clocksSystem) {
    clocksSystem = true
    engine.addSystem(runClocks, 0, 'eyeFx-clocks')
  }
  const clocked = clocksOn
  if (!eyeFires.length) {
    eyeFires = [0, 1].map(() => {
      const flames = engine.addEntity()
      Transform.create(flames, { position: Vector3.create(DESK.x, DESK.y - 40, DESK.z) })
      return { flames, glow: billboard('pool', Color3.create(1, 0.42, 0.12), 1, 0.85), glowKey: '' }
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
  // (no flames in a directed close shot: thrown off as his head moves they trail outside his skull; the glow in the
  // sockets is his fire there)
  // (the flames are in the model now, on his eye bones: assets/models/boss.glb 'eyefire0'..'eyefire3', shown by
  // src/office.ts; nothing of ours burns at his eyes any more, so nothing can trail behind his head)
  const on = !MODEL_FIRE() && !!eyes && (lv >= 1 || flare) && !eyesQuiet
  for (const f of eyeFires) emitterOn(f.flames, on)
  // (in a close shot only the fire painted on his eyes inside the model shows: it rides on his bones, always in the
  // sockets; these follow a table of them, and in a close shot any miss shows)
  if (!eyes || lv < 0 || eyesQuiet) {
    for (const f of eyeFires) park(f.glow)
    return
  }
  // his eyes where the Explorer draws them (his clips' own clocks, the blend's weights), in his pivot's metres, and
  // the fire made a child of his pivot: it turns and slides with him in the very frame his model does (the fight's
  // `eyes`, from its own clock, only if his Animator cannot be read)
  const b = bossModel()
  const pivot = b ? Transform.getOrNull(b)?.parent : undefined
  const pt = pivot !== undefined ? Transform.getOrNull(pivot) : null
  if (LOG_EYES && pt) oldP = toLocal(eyes.P, pt)
  // (the clocks stand where the last tick's writes left them; what we place now reaches the Explorer one tick after
  // those writes did, so one tick on)
  let shown = clocked && pt ? eyesShown(dt) : null
  if (TEST_AB && shown) {
    const top = logClip
    if (top !== abClip) {
      abClip = top
      abOld = !abOld
      console.log(`[eyefx] AB ${top}: ${abOld ? 'FIGHT clock (as before)' : 'EXPLORER clock (the fix)'}`)
    }
    if (abOld) shown = null
  }
  const at = shown ?? eyes
  const parent = shown ? pivot : undefined
  const { fwd, up } = frameOf(at)
  const toWorld = (p: Vector3) => (shown && pt ? Vector3.add(pt.position, Vector3.rotate(p, pt.rotation)) : p)
  const cam = shown && pt ? toLocal(camNow(), pt) : camNow()
  // the embers and smoke that rise off his fire follow his eyes (they were fixed to his body, and stayed behind when
  // his head moved)
  const mid = toWorld(Vector3.add(Vector3.lerp(at.P, at.N, 0.5), Vector3.scale(up, 0.6)))
  for (const e of eyeRisers()) {
    const tr = Transform.getMutable(e)
    tr.parent = undefined
    tr.position = mid
  }
  // (and no glow on the socket walls either when the models' ember and flames are his fire)
  if (MODEL_FIRE()) {
    for (const f of eyeFires) park(f.glow)
    return
  }
  const L = LEVELS[flare ? Math.min(3, level + 1) : level]
  ;[at.P, at.N].forEach((eye, i) => {
    const f = eyeFires[i]
    // the glow on the socket's walls, behind the ball, breathing; its colour follows his fire (a write on change)
    const breathe = 0.85 + 0.12 * Math.sin(fireT * 2.3 + i * 1.9) + 0.05 * Math.sin(fireT * 7.1 + i)
    const gk = `${c.r},${c.g},${c.b},${L.gk}`
    if (gk !== f.glowKey) {
      f.glowKey = gk
      paint(f.glow, TEX('pool'), Color3.create(c.r, c.g * 0.55, c.b * 0.35), 1.1 * L.gk, 0.85)
    }
    const gt = Transform.getMutable(f.glow)
    if (gt.parent !== parent) gt.parent = parent
    gt.position = Vector3.add(eye, Vector3.scale(fwd, -GLOW_BACK))
    // (a flat glow turned to the camera: seen from the side it would stick out in front of his face, so it shrinks
    // into the socket as the camera goes round to his profile)
    const toCam = Vector3.normalize(Vector3.subtract(cam, eye))
    const front = Math.max(0, Math.min(1, (Vector3.dot(fwd, toCam) - 0.15) / 0.6))
    // (and never wider than the socket: a glow bigger than it showed past his skull's outline at the temple, a red
    // blob outside his head in a close shot)
    const gs = Math.min(0.85, L.glow * 0.55) * breathe * (0.22 + 0.78 * front)
    gt.scale = Vector3.create(gs, gs, 1)
    // the flames: born behind and over the ball (all round it at the top), leaving up and out of the socket
    const ft = Transform.getMutable(f.flames)
    if (ft.parent !== parent) ft.parent = parent
    const behind = L.round > 0 ? -0.2 : -0.15
    ft.position = Vector3.add(eye, Vector3.add(Vector3.scale(fwd, behind), Vector3.scale(up, L.round > 0 ? 0.05 : BALL_R * 0.75)))
    const dir = Vector3.normalize(Vector3.add(up, Vector3.scale(fwd, Math.max(0.06, L.lean))))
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
