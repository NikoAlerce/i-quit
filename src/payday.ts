// PAYDAY: the victory. You asked the Boss for a raise, you beat him, and you GET it: his money comes down on the desk.
//
// startPayday() (once per win) and stopPayday() (on restart; safe any time); payBurst(from, toward) throws a fistful of
// bills from his hand (src/bossFight.ts calls it at each snap of his fingers as he pays you).
//
// What it is made of, within the scene's limits (8 emitters / ~1,000 live particles on a computer, half on a phone):
//   - particles (src/budget.ts emitters): a golden flash and a burst of sparks where the Boss fell, a fountain of bills
//     thrown up from his side of the desk, the rain over the whole desk and a denser rain over the player, gold dust,
//     and a warm haze of glow rising off the money. A bill particle is a square quad with the note across its middle
//     (assets/textures/bill-p1.png / bill-p2.png), not billboarded, turning in 3D.
//   - "hero" bills (a pool of plane entities, both faces printed: assets/textures/bill.png is front over back) that
//     flutter down like real banknotes (a falling leaf's pendulum sway, each one tumbling end over end with its own
//     phase and rate, brightening as its face turns to the lamp), some around the player that land and stay, some
//     falling through the camera's view; gold coins that spin, bounce and settle with a wobble, glinting.
//   - the filling-up: heaps of bills (assets/textures/bill-pile.png, alpha-tested) that grow on the desk, staggered in
//     height so nothing z-fights, a mound rising around the player's feet and drifts against the lamp, phone and mug.
// Every picture is drawn by tools/make_bill.py. Materials are emissive on black, as everything in this office (the
// Explorer draws no scene light, see src/office.ts).
import {
  AudioSource, removeEntityWithChildren, engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, ParticleSystem,
  PBParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace, Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { dropEmitter, emitter, emitterOn } from './budget'
import { Device } from './device'
import { DESK } from './office'
import { Volume } from './volume'

/** test only: start the payday a few seconds after the scene starts, and again every TEST_EVERY seconds */
const TEST_PAYDAY = false
const TEST_FIRST = 6
const TEST_EVERY = 45

// ── the desk, copied from src/office.ts / src/hazards.ts / tools/blender/build_set.py (read-only here) ──
/** desk top: DESK.y; the desk is 50 wide (x) and 20 deep (z) around DESK */
const DESK_HALF_W = 25
const DESK_HALF_D = 10
/** the fight's arena (src/hazards.ts): x within DESK.x +- 16, z from FRONT_Z to BACK_Z */
const SIDE_X = 16
const FRONT_Z = DESK.z - 4
const BACK_Z = DESK.z + 9.3
/** the leather blotter (build_set.py BLOT / BLOT_AT): 17 x 11, 0.10 high, centred at set (0.5, 0.8) */
const BLOT = { x: DESK.x + 0.5, z: DESK.z + 0.8, hw: 8.5, hd: 5.5, h: 0.1 }
/** the desk lamp's bulb (office.ts LAMP_BULB): the light the turning bills catch */
const LAMP = Vector3.create(DESK.x - 10.8, DESK.y + 7.34, DESK.z + 2.17)
/** what stands on the desk (office.ts solids): lamp foot, telephone, mug, ashtray: money drifts against them */
const PROPS = [
  { x: DESK.x - 13, z: DESK.z + 1, r: 2.4 },
  { x: DESK.x + 19, z: DESK.z + 1.5, r: 2.8 },
  { x: DESK.x + 12.5, z: DESK.z + 6.8, r: 1.4 },
  { x: DESK.x - 8.5, z: DESK.z + 6, r: 2 }
]
/** where he fell: his chest, slumped behind the desk (office.ts: the Boss stands at DESK.z + 13) */
const BOSS_CHEST = Vector3.create(DESK.x, DESK.y + 2.5, DESK.z + 8.5)

const TEX_BILL = 'assets/textures/bill.png'
const TEX_P1 = 'assets/textures/bill-p1.png'
const TEX_P2 = 'assets/textures/bill-p2.png'
const TEX_PILE = 'assets/textures/bill-pile.png'
const TEX_COIN = 'assets/textures/coin.png'
const TEX_GLOW = 'assets/textures/fx-glow.png'
const TEX_SPARK = 'assets/textures/fx-spark.png'

/** a real note's proportions */
const BILL_ASPECT = 2.35
const FLAT = Quaternion.fromEulerDegrees(90, 0, 0)
const PARK = Vector3.create(DESK.x, DESK.y - 60, DESK.z)
const WARM = Color3.create(1, 0.86, 0.62)
const GOLD = Color3.create(1, 0.74, 0.32)

/** how long the rain lasts (s); the heaps stay after it */
const RAIN_END = 14
const DONE = 22

type Hero = {
  e: Entity; zone: 'desk' | 'cam'; release: number; mode: 0 | 1 | 2 // 0 waiting, 1 falling, 2 resting
  x: number; y: number; z: number; t: number
  vy: number; amp: number; w: number; ph: number; yaw: number; yawRate: number; tumble: number; tumbleRate: number
  size: number; lvl: number; matAt: number
}
type Coin = {
  e: Entity; release: number; mode: 0 | 1 | 2 | 3 // waiting, flying, settling, resting
  lift: number; p: Vector3.MutableVector3; v: Vector3.MutableVector3; spin: number; spinRate: number; bounces: number; t: number; yaw: number; lvl: number; matAt: number
}

let running = false
let t = 0
let heroes: Hero[] = []
let coins: Coin[] = []
let heaps: Heap[] = []
let bundles: Bundle[] = []
let singles: Single[] = []
let emitters: Entity[] = []
let voices: Entity[] = []
let rain: { wide: Entity; near: Entity; fountain: Entity; dust: Entity | null; haze: Entity } | null = null
let landed = 0
let nextDing = 0
let nextPaper = 0
let rateStep = -1
let goldAt = -1
let center = Vector3.create(DESK.x, DESK.y, DESK.z - 2)
let systemAdded = false

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const easeOut = (k: number) => 1 - Math.pow(1 - clamp(k, 0, 1), 3)
const phone = () => Device.mobile

/** the desk's (or blotter's) top under (x, z), or null off the desk */
function deskTop(x: number, z: number): number | null {
  if (Math.abs(x - DESK.x) > DESK_HALF_W - 0.3 || Math.abs(z - DESK.z) > DESK_HALF_D - 0.3) return null
  const onBlot = Math.abs(x - BLOT.x) < BLOT.hw && Math.abs(z - BLOT.z) < BLOT.hd
  return DESK.y + (onBlot ? BLOT.h : 0)
}
/** does a heap of radius r at (x, z) reach over the blotter? then it must lie above it */
function overBlotter(x: number, z: number, r: number): boolean {
  return Math.abs(x - BLOT.x) < BLOT.hw + r && Math.abs(z - BLOT.z) < BLOT.hd + r
}
/** how high the money already lies at (x, z) */
function groundAt(x: number, z: number): number | null {
  const top = deskTop(x, z)
  if (top === null) return null
  let y = top
  for (const hp of heaps) if (hp.shown >= 0) y = Math.max(y, heapHeightAt(hp, x, z) + 0.04)
  return y
}

// ───────────────────────── materials ─────────────────────────
const billTex = Material.Texture.Common({ src: TEX_BILL })
const pileTex = Material.Texture.Common({ src: TEX_PILE })
const coinTex = Material.Texture.Common({ src: TEX_COIN })
const edgeTex = Material.Texture.Common({ src: 'assets/textures/bundle-edge.png' })

/** how golden the light has turned (0 the night, 1 the jackpot) */
function gold(): number {
  return easeOut((t - 0.5) / 9) * (t > RAIN_END + 2 ? 0.85 + 0.15 * Math.max(0, 1 - (t - RAIN_END - 2) / 4) : 1)
}
function tint(g: number): Color3 {
  return Color3.lerp(WARM, GOLD, g * 0.55)
}
function billMat(e: Entity, k: number): void {
  Material.setPbrMaterial(e, {
    texture: billTex, emissiveTexture: billTex, albedoColor: Color4.create(0, 0, 0, 1),
    emissiveColor: tint(gold()), emissiveIntensity: k, metallic: 0, roughness: 1, castShadows: false
  })
}
function pileMat(e: Entity, k: number): void {
  Material.setPbrMaterial(e, {
    texture: pileTex, emissiveTexture: pileTex, alphaTexture: pileTex, albedoColor: Color4.create(0, 0, 0, 1),
    emissiveColor: tint(gold()), emissiveIntensity: k, metallic: 0, roughness: 1, castShadows: false,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_TEST, alphaTest: 0.5
  })
}
function coinMat(e: Entity, k: number): void {
  Material.setPbrMaterial(e, {
    texture: coinTex, emissiveTexture: coinTex, alphaTexture: coinTex, albedoColor: Color4.create(0, 0, 0, 1),
    emissiveColor: Color3.create(1, 0.9, 0.7), emissiveIntensity: k, metallic: 0, roughness: 1, castShadows: false,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_TEST, alphaTest: 0.5
  })
}

/** a plane, both faces: the front face shows the top half of the atlas, the back the bottom half (its u turned so
 *  the back reads the right way round from behind) */
const BILL_UVS = [0, 0.5, 0, 1, 1, 1, 1, 0.5, 1, 0, 1, 0.5, 0, 0.5, 0, 0]

/** the light a face catches: how squarely it turns to the lamp (either face), with a glint near square on */
function facing(q: Quaternion, at: Vector3): number {
  const n = Vector3.rotate(Vector3.create(0, 0, 1), q)
  const to = Vector3.normalize(Vector3.subtract(LAMP, at))
  const d = Math.abs(n.x * to.x + n.y * to.y + n.z * to.z)
  return d
}

// ───────────────────────── sound ─────────────────────────
let voice = 0
function play(name: string, volume: number, pitch = 1): void {
  if (!voices.length) return
  const e = voices[voice++ % voices.length]
  AudioSource.createOrReplace(e, { audioClipUrl: `assets/sounds/${name}.ogg`, playing: true, loop: false, volume: volume * Volume.sound, pitch, global: true })
}

// ───────────────────────── particles ─────────────────────────
function rainDef(tex: string, box: Vector3, max: number, life: number, spin: Quaternion, start: Quaternion): PBParticleSystem {
  return {
    active: true, loop: true, rate: 0, maxParticles: max, lifetime: life, gravity: 0.32,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: box }),
    initialVelocitySpeed: { start: 0.2, end: 1.4 }, limitVelocity: { speed: 3.4, dampen: 0.5 },
    initialSize: { start: 1.0, end: 1.75 }, sizeOverTime: { start: 1, end: 1 },
    initialRotation: start, rotationOverTime: spin,
    initialColor: { start: Color4.create(0.78, 0.8, 0.62, 1), end: Color4.create(1, 0.97, 0.82, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 1, 1, 1) },
    texture: { src: tex }, blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: false
  }
}

const defs = new Map<Entity, PBParticleSystem>()
function addEmitter(pos: Vector3, def: PBParticleSystem, burst = false, rot?: Quaternion): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, rotation: rot ?? Quaternion.Identity() })
  defs.set(e, def)
  emitter(e, def, burst)
  emitters.push(e)
  return e
}

function makeParticles(): void {
  const half = phone() ? 0.5 : 1
  // where the Boss fell: a spray of sparks (no flash disc: blown up that large its glow showed a hard round rim)
  addEmitter(BOSS_CHEST, {
    active: true, loop: false, rate: 0, maxParticles: Math.round(90 * half), lifetime: 2.2, gravity: 0.35,
    bursts: { values: [{ time: 0, count: Math.round(90 * half), cycles: 1, interval: 0.01, probability: 1 }] },
    shape: ParticleSystem.Shape.Sphere({ radius: 2 }), initialVelocitySpeed: { start: 6, end: 16 },
    limitVelocity: { speed: 14, dampen: 0.2 },
    initialSize: { start: 0.25, end: 0.7 }, sizeOverTime: { start: 1, end: 0.2 },
    initialColor: { start: Color4.create(1, 0.92, 0.6, 1), end: Color4.create(1, 0.7, 0.25, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.6, 0.2, 0) },
    texture: { src: TEX_SPARK }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  }, true)
  // his money thrown out of his hand toward you: off until a snap of his fingers (payBurst moves and aims it)
  const fountain = addEmitter(Vector3.create(BOSS_CHEST.x, BOSS_CHEST.y + 1, BOSS_CHEST.z), {
    active: false, loop: true, rate: 70 * half, maxParticles: Math.round(140 * half), lifetime: 4.2, gravity: 0.55,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Cone({ angle: 32, radius: 2.5 }),
    initialVelocitySpeed: { start: 9, end: 15 }, limitVelocity: { speed: 15, dampen: 0.08 },
    initialSize: { start: 1.1, end: 1.8 }, sizeOverTime: { start: 1, end: 1 },
    initialRotation: Quaternion.fromEulerDegrees(30, 10, 0), rotationOverTime: Quaternion.fromEulerDegrees(150, 40, 95),
    initialColor: { start: Color4.create(0.8, 0.82, 0.64, 1), end: Color4.create(1, 0.97, 0.82, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 1, 1, 1) },
    texture: { src: TEX_P1 }, blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: false
  }, false, Quaternion.fromEulerDegrees(-62, 0, 0))
  // the rain over the whole desk (from high above the Boss's head) and a denser one over the player
  const wide = addEmitter(Vector3.create(DESK.x, DESK.y + 24, DESK.z - 0.5),
    rainDef(TEX_P1, Vector3.create(2 * DESK_HALF_W - 5, 1.5, 2 * DESK_HALF_D - 3), Math.round(260 * half), 9.5,
      Quaternion.fromEulerDegrees(160, 30, 70), Quaternion.fromEulerDegrees(20, 0, 50)))
  const near = addEmitter(Vector3.create(center.x, DESK.y + 18, center.z),
    rainDef(TEX_P2, Vector3.create(16, 1.5, 12), Math.round(200 * half), 7.5,
      Quaternion.fromEulerDegrees(-120, 60, 140), Quaternion.fromEulerDegrees(70, 40, 0)))
  // fine gold dust hanging in the air, drifting up
  const dust = phone() ? null : addEmitter(Vector3.create(DESK.x, DESK.y + 4, DESK.z - 1), {
    active: true, loop: true, rate: 0, maxParticles: 160, lifetime: 4, gravity: -0.03,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(40, 7, 18) }),
    initialVelocitySpeed: { start: 0.05, end: 0.4 },
    initialSize: { start: 0.06, end: 0.2 }, sizeOverTime: { start: 0.4, end: 1 },
    initialColor: { start: Color4.create(1, 0.9, 0.55, 1), end: Color4.create(1, 0.72, 0.3, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.8, 0.4, 0) },
    texture: { src: TEX_SPARK }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
  // the warm haze rising off the money: big soft gold glows
  const haze = addEmitter(Vector3.create(center.x, DESK.y + 1, center.z + 1), {
    active: true, loop: true, rate: 0, maxParticles: Math.round(40 * half), lifetime: 5, gravity: -0.04,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(30, 1, 14) }),
    initialVelocitySpeed: { start: 0.1, end: 0.5 },
    initialSize: { start: 5, end: 10 }, sizeOverTime: { start: 0.6, end: 1.4 },
    initialColor: { start: Color4.create(1, 0.86, 0.5, 1), end: Color4.create(1, 0.74, 0.36, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 0.13), end: Color4.create(1, 0.8, 0.4, 0) },
    texture: { src: TEX_GLOW }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
  rain = { wide, near, fountain, dust, haze }
}

/** the rain's stages: a few, then a torrent, then thinning out (rates for wide, near, dust, haze; fountain on/off) */
const STAGES: { at: number; wide: number; near: number; dust: number; haze: number; fountain: boolean }[] = [
  { at: 0, wide: 0, near: 0, dust: 0, haze: 0, fountain: true },
  { at: 0.8, wide: 5, near: 3, dust: 20, haze: 2, fountain: true },
  { at: 2.2, wide: 14, near: 10, dust: 35, haze: 5, fountain: true },
  { at: 4, wide: 26, near: 20, dust: 40, haze: 7, fountain: true },
  { at: 5.5, wide: 34, near: 30, dust: 40, haze: 8, fountain: true },
  { at: 7.5, wide: 34, near: 30, dust: 40, haze: 8, fountain: false },
  { at: 10.5, wide: 16, near: 12, dust: 30, haze: 7, fountain: false },
  { at: 12.5, wide: 6, near: 4, dust: 20, haze: 5, fountain: false },
  { at: RAIN_END, wide: 0, near: 0, dust: 10, haze: 3, fountain: false },
  { at: RAIN_END + 4, wide: 0, near: 0, dust: 0, haze: 0, fountain: false }
]
function setRates(): void {
  if (!rain) return
  let k = 0
  while (k + 1 < STAGES.length && t >= STAGES[k + 1].at) k++
  if (k === rateStep) return
  rateStep = k
  const s = STAGES[k]
  const half = phone() ? 0.5 : 1
  const rate = (e: Entity | null, r: number) => {
    if (!e) return
    const def = defs.get(e)
    if (!def) return
    // a new rate is a new definition through the budget (an update of the component: what is in the air stays)
    def.rate = r * half
    def.active = r > 0
    emitter(e, def)
  }
  rate(rain.wide, s.wide)
  rate(rain.near, s.near)
  rate(rain.dust, s.dust)
  rate(rain.haze, s.haze)
  emitterOn(rain.fountain, burstLeft > 0)
}

// ───────────────────────── hero bills, coins, heaps ─────────────────────────
function makeHeroes(): void {
  const n = phone() ? 28 : 56
  const toCam = phone() ? 8 : 18
  for (let i = 0; i < n; i++) {
    const e = engine.addEntity()
    const size = i < toCam ? rnd(0.6, 0.85) : rnd(0.95, 1.45)
    Transform.create(e, { position: PARK, scale: Vector3.create(size * BILL_ASPECT * 0.5, size * 0.5, 1) })
    MeshRenderer.setPlane(e, BILL_UVS)
    billMat(e, 0.8)
    const zone = i < toCam ? 'cam' : 'desk'
    heroes.push({
      e, zone, mode: 0, release: zone === 'cam' ? rnd(1.2, 11) : 0.6 + Math.pow(i / n, 0.8) * 10 + rnd(-0.4, 0.4),
      x: 0, y: 0, z: 0, t: 0, vy: 0, amp: 0, w: 0, ph: 0, yaw: 0, yawRate: 0, tumble: 0, tumbleRate: 0, size, lvl: -1, matAt: 0
    })
  }
}

function launchHero(h: Hero): void {
  if (h.zone === 'desk') {
    const r = 1 + Math.pow(Math.random(), 0.7) * 8
    const a = rnd(0, Math.PI * 2)
    h.x = center.x + r * Math.cos(a)
    h.z = center.z + r * Math.sin(a) * 0.7
    h.y = DESK.y + rnd(9, 14)
  } else {
    // through the camera's view: between the camera and the player, above eye height
    const cam = Transform.getOrNull(engine.CameraEntity)?.position ?? Vector3.create(center.x, DESK.y + 6, center.z - 20)
    // (never closer than a third of the way, and smaller: no bill hides more than about a sixth of the screen)
    const f = rnd(0.32, 0.6)
    const side = rnd(-5, 5)
    const dx = center.x - cam.x
    const dz = center.z - cam.z
    const len = Math.max(1, Math.hypot(dx, dz))
    h.x = cam.x + dx * f + (-dz / len) * side
    h.z = cam.z + dz * f + (dx / len) * side
    h.y = Math.max(cam.y, DESK.y + 2) + rnd(5, 9)
  }
  h.mode = 1
  h.t = 0
  h.vy = rnd(1.5, 2.3)
  h.amp = rnd(0.5, 1.4)
  h.w = rnd(1.6, 2.6)
  h.ph = rnd(0, Math.PI * 2)
  h.yaw = rnd(0, 360)
  h.yawRate = rnd(-40, 40)
  h.tumble = rnd(0, 360)
  h.tumbleRate = (Math.random() < 0.5 ? -1 : 1) * rnd(150, 420)
}

function heroRot(h: Hero, swingCos: number): Quaternion {
  const yaw = Quaternion.fromEulerDegrees(0, h.yaw, 0)
  const tilt = Quaternion.fromEulerDegrees(38 * swingCos, 0, 0)
  const tumble = Quaternion.fromEulerDegrees(0, 0, h.tumble)
  return Quaternion.multiply(yaw, Quaternion.multiply(tilt, Quaternion.multiply(tumble, FLAT)))
}

function updateHero(h: Hero, dt: number): void {
  if (h.mode === 0) {
    if (t >= h.release) launchHero(h)
    else return
  }
  if (h.mode === 2) return
  h.t += dt
  const s = Math.sin(h.w * h.t + h.ph)
  const c = Math.cos(h.w * h.t + h.ph)
  // a falling leaf: fastest through the bottom of its swing, almost hanging at the ends
  h.y -= h.vy * (0.45 + 0.75 * c * c) * dt
  h.yaw += h.yawRate * dt
  h.tumble += h.tumbleRate * dt * (0.55 + 0.45 * Math.abs(s))
  const yr = (h.yaw * Math.PI) / 180
  const swing = h.amp * s
  const px = h.x + Math.sin(yr) * swing
  const pz = h.z + Math.cos(yr) * swing
  const tr = Transform.getMutable(h.e)
  const q = heroRot(h, c)
  const ground = groundAt(px, pz)
  if (ground !== null && h.y <= ground + 0.3) {
    // it lands: flat, a little askew, each a hair above the last
    h.mode = 2
    landed++
    tr.position = Vector3.create(px, ground + 0.025 + (landed % 10) * 0.012, pz)
    tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(rnd(-3, 3), rnd(0, 360), rnd(-3, 3)), FLAT)
    billMat(h.e, 0.62 + 0.3 * gold())
    return
  }
  if (ground === null && h.y < DESK.y - 10) {
    // fell past the desk (in front of the camera): round again while it rains
    if (t < RAIN_END - 3) launchHero(h)
    else {
      h.mode = 2
      tr.position = PARK
    }
    return
  }
  tr.position = Vector3.create(px, h.y, pz)
  tr.rotation = q
  // brighter as its face turns to the lamp (a few steps, so the material is not rewritten every frame)
  if (t - h.matAt > 0.12) {
    const d = facing(q, tr.position)
    const lvl = d > 0.93 ? 4 : Math.min(3, Math.floor(d * 4))
    if (lvl !== h.lvl) {
      h.lvl = lvl
      h.matAt = t
      billMat(h.e, (0.45 + 0.2 * lvl + (lvl === 4 ? 0.7 : 0)) * (1 + 0.35 * gold()))
    }
  }
}

function makeCoins(): void {
  const n = phone() ? 9 : 18
  for (let i = 0; i < n; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: PARK, scale: Vector3.create(0.5, 0.5, 1) })
    MeshRenderer.setPlane(e)
    coinMat(e, 1)
    coins.push({ e, release: 0.4 + (i / n) * 8 + rnd(0, 0.5), mode: 0, lift: 0.03 + (i % 6) * 0.012, p: Vector3.Zero(), v: Vector3.Zero(), spin: 0, spinRate: 0, bounces: 0, t: 0, yaw: 0, lvl: -1, matAt: 0 })
  }
}

const G = 9.8
function updateCoin(c: Coin, dt: number): void {
  if (c.mode === 3) return
  if (c.mode === 0) {
    if (t < c.release) return
    // thrown out of him in an arc, to land around the player
    c.mode = 1
    c.p = Vector3.create(BOSS_CHEST.x + rnd(-2, 2), BOSS_CHEST.y + 1, BOSS_CHEST.z - 1)
    const r = rnd(1, 7)
    const a = rnd(0, Math.PI * 2)
    const tx = center.x + r * Math.cos(a)
    const tz = center.z + r * Math.sin(a) * 0.7
    const T = rnd(1.3, 1.9)
    const ty = (deskTop(tx, tz) ?? DESK.y) + 0.5
    c.v = Vector3.create((tx - c.p.x) / T, (ty - c.p.y + 0.5 * G * T * T) / T, (tz - c.p.z) / T)
    c.spinRate = rnd(600, 1100)
    c.yaw = rnd(0, 360)
  }
  c.t += dt
  const tr = Transform.getMutable(c.e)
  if (c.mode === 1) {
    c.v.y -= G * dt
    c.p = Vector3.create(c.p.x + c.v.x * dt, c.p.y + c.v.y * dt, c.p.z + c.v.z * dt)
    c.spin += c.spinRate * dt
    const ground = groundAt(c.p.x, c.p.z)
    const floor = ground === null ? DESK.y - 30 : ground + 0.25
    if (c.p.y <= floor && c.v.y < 0) {
      if (ground === null) {
        c.mode = 3
        tr.position = PARK
        return
      }
      c.p.y = floor
      c.bounces++
      play('fight-ding', 0.18, rnd(1.5, 1.9))
      if (c.bounces >= 3 || Math.abs(c.v.y) < 1.2) {
        c.mode = 2
        c.t = 0
      } else {
        c.v = Vector3.create(c.v.x * 0.6 + rnd(-0.6, 0.6), -c.v.y * 0.42, c.v.z * 0.6 + rnd(-0.6, 0.6))
        c.spinRate *= 0.7
      }
    }
    tr.position = c.p
    tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, c.yaw, 0), Quaternion.fromEulerDegrees(c.spin, 0, 0))
  }
  if (c.mode === 2) {
    // a coin settling: it rolls on a little, then wobbles down flat with its tilt dying away
    const k = clamp(c.t / 1.4, 0, 1)
    c.p = Vector3.create(c.p.x + c.v.x * dt * (1 - k) * 0.5, c.p.y, c.p.z + c.v.z * dt * (1 - k) * 0.5)
    const ground = groundAt(c.p.x, c.p.z) ?? DESK.y
    const tilt = 70 * Math.pow(1 - k, 1.6)
    c.yaw += 900 * (1 - k) * dt
    tr.position = Vector3.create(c.p.x, ground + c.lift + 0.24 * Math.sin((tilt * Math.PI) / 180), c.p.z)
    tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, c.yaw, 0), Quaternion.multiply(Quaternion.fromEulerDegrees(tilt, 0, 0), FLAT))
    if (k >= 1) {
      c.mode = 3
      landed++
    }
  }
  if (t - c.matAt > 0.1) {
    const d = facing(Transform.get(c.e).rotation, Transform.get(c.e).position)
    const lvl = d > 0.95 ? 3 : d > 0.75 ? 2 : d > 0.4 ? 1 : 0
    if (lvl !== c.lvl) {
      c.lvl = lvl
      c.matAt = t
      coinMat(c.e, [0.7, 0.95, 1.3, 2.6][lvl])
    }
  }
}

// ───────────────────────── the heaps: money piling up in HEIGHT ─────────────────────────
// A heap is a cone of bills: a ring of tilted cards (the heap picture laid on the slope, each a little turned) from
// the foot to the top, a shorter ring over its upper half to fill the top, and a darker spill of bills round its foot
// (the contact shadow). Its footprint is fixed at once; it grows UP, in steps, as the money lands on it. Strapped
// bundles end up standing on the biggest; single bills are scattered between the heaps so the wood still shows.
type Heap = {
  x: number; z: number; base: number; r: number; hMax: number; h: number; start: number; grow: number; yaw: number
  low: Entity[]; high: Entity[]; foot: Entity; shown: number
}
type Bundle = { root: Entity; heap: Heap | null; x: number; z: number; yaw: number; tilt: number; at: number; s: number }
type Single = { e: Entity; at: number; s: number; size: number }

function heapHeightAt(hp: Heap, x: number, z: number): number {
  const d = Math.hypot(x - hp.x, z - hp.z)
  if (d >= hp.r) return -1
  return hp.base + hp.h * (1 - d / hp.r)
}

function card(lvl: number): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: PARK, scale: Vector3.Zero() })
  MeshRenderer.setPlane(e)
  pileMat(e, lvl)
  return e
}

/** heap shading: the foot dark, the slope mid, the top light */
const SHADE = { foot: 0.32, low: 0.6, high: 0.85 }

function addHeap(x: number, z: number, r: number, hMax: number, start: number, grow: number): void {
  // the whole cone on the desk's top, never over its edge nor in under him
  x = clamp(x, DESK.x - DESK_HALF_W + r + 0.4, DESK.x + DESK_HALF_W - r - 0.4)
  z = clamp(z, DESK.z - DESK_HALF_D + r + 0.4, Math.min(DESK.z + DESK_HALF_D - r - 0.4, BACK_Z + 0.5))
  const lean = phone()
  const k = lean ? 5 : 7
  const k2 = lean ? 3 : 4
  // 3 cm over the desk, or over the blotter where the heap reaches it; each heap its own few mm so none fight
  const base = DESK.y + (overBlotter(x, z, r) ? BLOT.h : 0) + 0.03 + heaps.length * 0.006
  const hp: Heap = {
    x, z, base, r, hMax, h: 0, start, grow, yaw: rnd(0, 360),
    low: [], high: [], foot: card(SHADE.foot), shown: -1
  }
  for (let i = 0; i < k; i++) hp.low.push(card(SHADE.low))
  for (let i = 0; i < k2; i++) hp.high.push(card(SHADE.high))
  heaps.push(hp)
}

/** lay the cards of a heap for its height now */
function layHeap(hp: Heap): void {
  const ring = (cards: Entity[], r0: number, r1: number, lift: number, turn: number) => {
    // a card from radius r0 (its foot) up to r1, on the cone's slope
    const run = r0 - r1
    const rise = hp.h * (run / hp.r)
    const slope = Math.atan2(rise, run)
    const len = Math.hypot(run, rise) * 1.25
    const wide = 2 * r0 * Math.sin(Math.PI / cards.length) * 2.1
    cards.forEach((e, i) => {
      const a = hp.yaw + turn + (i * 360) / cards.length + ((i * 37) % 11) - 5
      const ar = (a * Math.PI) / 180
      const mid = (r0 + r1) / 2
      const y = hp.base + hp.h * (1 - mid / hp.r) + lift + i * 0.004
      const tr = Transform.getMutable(e)
      tr.position = Vector3.create(hp.x + Math.sin(ar) * mid, y, hp.z + Math.cos(ar) * mid)
      tr.rotation = Quaternion.multiply(
        Quaternion.fromEulerDegrees(0, a, 0),
        Quaternion.multiply(Quaternion.fromEulerDegrees((slope * 180) / Math.PI, 0, 0), FLAT)
      )
      tr.scale = Vector3.create(wide, len, 1)
    })
  }
  ring(hp.low, hp.r, 0, 0, 0)
  ring(hp.high, hp.r * 0.55, 0, 0.05, 45)
  const ft = Transform.getMutable(hp.foot)
  ft.position = Vector3.create(hp.x, hp.base - 0.004, hp.z)
  ft.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, hp.yaw, 0), FLAT)
  const s = hp.r * 2.5
  ft.scale = Vector3.create(s, s, 1)
}

function addBundle(heap: Heap | null, x: number, z: number, at: number): void {
  const root = engine.addEntity()
  Transform.create(root, { position: PARK, scale: Vector3.Zero() })
  const L = 1.25 * BILL_ASPECT * 0.5
  const W = 1.25 * 0.5
  const T = 0.3
  // the top: a bill; the four sides: paper edges and the band
  const top = engine.addEntity()
  Transform.create(top, { parent: root, position: Vector3.create(0, T, 0), rotation: FLAT, scale: Vector3.create(L, W, 1) })
  MeshRenderer.setPlane(top, BILL_UVS)
  billMat(top, 0.95)
  const sides: [number, number, number, number][] = [[0, T / 2, W / 2, 0], [0, T / 2, -W / 2, 180], [L / 2, T / 2, 0, 90], [-L / 2, T / 2, 0, 270]]
  for (const [sx, sy, sz, yaw] of sides) {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(sx, sy, sz), rotation: Quaternion.fromEulerDegrees(0, yaw, 0), scale: Vector3.create(yaw % 180 === 0 ? L : W, T, 1) })
    MeshRenderer.setPlane(e)
    Material.setPbrMaterial(e, {
      texture: edgeTex, emissiveTexture: edgeTex, albedoColor: Color4.create(0, 0, 0, 1),
      emissiveColor: WARM, emissiveIntensity: 0.75, metallic: 0, roughness: 1, castShadows: false
    })
  }
  bundles.push({ root, heap, x, z, yaw: rnd(0, 360), tilt: rnd(-14, 14), at, s: 0 })
}

function makePiles(): void {
  const lean = phone()
  const c = center
  // around and behind the player (the camera looks from the front: the front stays low so you are seen)
  addHeap(c.x, c.z + 0.3, 3.0, 0.38, 1.5, 9) // you, ankle- to knee-deep (higher buried the avatar from the ending's low camera)
  addHeap(c.x - 2.8, c.z + 4.2, 4.2, 2.0, 2, 10)
  addHeap(c.x + 3.2, c.z + 3.6, 3.8, 1.7, 2.5, 10)
  addHeap(c.x - 5.8, c.z + 0.4, 3.4, 1.35, 3, 9.5)
  addHeap(c.x + 5.8, c.z - 0.3, 3.6, 1.45, 3.2, 9.5)
  if (!lean) {
    addHeap(c.x - 3.4, c.z - 4.2, 2.4, 0.3, 4, 8)
    addHeap(c.x + 3.8, c.z - 4.6, 2.2, 0.25, 4.5, 8)
  }
  // drifts climbing the lamp's foot, the phone, the mug, the ashtray
  for (const p of lean ? PROPS.slice(0, 2) : PROPS) {
    const dx = c.x - p.x
    const dz = c.z - p.z
    const len = Math.max(1, Math.hypot(dx, dz))
    addHeap(p.x + (dx / len) * p.r * 0.5, p.z + (dz / len) * p.r * 0.5, p.r + 2.4, 1.5, 4 + rnd(0, 2), 9)
  }
  // a few more across the desk, away from the player
  let tries = 0
  let far = lean ? 1 : 4
  while (far > 0 && tries++ < 40) {
    const x = DESK.x + rnd(-DESK_HALF_W + 4, DESK_HALF_W - 4)
    const z = DESK.z + rnd(-DESK_HALF_D + 4, BACK_Z - DESK.z)
    if (Math.hypot(x - c.x, z - c.z) < 10) continue
    if (heaps.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 2)) continue
    addHeap(x, z, rnd(3, 4), rnd(0.9, 1.5), 5 + rnd(0, 3), 8)
    far--
  }
  // strapped bundles: standing on the biggest heaps once they are up, and two beside you
  const big = [...heaps].sort((a, b) => b.hMax - a.hMax).slice(0, lean ? 2 : 4)
  big.forEach((h, i) => addBundle(h, h.x + rnd(-0.3, 0.3), h.z + rnd(-0.3, 0.3), h.start + h.grow * 0.92 + i * 0.3))
  if (!lean) {
    addBundle(null, c.x + 1.6, c.z - 1.8, 6)
    addBundle(null, c.x - 1.9, c.z - 1.5, 8.5)
  }
  // single bills scattered between the heaps
  const n = lean ? 18 : 36
  for (let i = 0; i < n; i++) {
    const e = engine.addEntity()
    const size = rnd(0.9, 1.3)
    const x = DESK.x + rnd(-DESK_HALF_W + 1.5, DESK_HALF_W - 1.5)
    const z = DESK.z + rnd(-DESK_HALF_D + 1.5, BACK_Z - DESK.z)
    const y = (deskTop(x, z) ?? DESK.y) + 0.03 + (i % 9) * 0.007
    Transform.create(e, {
      position: Vector3.create(x, y, z),
      rotation: Quaternion.multiply(Quaternion.fromEulerDegrees(0, rnd(0, 360), 0), FLAT),
      scale: Vector3.Zero()
    })
    MeshRenderer.setPlane(e, BILL_UVS)
    billMat(e, 0.6)
    singles.push({ e, at: 1.5 + (i / n) * 11 + rnd(0, 0.6), s: 0, size })
  }
}

function updatePiles(): void {
  for (const hp of heaps) {
    if (t < hp.start) continue
    const k = clamp((t - hp.start) / hp.grow, 0, 1)
    // up in steps (each a few bills' worth landing), the last steps slower: a heap settling
    const steps = 14
    const raw = 1 - Math.pow(1 - k, 1.6)
    const step = Math.floor(raw * steps)
    const frac = raw * steps - step
    const h = Math.max(0.12, hp.hMax * ((step + Math.min(1, frac * 4)) / steps))
    if (Math.abs(h - hp.h) < 0.004 && hp.shown >= 0) continue
    hp.h = h
    hp.shown = 1
    layHeap(hp)
  }
  for (const b of bundles) {
    if (t < b.at || b.s >= 1) continue
    b.s = Math.min(1, b.s + 0.08)
    const y = b.heap ? b.heap.base + b.heap.h - 0.18 : (deskTop(b.x, b.z) ?? DESK.y) + 0.03
    const tr = Transform.getMutable(b.root)
    tr.position = Vector3.create(b.x, y + (1 - b.s) * 1.2, b.z)
    tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, b.yaw, 0), Quaternion.fromEulerDegrees(b.tilt, 0, b.tilt * 0.5))
    tr.scale = Vector3.One()
  }
  for (const s of singles) {
    if (t < s.at || s.s >= 1) continue
    s.s = Math.min(1, s.s + 0.12)
    Transform.getMutable(s.e).scale = Vector3.create(s.size * BILL_ASPECT * 0.5 * s.s, s.size * 0.5 * s.s, 1)
  }
}

let matTick = 0
function updateGlow(dt: number): void {
  matTick -= dt
  if (matTick > 0) return
  matTick = 0.5
  const g = gold()
  if (goldAt >= 0 && Math.abs(g - goldAt) < 0.12) return
  goldAt = g
  const k = 1 + 0.55 * g
  for (const hp of heaps) {
    if (hp.shown < 0) continue
    pileMat(hp.foot, SHADE.foot * k)
    for (const e of hp.low) pileMat(e, SHADE.low * k)
    for (const e of hp.high) pileMat(e, SHADE.high * k)
  }
}

// ───────────────────────── start / stop ─────────────────────────
function tick(dt: number): void {
  if (!running) return
  t += dt
  setRates()
  if (burstLeft > 0) {
    burstLeft -= dt
    if (burstLeft <= 0 && rain) emitterOn(rain.fountain, false)
  }
  updatePiles()
  for (const h of heroes) updateHero(h, dt)
  for (const c of coins) updateCoin(c, dt)
  updateGlow(dt)
  // the till: a cash register's ring again and again while the money comes, paper rustling under it
  if (t >= nextDing && t < 10) {
    play('fight-ding', t < 1.5 ? 0.6 : 0.42, rnd(0.95, 1.3))
    nextDing = t + (t < 3 ? rnd(0.35, 0.6) : rnd(0.18, 0.4))
  }
  if (t >= nextPaper && t > 1.5 && t < RAIN_END) {
    play('fight-paper', 0.35, rnd(0.8, 1.1))
    nextPaper = t + rnd(0.9, 1.6)
  }
  if (t > DONE) {
    // the rain is over: drop the emitters (the heaps, the bills and coins on the desk stay)
    for (const e of emitters) {
      dropEmitter(e)
      engine.removeEntity(e)
    }
    emitters = []
    rain = null
  }
}

/** The raise: money rains on the desk and fills it. Once per win; a second call while it runs does nothing. */
export function startPayday(): void {
  if (running) return
  stopPayday()
  running = true
  t = 0
  landed = 0
  nextDing = 0.9
  nextPaper = 2
  rateStep = -1
  goldAt = -1
  // the heart of it is where the player stands (inside the arena), or the arena's middle
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  const onDesk = p && Math.abs(p.y - DESK.y) < 6
  center = Vector3.create(
    onDesk ? clamp(p.x, DESK.x - SIDE_X + 1, DESK.x + SIDE_X - 1) : DESK.x,
    DESK.y,
    onDesk ? clamp(p.z, FRONT_Z + 1, BACK_Z - 1.5) : DESK.z - 2
  )
  for (let i = 0; i < 6; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(DESK.x, DESK.y + 2, DESK.z) })
    voices.push(e)
  }
  play('fight-win', 1)
  makeParticles()
  makePiles()
  makeHeroes()
  makeCoins()
  if (!systemAdded) {
    systemAdded = true
    engine.addSystem(tick)
  }
}

/** how long the fistful of bills thrown now still leaves his hand (s) */
let burstLeft = 0
/** A fistful of bills thrown from `from` (his hand) toward `toward`, arcing a little up first. Only while it runs. */
export function payBurst(from: Vector3, toward: Vector3): void {
  if (!running || !rain) return
  const tr = Transform.getMutable(rain.fountain)
  tr.position = from
  const dir = Vector3.normalize(Vector3.subtract(toward, from))
  // (the emitter's cone opens along its up: turned onto the throw, tipped up a little)
  tr.rotation = Quaternion.fromToRotation(Vector3.Up(), Vector3.normalize(Vector3.add(dir, Vector3.create(0, 0.45, 0))))
  burstLeft = 0.3
  emitterOn(rain.fountain, true)
  play('fight-paper', 0.5, rnd(0.9, 1.2))
}

/** Clear it all away (on restart). Safe when it is not running. */
export function stopPayday(): void {
  running = false
  burstLeft = 0
  for (const e of emitters) {
    dropEmitter(e)
    engine.removeEntity(e)
  }
  emitters = []
  rain = null
  for (const h of heroes) engine.removeEntity(h.e)
  for (const c of coins) engine.removeEntity(c.e)
  for (const hp of heaps) for (const e of [hp.foot, ...hp.low, ...hp.high]) engine.removeEntity(e)
  for (const b of bundles) removeEntityWithChildren(engine, b.root)
  for (const s of singles) engine.removeEntity(s.e)
  for (const v of voices) engine.removeEntity(v)
  heroes = []
  coins = []
  heaps = []
  bundles = []
  singles = []
  voices = []
}

if (TEST_PAYDAY) {
  let clock = 0
  let next = TEST_FIRST
  engine.addSystem((dt) => {
    clock += dt
    if (clock < next) return
    next += TEST_EVERY
    stopPayday()
    startPayday()
  })
}
