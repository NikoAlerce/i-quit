// The fight's world-space effects and sounds (src/bossFight.ts decides when): the marks his blows leave on the desk,
// the warnings painted on it before a blow lands, a slam's shockwave, the flash of a blow you land, bursts of embers
// and bone chips, the fire running along the breath's lane, the rolling wall of cigar smoke, the light of the
// elevator at the end. Pictures by tools/make_fight_fx.py, sounds by tools/make_fight_sounds.py (both made by code).
//
// Everything here is pooled: quads are made once and parked out of sight, so a long fight adds no entities.
import {
  AudioSource, Billboard, BillboardMode, engine, Entity, GltfContainer, Material, MaterialTransparencyMode, MeshRenderer, ParticleSystem,
  PBParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace, TextureWrapMode, Transform, Tween
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { dropEmitter, emitter, emitterOn } from './budget'
import { DESK } from './office'
import { Volume } from './volume'

export const TEX = (n: string) => `assets/textures/fx-${n}.png`
const PARK = Vector3.create(DESK.x, DESK.y - 40, DESK.z)
/** parked things keep a speck of a size (under the floor, out of sight): a renderer shrunk to nothing is dropped by
 *  the Explorer, and brought back it draws a frame or two with its picture's alpha ignored (a black square) */
const SPECK = Vector3.create(0.001, 0.001, 0.001)
const FLAT = Quaternion.fromEulerDegrees(90, 0, 0)

export function quad(tex: string, color: Color3, glow: number, alpha = 1, blend = true): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: PARK, rotation: FLAT, scale: SPECK })
  MeshRenderer.setPlane(e)
  paint(e, tex, color, glow, alpha, blend)
  return e
}
export function paint(e: Entity, tex: string, color: Color3, glow: number, alpha: number, blend = true): void {
  const t = Material.Texture.Common({ src: tex })
  Material.setPbrMaterial(e, {
    texture: t, alphaTexture: t, emissiveTexture: glow > 0 ? t : undefined,
    transparencyMode: blend ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_ALPHA_TEST,
    albedoColor: Color4.create(color.r, color.g, color.b, alpha),
    emissiveColor: color, emissiveIntensity: glow, roughness: 1, metallic: 0, castShadows: false
  })
}
/** A plane whose picture streams along its width (u): the picture repeats `u` times across it and `v` times up it
 *  (tools/make_vfx.py paints them tileable along u); `stream` starts it moving. Flames, jets and beams are built of
 *  these: the shape stays put while the fire runs through it. */
export function streamPlane(tex: string, color: Color3, glow: number, alpha = 1, u = 1, v = 1): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: PARK, scale: SPECK })
  MeshRenderer.setPlane(e, [0, 0, 0, v, u, v, u, 0, 0, 0, 0, v, u, v, u, 0])
  const t = Material.Texture.Common({ src: tex, wrapMode: TextureWrapMode.TWM_REPEAT })
  Material.setPbrMaterial(e, {
    texture: t, alphaTexture: t, emissiveTexture: t, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    albedoColor: Color4.create(color.r, color.g, color.b, alpha), emissiveColor: color, emissiveIntensity: glow, roughness: 1, metallic: 0,
    castShadows: false
  })
  return e
}
/** run the picture of a stream plane along u: `speed` repeats a second, toward +u (1) or -u (-1) */
export function stream(e: Entity, dir: number, speed: number): void {
  Tween.setTextureMoveContinuous(e, Vector2.create(-dir, 0), speed)
}
/** `n` stream planes crossed along a line (its length on the parent's +z, its width across), under one parent: from
 *  the side, from above and nearly end on it reads as one body (a jet, a beam) */
export function crossed(parent: Entity, tex: string, color: Color3, glow: number, alpha: number, u: number, n = 2): Entity[] {
  return Array.from({ length: n }, (_, i) => (i * 180) / n).map((roll) => {
    const e = streamPlane(tex, color, glow, alpha, u)
    Transform.getMutable(e).parent = parent
    Transform.getMutable(e).rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, 0, roll), Quaternion.fromEulerDegrees(0, 90, 0))
    return e
  })
}
/** lay crossed planes from `from` to `len` along the parent's +z, `w` wide */
export function span(planes: Entity[], from: number, len: number, w: number): void {
  for (const e of planes) {
    const tr = Transform.getMutable(e)
    tr.position = Vector3.create(0, 0, from + len / 2)
    tr.scale = Vector3.create(len, w, 1)
  }
}
const park = (e: Entity) => {
  const tr = Transform.getMutable(e)
  tr.position = PARK
  tr.scale = SPECK
}

// ───────────────────────── sounds ─────────────────────────
export type Sfx = 'slam' | 'whoosh' | 'fire' | 'smoke' | 'laugh' | 'roar' | 'hurt' | 'pow' | 'crack' | 'tick' | 'heart' | 'win' | 'fired' | 'ding' | 'boom' | 'burst' | 'crash' | 'roll' | 'laser'
const voices: Entity[] = []
let voice = 0
/** A sound at a place (spatial) or everywhere (`at` omitted). Ten voices, used in turn. What the player must FEEL is
 *  played everywhere at full volume (`felt`); only small ambience stays in the world. */
export function sfx(name: Sfx, at?: Vector3, volume = 1, pitch = 1): void {
  sound(`assets/sounds/fight-${name}.ogg`, at, volume, pitch)
}
/** Any sound file of the scene through the same six voices (src/voice.ts plays the Boss's lines with it). */
/** a blow felt: everywhere, full volume, never pitched above 1 (weight) */
export function felt(name: Sfx, volume = 1, pitch = 1): void {
  sfx(name, undefined, volume, Math.min(1, pitch))
}
export function sound(url: string, at?: Vector3, volume = 1, pitch = 1): void {
  if (!voices.length) {
    for (let i = 0; i < 10; i++) {
      const e = engine.addEntity()
      Transform.create(e, { position: PARK })
      voices.push(e)
    }
  }
  const e = voices[voice++ % voices.length]
  Transform.getMutable(e).position = at ?? Vector3.create(DESK.x, DESK.y + 2, DESK.z)
  AudioSource.createOrReplace(e, { audioClipUrl: url, playing: true, loop: false, volume: volume * Volume.sound, pitch, global: !at })
}
/** a long sound on a channel of its own (the pens' rolling cart, the beams' laser hum): `on` starts it from its
 *  beginning (once: a second start while it plays does not stack another), off cuts it */
const held: Partial<Record<Sfx, Entity>> = {}
const heldOn: Partial<Record<Sfx, boolean>> = {}
export function holdSfx(name: Sfx, on: boolean, volume = 1, loop = false): void {
  if (!!heldOn[name] === on) return
  heldOn[name] = on
  let e = held[name]
  if (!e) {
    e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(DESK.x, DESK.y + 2, DESK.z) })
    held[name] = e
  }
  if (on) AudioSource.createOrReplace(e, { audioClipUrl: `assets/sounds/fight-${name}.ogg`, playing: true, loop, volume: volume * Volume.sound, global: true })
  else if (AudioSource.has(e)) AudioSource.getMutable(e).playing = false
}

// ───────────────────────── marks on the desk ─────────────────────────
type Decal = { e: Entity; left: number; life: number; tex: string; color: Color3; glow: number; shown: number }
const decals: Decal[] = []
let decalNext = 0
/** A mark lying on the desk (crack, scorch) that fades away over `life` seconds. */
export function decal(kind: 'crack' | 'scorch', x: number, z: number, size: number, life = 6): void {
  if (decals.length < 18) {
    const d: Decal = { e: quad(TEX(kind), Color3.Black(), 0, 1), left: 0, life: 1, tex: TEX(kind), color: Color3.Black(), glow: 0, shown: -1 }
    decals.push(d)
  }
  const d = decals[decalNext++ % decals.length]
  const color = kind === 'crack' ? Color3.create(1, 0.55, 0.3) : Color3.create(1, 0.5, 0.2)
  d.tex = TEX(kind)
  d.color = color
  d.glow = kind === 'crack' ? 0.6 : 0.9
  d.left = life
  d.life = life
  d.shown = -1
  const tr = Transform.getMutable(d.e)
  // a hair above the desk, each a little higher than the last so two never fight for the same pixels
  tr.position = Vector3.create(x, DESK.y + 0.09 + (decalNext % 9) * 0.004, z)
  tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, Math.random() * 360, 0), FLAT)
  tr.scale = Vector3.create(size, size, 1)
}

// ───────────────────────── a slam's shockwave, a hit's flash ─────────────────────────
type Pop = { e: Entity; t: number; len: number; from: number; to: number; kind: 'shock' | 'flash' | 'crack' }
const pops: Pop[] = []
function popAt(kind: 'shock' | 'flash' | 'crack', at: Vector3, from: number, to: number, len: number): void {
  let p = pops.find((q) => q.kind === kind && q.t >= q.len)
  if (!p) {
    const e =
      kind === 'shock' ? quad(TEX('shock'), Color3.create(1, 0.85, 0.65), 1.4, 1)
        : kind === 'crack' ? quad(TEX('cracklight'), Color3.create(1, 0.95, 0.85), 1.6, 1)
          : quad(TEX('impact'), Color3.create(1, 0.9, 0.7), 3, 1)
    if (kind !== 'shock') Billboard.create(e, { billboardMode: BillboardMode.BM_ALL })
    p = { e, t: 0, len, from, to, kind }
    pops.push(p)
  }
  p.t = 0
  p.len = len
  p.from = from
  p.to = to
  const tr = Transform.getMutable(p.e)
  tr.position = at
  tr.rotation = kind === 'shock' ? Quaternion.multiply(Quaternion.fromEulerDegrees(0, Math.random() * 360, 0), FLAT) : Quaternion.Identity()
  tr.scale = Vector3.create(from, from, 1)
}
/** A ring of dust and splinters running out from where a fist landed. */
export function shockwave(x: number, z: number, size: number): void {
  popAt('shock', Vector3.create(x, DESK.y + 0.12, z), size * 0.25, size, 0.5)
}
/** The white-hot crack of light bursting out of his temple when he is stomped, facing the camera. */
export function crackLight(at: Vector3, size: number): void {
  popAt('crack', at, size * 0.3, size, 0.4)
}
/** The white-hot star of a blow you land, facing the camera. */
export function flash(at: Vector3, size: number): void {
  popAt('flash', at, size * 0.4, size, 0.22)
}

// ───────────────────────── bursts ─────────────────────────
type Burst = { e: Entity; t: number }
const bursts: Burst[] = []
/** One puff of particles: 'embers' (a slam, the fire), 'chips' (bone off his skull or his knuckles), 'dust' (the desk). */
export function burst(at: Vector3, kind: 'embers' | 'chips' | 'dust' | 'fire', size = 1): void {
  if (bursts.length >= 10) {
    // the oldest makes way: never more than ten at once (the scene's particle budget; a stomp lays nine)
    const old = bursts.shift()!
    dropEmitter(old.e)
    engine.removeEntity(old.e)
  }
  const e = engine.addEntity()
  Transform.create(e, { position: at })
  const def: PBParticleSystem =
    kind === 'fire'
      ? {
          // a ball of fire tearing open: gouts thrown out from the middle, swelling and cooling as they go
          active: true, loop: true, rate: 260 * size, maxParticles: Math.round(36 * size), lifetime: 0.75, gravity: -0.4,
          simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 0.6 * size }),
          initialVelocitySpeed: { start: 2 * size, end: 6 * size }, limitVelocity: { speed: 4 * size, dampen: 0.2 },
          initialSize: { start: 1.6 * size, end: 2.8 * size }, sizeOverTime: { start: 0.5, end: 1.8 },
          initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 90),
          initialColor: { start: Color4.create(1, 1, 0.95, 1), end: Color4.create(1, 0.8, 0.55, 1) },
          colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.8, 0.3, 0.1, 0) },
          texture: { src: TEX('flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 64 / 0.75 },
          blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
        }
      : kind === 'embers'
      ? {
          active: true, loop: true, rate: 220 * size, maxParticles: Math.round(50 * size), lifetime: 1.4, gravity: 0.6,
          simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 1.2 * size }),
          initialVelocitySpeed: { start: 3 * size, end: 9 * size }, initialSize: { start: 0.31, end: 0.91 }, sizeOverTime: { start: 1, end: 0.2 },
          initialColor: { start: Color4.create(1, 0.85, 0.5, 1), end: Color4.create(1, 0.4, 0.08, 1) },
          colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.2, 0.05, 0) },
          texture: { src: TEX('streak') }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: false, faceTravelDirection: true
        }
      : kind === 'chips'
        ? {
            active: true, loop: true, rate: 260 * size, maxParticles: Math.round(30 * size), lifetime: 1.1, gravity: 1.6,
            simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 0.8 * size }),
            initialVelocitySpeed: { start: 4 * size, end: 10 * size }, initialSize: { start: 0.15, end: 0.4 }, sizeOverTime: { start: 1, end: 0.6 },
            initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 400),
            initialColor: { start: Color4.create(1, 0.95, 0.85, 1), end: Color4.create(0.85, 0.78, 0.66, 1) },
            colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 1, 1, 0) },
            texture: { src: TEX('splinter') }, blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
          }
        : {
            active: true, loop: true, rate: 120 * size, maxParticles: Math.round(26 * size), lifetime: 2.2, gravity: -0.1,
            simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 2 * size }),
            initialVelocitySpeed: { start: 1 * size, end: 3 * size }, initialSize: { start: 2 * size, end: 3.5 * size }, sizeOverTime: { start: 0.6, end: 2.2 },
            initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 30),
            initialColor: { start: Color4.create(0.55, 0.42, 0.3, 0.45), end: Color4.create(0.35, 0.28, 0.22, 0.35) },
            colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 1, 1, 0) },
            texture: { src: TEX('smoke') }, blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
          }
  emitter(e, def, true)
  bursts.push({ e, t: 0 })
}

// ───────────────────────── warnings painted on the desk ─────────────────────────
/** A warning (a blow will land here: the light of it on the wood, scorch and cinders at its rim, tools/make_vfx.py) or
 *  a lane (the fire will run here): bossFight.ts moves and sizes them. */
export function warnRing(): Entity {
  return quad(TEX('warn'), Color3.create(1, 0.62, 0.42), 1.4, 0.95)
}
/** A broken ring of sparks and cinders that closes in on a warning and meets it at the moment the blow lands. */
export function warnCloser(): Entity {
  return quad(TEX('closer'), Color3.create(1, 0.68, 0.45), 1.6, 0.95)
}
export function warnLane(): Entity {
  return quad(TEX('lane'), Color3.create(1, 0.3, 0.06), 2.2, 0.85)
}
/** Embers and heat rising off a warning ring (a few metres at most), so it is seen from the player's low camera. */
export function warnEmbers(): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: PARK })
  emitter(e, {
    active: false, loop: true, rate: 34, maxParticles: 40, lifetime: 1.1, gravity: -1.2,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(6, 0.2, 6) }),
    initialVelocitySpeed: { start: 0.3, end: 1.2 }, additionalForce: Vector3.create(0, 1.6, 0),
    initialSize: { start: 0.26, end: 0.68 }, sizeOverTime: { start: 1, end: 0.3 },
    initialColor: { start: Color4.create(1, 0.55, 0.2, 1), end: Color4.create(1, 0.2, 0.05, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.2, 0.05, 0) },
    texture: { src: TEX('streak') }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: false, faceTravelDirection: true
  })
  return e
}
/** Start the embers over (x, z), or stop them (null). */
export function embersAt(e: Entity, x: number | null, z = 0): void {
  if (x === null) {
    emitterOn(e, false)
    return
  }
  Transform.getMutable(e).position = Vector3.create(x, DESK.y + 0.2, z)
  emitterOn(e, true)
}
/** Lay a warning flat on the desk at (x, z), turned `yaw` degrees, `w` wide and `d` deep. */
export function lay(e: Entity, x: number, z: number, w: number, d: number, yaw = 0, lift = 0.07): void {
  const tr = Transform.getMutable(e)
  tr.position = Vector3.create(x, DESK.y + lift, z)
  tr.rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, yaw, 0), FLAT)
  tr.scale = Vector3.create(w, d, 1)
}
export { park }

// ───────────────────────── fire along the breath's lane, the burning spot of his eyes ─────────────────────────
/** Flames rising off the desk along a lane: the entity is placed by bossFight.ts (child of the pivot, pointing along
 *  the lane), the box is the lane's size. */
const extras = new Map<Entity, { e: Entity; scale: Vector3 }[]>()
export function laneFire(e: Entity, length: number, width: number, tall = 1): void {
  // the fire poured along the desk: a river of it streaming away from him (fx-flow lying on the wood) with flames
  // standing up out of it (two curtains of fx-curtain along its length, a little apart, the fire running through them)
  const parts: { e: Entity; scale: Vector3 }[] = []
  const carpet = streamPlane(TEX('flow'), Color3.create(1, 0.75, 0.5), 1.0, 0.95, length / 9, 1)
  Transform.getMutable(carpet).parent = e
  // (the river starts inside the splash where his stream lands, 24 m out: under his chin there is no fire)
  const far = -length * 0.208
  Transform.getMutable(carpet).position = Vector3.create(0, -0.32, far)
  Transform.getMutable(carpet).rotation = Quaternion.multiply(Quaternion.fromEulerDegrees(0, 90, 0), FLAT)
  stream(carpet, 1, 0.9)
  parts.push({ e: carpet, scale: Vector3.create(length * 0.58, width * 2.3, 1) })
  // (`tall`: the curtains' and flames' height; the breath's band is low, 30 Nov: a knee-high stripe you jump)
  for (const [x, turn, h0, speed] of [[-width * 0.34, 88, 4.2, 0.3], [width * 0.36, 92, 3.5, 0.36], [0, 90, 2.6, 0.42]]) {
    const h = h0 * tall
    const c = streamPlane(TEX('curtain'), Color3.create(1, 0.8, 0.6), 1.0, 1, length / 34, 1)
    Transform.getMutable(c).parent = e
    Transform.getMutable(c).position = Vector3.create(x, h / 2 - (tall < 1 ? 0.3 : 0.45), far)
    Transform.getMutable(c).rotation = Quaternion.fromEulerDegrees(0, turn, 0)
    stream(c, 1, speed)
    parts.push({ e: c, scale: Vector3.create(length * 0.58, h, 1) })
  }
  for (const q of parts) Transform.getMutable(q.e).scale = SPECK
  extras.set(e, parts)
  emitter(e, {
    active: false, loop: true, rate: Math.min(130, 20 + length * 3.5), maxParticles: Math.min(130, 20 + length * 3.5), lifetime: 1.0, gravity: -1.5,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(width, 0.3, length) }),
    initialVelocitySpeed: { start: 0.3, end: 1.2 },
    additionalForce: Vector3.create(0, 4.6 * tall, 0),
    initialSize: { start: 1.9 * Math.max(0.4, tall), end: 3.2 * Math.max(0.4, tall) }, sizeOverTime: { start: 0.8, end: tall < 1 ? 1.1 : 1.8 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 60),
    initialColor: { start: Color4.create(1, 0.92, 0.75, 1), end: Color4.create(1, 0.7, 0.45, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.7, 0.2, 0.06, 0) },
    texture: { src: TEX('flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 64 },
    blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
}
/** Where the jet meets the desk it splashes: flames thrown forward and up along the desk (the entity points along
 *  the lane). */
export function splashFire(e: Entity): void {
  emitter(e, {
    active: false, loop: true, rate: 90, maxParticles: 60, lifetime: 0.6, gravity: -0.8,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Cone({ angle: 35, radius: 1.2 }),
    initialVelocitySpeed: { start: 6, end: 12 },
    initialSize: { start: 1.4, end: 2.6 }, sizeOverTime: { start: 0.6, end: 2 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, -90),
    initialColor: { start: Color4.create(1, 0.95, 0.8, 1), end: Color4.create(1, 0.7, 0.4, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.8, 0.25, 0.06, 0) },
    texture: { src: TEX('flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 64 / 0.6 },
    blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
}
/** The heat of the jet on the desk under it: a wide glowing pool (bossFight.ts lays it where the jet lands). */
export function heatGlow(): Entity {
  return quad(TEX('pool'), Color3.create(1, 0.6, 0.3), 1.4, 0.85)
}
export function fireOn(e: Entity, on: boolean): void {
  emitterOn(e, on)
  for (const q of extras.get(e) ?? []) Transform.getMutable(q.e).scale = on ? q.scale : SPECK
}

/** Flames licking up where his eyes' beams touch the desk (bossFight.ts moves the entity). */
export function spotFire(e: Entity): void {
  emitter(e, {
    active: false, loop: true, rate: 50, maxParticles: 40, lifetime: 0.55, gravity: -1,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Sphere({ radius: 0.7 }),
    initialVelocitySpeed: { start: 0.3, end: 1 }, additionalForce: Vector3.create(0, 4, 0),
    initialSize: { start: 0.8, end: 1.4 }, sizeOverTime: { start: 0.7, end: 1.5 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 80),
    initialColor: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.85, 0.7, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 1, 1, 0) },
    texture: { src: TEX('flamejet') }, spriteSheet: { tilesX: 8, tilesY: 8, framesPerSecond: 64 / 0.7 },
    blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
}

// ───────────────────────── the rolling wall of cigar smoke ─────────────────────────
/** One stretch of the wall: a box of smoke `w` wide, moved by bossFight.ts (the particles ride with it). */
export function smokeStretch(e: Entity, w: number): void {
  emitter(e, {
    active: false, loop: true, rate: Math.min(70, 6 + w * 1.5), maxParticles: Math.min(70, Math.round(8 + w * 1.4)), lifetime: 1.6, gravity: 0,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_LOCAL,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(Math.max(1, w), 3, 2) }),
    initialVelocitySpeed: { start: 0.2, end: 0.8 }, additionalForce: Vector3.create(0, 0.6, 0),
    initialSize: { start: 6, end: 9 }, sizeOverTime: { start: 0.75, end: 1.3 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 35),
    initialColor: { start: Color4.create(0.78, 0.72, 0.64, 0.9), end: Color4.create(0.6, 0.57, 0.54, 0.8) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.55, 0.55, 0.6, 0) },
    texture: { src: TEX('smokepuff') }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 16 / 1.6 },
    blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  })
}
export { emitterOn }

// ───────────────────────── the elevator ─────────────────────────
// Far at the end of the office, at the giant's floor (tools/blender/build_set.py leaves its brass frame and floor
// dial there): its two steel doors and the lit cab behind them (tools/blender/build_elevator.py). At the end the doors
// slide apart on the warm cab; its light fans out across the dark floor toward you, the sides of the fan the door
// frame's soft shadows (fx-doorlight), dust turning in the beam.
const LIFT_AT = Vector3.create(DESK.x + 78, DESK.y - 20, DESK.z + 45.2)
const LEAF = 9.6
type Lift = { cab: Entity; doors: Entity[]; floor: Entity; dust: Entity }
let lift: Lift | null = null
function makeLift(): Lift {
  const model = (src: string, at: Vector3) => {
    const e = engine.addEntity()
    Transform.create(e, { position: at })
    GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    return e
  }
  const cab = model('assets/models/fx-elevator-cab.glb', Vector3.create(LIFT_AT.x, LIFT_AT.y, LIFT_AT.z + 0.7))
  // (its depth comes in along -z: turned round, it goes back into the dark behind the doors)
  Transform.getMutable(cab).rotation = Quaternion.fromEulerDegrees(0, 180, 0)
  const doors = [-1, 1].map((s) => model('assets/models/fx-elevator-door.glb', Vector3.create(LIFT_AT.x + (s * LEAF) / 2, LIFT_AT.y, LIFT_AT.z + 0.3)))
  const floor = quad(TEX('doorlight'), Color3.create(1, 0.88, 0.7), 1.4, 1)
  const dust = engine.addEntity()
  Transform.create(dust, { position: Vector3.create(LIFT_AT.x, LIFT_AT.y + 16, LIFT_AT.z - 14) })
  emitter(dust, {
    active: false, loop: true, rate: 14, maxParticles: 90, lifetime: 7, gravity: 0,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(18, 30, 26) }),
    initialVelocitySpeed: { start: 0.05, end: 0.25 }, additionalForce: Vector3.create(0.03, 0.02, -0.02),
    initialSize: { start: 0.08, end: 0.2 },
    initialColor: { start: Color4.create(1, 0.88, 0.65, 0.7), end: Color4.create(1, 0.8, 0.55, 0.5) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 1, 1, 0) },
    texture: { src: TEX('glow') }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
  return { cab, doors, floor, dust }
}
/** The elevator's doors `open` 0..1 (0: shut, the office dark), its light on the floor and the dust in it. */
export function elevatorLight(open: number): void {
  if (!lift) lift = makeLift()
  const k = Math.max(0, Math.min(1, open))
  const ease = k * k * (3 - 2 * k)
  lift.doors.forEach((d, i) => {
    const s = i === 0 ? -1 : 1
    Transform.getMutable(d).position = Vector3.create(LIFT_AT.x + s * (LEAF / 2 + LEAF * 0.98 * ease), LIFT_AT.y, LIFT_AT.z + 0.3)
  })
  if (k <= 0) {
    park(lift.floor)
    emitterOn(lift.dust, false)
    return
  }
  // the fan of light on the floor: as wide as the gap at the door, widening away from it
  const len = 70
  const tr = Transform.getMutable(lift.floor)
  tr.position = Vector3.create(LIFT_AT.x, LIFT_AT.y + 0.06, LIFT_AT.z - len / 2 + 0.4)
  tr.rotation = FLAT
  // (the picture's fan is 0.32 of its width at the door: there it is exactly the gap)
  tr.scale = Vector3.create(Math.max(0.5, LEAF * 2 * ease) / 0.32, len, 1)
  emitterOn(lift.dust, ease > 0.3)
}
/** (the elevator's lit cab and doors are made with the fight's effects and stay hidden until the ending) */
export function setupLift(): void {
  if (!lift) lift = makeLift()
  showLift(false)
}
/** the lit cab and its doors shown (the ending) or hidden (the fight: an orange box at the back otherwise) */
export function showLift(on: boolean): void {
  if (!lift) lift = makeLift()
  for (const e of [lift.cab, ...lift.doors]) Transform.getMutable(e).scale = on ? Vector3.One() : Vector3.Zero()
  if (!on) {
    park(lift.floor)
    emitterOn(lift.dust, false)
  }
}

// ───────────────────────── the clock of all of it ─────────────────────────
let fadeTick = 0
export function setupFightFx(): void {
  // (the flash and the dust ring made now, so their pictures are loaded before the first blow)
  popAt('flash', PARK, 0.001, 0.001, 0.01)
  popAt('shock', PARK, 0.001, 0.001, 0.01)
  popAt('crack', PARK, 0.001, 0.001, 0.01)
  setupLift()
  // (and the marks' pool: a quad made in the middle of the fight draws a black square until its picture loads)
  while (decals.length < 18) decals.push({ e: quad(TEX('scorch'), Color3.Black(), 0, 0), left: 0, life: 1, tex: TEX('scorch'), color: Color3.Black(), glow: 0, shown: -1 })
  // (these only warm their pictures, so they are made one at a time from the third second, not in the first frame with
  // everything else: src/preload.ts)
  const warm = ['crack', 'pool', 'groove', 'firering', 'curtain', 'flow', 'flowcore', 'beam', 'impact', 'skullcrack', 'cracklight']
  let warmT = -3
  engine.addSystem((dt) => {
    if (warm.length) {
      warmT += dt
      if (warmT >= 0) {
        warmT = -0.3
        park(quad(TEX(warm.shift()!), Color3.Black(), 0, 0))
      }
    }
    for (const p of pops) {
      if (p.t >= p.len) continue
      p.t += dt
      const k = Math.min(1, p.t / p.len)
      const s = p.from + (p.to - p.from) * (1 - (1 - k) * (1 - k))
      const tr = Transform.getMutable(p.e)
      tr.scale = Vector3.create(s, s, 1)
      if (p.t >= p.len) park(p.e)
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]
      b.t += dt
      if (b.t > 0.14) emitterOn(b.e, false)
      if (b.t > 2.5) {
        dropEmitter(b.e)
        engine.removeEntity(b.e)
        bursts.splice(i, 1)
      }
    }
    // the marks fade out in the last third of their life (a material write ten times a second at most)
    fadeTick += dt
    if (fadeTick < 0.1) return
    const step = fadeTick
    fadeTick = 0
    for (const d of decals) {
      if (d.left <= 0) continue
      d.left -= step
      if (d.left <= 0) {
        park(d.e)
        continue
      }
      const a = Math.min(1, d.left / (d.life / 3))
      const q = Math.round(a * 12) / 12
      if (q !== d.shown) {
        d.shown = q
        paint(d.e, d.tex, d.color, d.glow * q, 0.95 * q)
      }
    }
  })
}
