// The fight's world-space effects and sounds (src/bossFight.ts decides when): the marks his blows leave on the desk,
// the warnings painted on it before a blow lands, a slam's shockwave, the flash of a blow you land, bursts of embers
// and bone chips, the fire running along the breath's lane, the rolling wall of cigar smoke, the light of the
// elevator at the end. Pictures by tools/make_fight_fx.py, sounds by tools/make_fight_sounds.py (both made by code).
//
// Everything here is pooled: quads are made once and parked out of sight, so a long fight adds no entities.
import {
  AudioSource, Billboard, BillboardMode, engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, ParticleSystem,
  PBParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace, Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { dropEmitter, emitter, emitterOn } from './budget'
import { DESK } from './office'

export const TEX = (n: string) => `assets/textures/fx-${n}.png`
const PARK = Vector3.create(DESK.x, DESK.y - 40, DESK.z)
const FLAT = Quaternion.fromEulerDegrees(90, 0, 0)

export function quad(tex: string, color: Color3, glow: number, alpha = 1, blend = true): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: PARK, rotation: FLAT, scale: Vector3.Zero() })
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
const park = (e: Entity) => {
  const tr = Transform.getMutable(e)
  tr.position = PARK
  tr.scale = Vector3.Zero()
}

// ───────────────────────── sounds ─────────────────────────
export type Sfx = 'slam' | 'whoosh' | 'fire' | 'smoke' | 'laugh' | 'roar' | 'hurt' | 'pow' | 'crack' | 'tick' | 'heart' | 'win' | 'fired' | 'ding'
const voices: Entity[] = []
let voice = 0
/** A sound at a place (spatial) or everywhere (`at` omitted). Six voices, used in turn. */
export function sfx(name: Sfx, at?: Vector3, volume = 1, pitch = 1): void {
  sound(`assets/sounds/fight-${name}.ogg`, at, volume, pitch)
}
/** Any sound file of the scene through the same six voices (src/voice.ts plays the Boss's lines with it). */
export function sound(url: string, at?: Vector3, volume = 1, pitch = 1): void {
  if (!voices.length) {
    for (let i = 0; i < 6; i++) {
      const e = engine.addEntity()
      Transform.create(e, { position: PARK })
      voices.push(e)
    }
  }
  const e = voices[voice++ % voices.length]
  Transform.getMutable(e).position = at ?? Vector3.create(DESK.x, DESK.y + 2, DESK.z)
  AudioSource.createOrReplace(e, { audioClipUrl: url, playing: true, loop: false, volume, pitch, global: !at })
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
type Pop = { e: Entity; t: number; len: number; from: number; to: number; kind: 'shock' | 'flash' }
const pops: Pop[] = []
function popAt(kind: 'shock' | 'flash', at: Vector3, from: number, to: number, len: number): void {
  let p = pops.find((q) => q.kind === kind && q.t >= q.len)
  if (!p) {
    const e = kind === 'shock' ? quad(TEX('shock'), Color3.create(1, 0.85, 0.65), 1.4, 1) : quad(TEX('impact'), Color3.create(1, 0.9, 0.7), 3, 1)
    if (kind === 'flash') Billboard.create(e, { billboardMode: BillboardMode.BM_ALL })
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
/** The white-hot star of a blow you land, facing the camera. */
export function flash(at: Vector3, size: number): void {
  popAt('flash', at, size * 0.4, size, 0.22)
}

// ───────────────────────── bursts ─────────────────────────
type Burst = { e: Entity; t: number }
const bursts: Burst[] = []
/** One puff of particles: 'embers' (a slam, the fire), 'chips' (bone off his skull or his knuckles), 'dust' (the desk). */
export function burst(at: Vector3, kind: 'embers' | 'chips' | 'dust', size = 1): void {
  if (bursts.length >= 4) {
    // the oldest makes way: never more than four at once (the scene's particle budget)
    const old = bursts.shift()!
    dropEmitter(old.e)
    engine.removeEntity(old.e)
  }
  const e = engine.addEntity()
  Transform.create(e, { position: at })
  const def: PBParticleSystem =
    kind === 'embers'
      ? {
          active: true, loop: true, rate: 220 * size, maxParticles: Math.round(50 * size), lifetime: 1.4, gravity: 0.6,
          simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 1.2 * size }),
          initialVelocitySpeed: { start: 3 * size, end: 9 * size }, initialSize: { start: 0.12, end: 0.35 }, sizeOverTime: { start: 1, end: 0.2 },
          initialColor: { start: Color4.create(1, 0.85, 0.5, 1), end: Color4.create(1, 0.4, 0.08, 1) },
          colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.2, 0.05, 0) },
          texture: { src: TEX('spark') }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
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
/** A warning ring (a blow will land here) or a lane (the fire will run here): bossFight.ts moves and sizes them. */
export function warnRing(): Entity {
  return quad(TEX('warn'), Color3.create(1, 0.22, 0.05), 3.6, 0.95)
}
/** A thin bright ring that closes in on a warning ring and meets it at the moment the blow lands. */
export function warnCloser(): Entity {
  return quad(TEX('closer'), Color3.create(1, 0.3, 0.08), 4, 0.95)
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
    initialSize: { start: 0.1, end: 0.26 }, sizeOverTime: { start: 1, end: 0.3 },
    initialColor: { start: Color4.create(1, 0.55, 0.2, 1), end: Color4.create(1, 0.2, 0.05, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.2, 0.05, 0) },
    texture: { src: TEX('spark') }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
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
export function laneFire(e: Entity, length: number, width: number): void {
  emitter(e, {
    active: false, loop: true, rate: 120, maxParticles: 120, lifetime: 1.0, gravity: -1.5,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(width, 0.3, length) }),
    initialVelocitySpeed: { start: 0.3, end: 1.2 },
    additionalForce: Vector3.create(0, 3.2, 0),
    initialSize: { start: 1.3, end: 2.4 }, sizeOverTime: { start: 0.8, end: 1.8 },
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
  return quad(TEX('glow'), Color3.create(1, 0.42, 0.1), 2.6, 0.85)
}
export function fireOn(e: Entity, on: boolean): void {
  emitterOn(e, on)
}

/** The burning spot of his eyes' fire: flames and embers that follow it (bossFight.ts moves the entity). */
export function spotFire(e: Entity): void {
  emitter(e, {
    active: false, loop: true, rate: 90, maxParticles: 80, lifetime: 0.7, gravity: -1,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Sphere({ radius: 1.6 }),
    initialVelocitySpeed: { start: 0.3, end: 1 }, additionalForce: Vector3.create(0, 5, 0),
    initialSize: { start: 1.4, end: 2.4 }, sizeOverTime: { start: 0.7, end: 1.6 },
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
    initialColor: { start: Color4.create(0.82, 0.76, 0.68, 0.8), end: Color4.create(0.66, 0.63, 0.6, 0.7) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.6, 0.6, 0.65, 0) },
    texture: { src: TEX('smoke') },
    blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  })
}
export { emitterOn }

// ───────────────────────── the elevator's light ─────────────────────────
/** The light spilling from the elevator's opening doors, `open` 0..1 (0 hides it). */
let slit: Entity | null = null
export function elevatorLight(open: number): void {
  if (!slit) {
    slit = quad(TEX('slit'), Color3.create(1, 0.85, 0.6), 2.5, 1)
  }
  const tr = Transform.getMutable(slit)
  if (open <= 0) return park(slit)
  // the doors' seam (tools/blender/build_set.py: EX 78, EY 46, the giant's floor 20 m under the desk's top)
  tr.position = Vector3.create(DESK.x + 78, DESK.y - 20 + 21, DESK.z + 45.2)
  tr.rotation = Quaternion.fromEulerDegrees(0, 180, 0)
  tr.scale = Vector3.create(1 + 19 * open, 42, 1)
}

// ───────────────────────── the clock of all of it ─────────────────────────
let fadeTick = 0
export function setupFightFx(): void {
  engine.addSystem((dt) => {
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
