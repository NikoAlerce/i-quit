// The Boss's breath of fire and his cigar smoke, ready for the fight to switch on (art only: nothing here decides when).
//
// The fight plays his clips (src/bossFight.ts); these are the effects that go with two of them. Timings are in the
// clips' own frames at 30 fps (tools/blender/build_boss.py writes them, see VILLAIN_CLIPS):
//   breath  175 frames: the fire pours from his mouth from frame 46 to 104  ->  bossBreath(boss, true / false)
//   cigar   190 frames: he takes the cigar at 39, draws 72-104, blows smoke 122-166, puts it back at 183
//           ->  cigarInHand(true / false) at 39 / 183, bossSmoke(boss, true / false) at 122 / 166
//   lean    120 frames: hands on the desk at 22, the skull thrust out at 34, laughing 38-92, upright at 120
// At speed s a frame f comes at f / 30 / s seconds.
//
// The emitters ride on the Boss's entity (so they follow the fight's pivot) at where his mouth is in that clip's
// moment; his head's motion inside a clip is not followed (the scene cannot read his bones).
import { Billboard, BillboardMode, engine, Entity, ParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { emitter, emitterOn } from './budget'
import { crossed, span, stream, streamPlane, TEX } from './fightFx'
import { setCigarHeat, setDeskCigar } from './office'

export const VILLAIN_TIMING = {
  lean: { frames: 120, handsPlanted: 22, skullOut: 34, laugh: [38, 92] },
  breath: { frames: 135, breath: [46, 104] },
  cigar: { frames: 190, takes: 39, draw: [72, 104], blow: [122, 166], putsBack: 183 }
} as const

// where his mouth is during the breath and the blow, in the Boss model's own space (a man's metres; the entity is
// scaled 20 times): Blender's (x, y, z) as (-x, z, -y). Written from art-src/villain-clips.json.
// the animator's `breath` (175 frames): rears back to 38, lunges 38-46, fire 46-104 from the mouth at the pivot's
// (0, 5.4, -14.9), its axis swept from (-0.25, -0.28, -0.93) to (0.25, -0.28, -0.93); winded 114-160. In the Boss
// entity's own space (20 times smaller, turned 180 degrees, waist at 0.97): x = -x/20, y = y/20 + 0.97, z = -z/20
const MOUTH_BREATH = Vector3.create(0, 1.215, 0.755) // (third export: the mouth at (0, 4.9, -15.1), its axis 30 degrees down)
const MOUTH_BLOW = Vector3.create(-0.046, 1.566, 0.251)
// how steeply the breath pours down (degrees below his front): at 45 the stream, from 7.2 m above the desk, meets it
// about 15-17 m in front of the fight's pivot, where src/bossFight.ts lays the burning lane
const BREATH_PITCH = 30 // along his mouth's axis: from 4.9 m up it meets the desk ~8.5 m on; the flames on the desk carry it on
/** the drawn stream is thrown further forward than the axis before it falls: THROW degrees down for THROW_LEN metres,
 *  then FALL degrees down onto the desk (it lands ~10 m on from his mouth, where src/bossFight.ts splashes it) */
const THROW = 14
const THROW_LEN = 8
const FALL = 52

const made = new Map<string, Entity>()

function fx(boss: Entity, key: string, at: Vector3, pitchDown: number, def: Parameters<typeof emitter>[1]): Entity {
  let e = made.get(key)
  if (!e) {
    e = engine.addEntity()
    // the cone points along the entity's forward: his front, tipped down toward the desk
    Transform.create(e, { parent: boss, position: at, rotation: Quaternion.fromEulerDegrees(pitchDown, 0, 0) })
    emitter(e, def)
    made.set(key, e)
  }
  return e
}

/** The flipbook of one gout of flame through its life (tools/make_flame_jet.py: 8 x 8 frames, white-hot to wisps). */
const JET = 'assets/textures/fx-flamejet.png'
/** play the 64 frames once over a particle's life */
const sheet = (life: number) => ({ tilesX: 8, tilesY: 8, framesPerSecond: 64 / life })

/** His breath of fire, one continuous stream from inside his open jaw down to the desk: a white-yellow core and a
 *  turbulent orange body (crossed planes the fire streams through, tools/make_vfx.py: fx-flowcore, fx-flow), widening
 *  as it goes; round it gouts of flame tearing off its edges, black smoke rolling up off it, sparks; the light of it on
 *  his jaw and chest. The particles are left behind in the world as he sweeps, so the edges trail like a hose's. */
let jet: Entity | null = null
const jetParts: { e: Entity; from: number; len: number; w: number }[] = []
let jaw: Entity | null = null
let jetOn = false
let jetT = 0
function makeJet(boss: Entity): void {
  const j = engine.addEntity()
  jet = j
  // (the Boss is 20 times a man: under him a metre is 1/20)
  Transform.create(j, { parent: boss, position: MOUTH_BREATH, rotation: Quaternion.fromEulerDegrees(BREATH_PITCH, 0, 0), scale: Vector3.create(0.05, 0.05, 0.05) })
  // two legs: thrown forward out of the mouth 15 degrees under the level (THROW), then bending down onto the desk
  // (FALL, from the end of the first); the sweep turns them together
  const leg = (pitch: number, at: Vector3) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: j, position: at, rotation: Quaternion.fromEulerDegrees(pitch - BREATH_PITCH, 0, 0) })
    return e
  }
  const throwLeg = leg(THROW, Vector3.Zero())
  const r = (THROW * Math.PI) / 180 - (BREATH_PITCH * Math.PI) / 180
  const fallLeg = leg(FALL, Vector3.create(0, -Math.sin(r) * THROW_LEN, Math.cos(r) * THROW_LEN))
  const add = (on: Entity, tex: string, col: Color3, glow: number, alpha: number, u: number, speed: number, from: number, len: number, w: number) => {
    for (const e of crossed(on, TEX(tex), col, glow, alpha, u, 3)) {
      stream(e, -1, speed)
      Transform.getMutable(e).scale = SPECK
      jetParts.push({ e, from, len, w })
    }
  }
  // the body: one stretch, its start inside his mouth, as thick as his jaw (its hot core is the white-yellow gouts of
  // 'breath' below: a plane for it showed as a straight line seen edge on)
  add(throwLeg, 'flow', Color3.create(1, 0.82, 0.6), 1.0, 0.9, 1.0, 2.5, -0.7, THROW_LEN + 0.9, 4.2)
  // (where it falls onto the desk it is all gouts of flame: no plane there, so no plane's end or edge to see)
  // a cloud of flame over the bend (it hides where the legs meet) and big gouts thrown along the stream: what a
  // player straight in front, the stream coming at them, sees as one roaring mass
  const gouts = (on: Entity, key: string, z: number, def: Parameters<typeof emitter>[1]) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: on, position: Vector3.create(0, 0, z) })
    emitter(e, def)
    made.set(key, e)
  }
  gouts(fallLeg, 'breathBend', 0.3, {
    active: false, loop: true, rate: 36, maxParticles: 24, lifetime: 0.55, gravity: 0.4,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Cone({ angle: 30, radius: 1 }),
    initialVelocitySpeed: { start: 4, end: 8 },
    initialSize: { start: 3.5, end: 5.5 }, sizeOverTime: { start: 0.7, end: 1.6 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 120),
    initialColor: { start: Color4.create(1, 0.95, 0.8, 1), end: Color4.create(1, 0.75, 0.5, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 0.85), end: Color4.create(0.8, 0.25, 0.08, 0) },
    texture: { src: JET }, spriteSheet: sheet(0.55), blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
  gouts(fallLeg, 'breathFall', 0.6, {
    active: false, loop: true, rate: 60, maxParticles: 34, lifetime: 0.55, gravity: 0.6,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Cone({ angle: 12, radius: 1.2 }),
    initialVelocitySpeed: { start: 12, end: 16 },
    initialSize: { start: 3, end: 5.5 }, sizeOverTime: { start: 0.6, end: 1.5 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 150),
    initialColor: { start: Color4.create(1, 0.95, 0.8, 1), end: Color4.create(1, 0.75, 0.5, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 0.9), end: Color4.create(0.85, 0.3, 0.08, 0) },
    texture: { src: JET }, spriteSheet: sheet(0.55), blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
  gouts(throwLeg, 'breathFront', 0.4, {
    active: false, loop: true, rate: 40, maxParticles: 30, lifetime: 0.7, gravity: 0.8,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Cone({ angle: 9, radius: 0.6 }),
    initialVelocitySpeed: { start: 13, end: 17 }, limitVelocity: { speed: 16, dampen: 0.15 },
    initialSize: { start: 3, end: 5 }, sizeOverTime: { start: 0.5, end: 1.5 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, -90),
    initialColor: { start: Color4.create(1, 0.95, 0.85, 1), end: Color4.create(1, 0.75, 0.5, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 0.8), end: Color4.create(0.8, 0.25, 0.08, 0) },
    texture: { src: JET }, spriteSheet: sheet(0.7), blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })
  // his fire's light on his jaw, his skull from below and his chest: a glow just out of his mouth, toward the players
  const g = streamPlane(TEX('pool'), Color3.create(1, 0.6, 0.3), 1.2, 0.6)
  jaw = g
  Transform.getMutable(g).parent = throwLeg
  Transform.getMutable(g).scale = SPECK
  Billboard.create(g, { billboardMode: BillboardMode.BM_ALL })
}
/** a hidden part keeps a speck of a size: a renderer shrunk to nothing is dropped, and its first showing costs a hitch */
const SPECK = Vector3.create(0.001, 0.001, 0.001)
export function bossBreath(boss: Entity, on: boolean): void {
  if (!jet) {
    makeJet(boss)
    warm = 1.2
  }
  if (on !== jetOn) {
    jetOn = on
    jetT = 0
    if (!on) {
      for (const p of jetParts) Transform.getMutable(p.e).scale = SPECK
      if (jaw) Transform.getMutable(jaw).scale = SPECK
    }
  }
  const layers = [
    fx(boss, 'breath', MOUTH_BREATH, BREATH_PITCH, {
      // gouts tearing off the stream near the mouth: small, fast, white-yellow
      active: false, loop: true, rate: 80, maxParticles: 32, lifetime: 0.36, gravity: 1,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      shape: ParticleSystem.Shape.Cone({ angle: 5, radius: 0.012 }),
      initialVelocitySpeed: { start: 22, end: 27 },
      initialSize: { start: 1.4, end: 2.2 }, sizeOverTime: { start: 0.6, end: 2.8 },
      initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 260),
      initialColor: { start: Color4.create(1, 1, 0.92, 1), end: Color4.create(1, 0.9, 0.6, 1) },
      colorOverTime: { start: Color4.create(1, 1, 1, 0.8), end: Color4.create(1, 0.7, 0.3, 0) },
      texture: { src: JET }, spriteSheet: sheet(0.36 * 3), blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
    }),
    fx(boss, 'breathBody', MOUTH_BREATH, BREATH_PITCH, {
      // tongues licking off its edges: bigger, slower, orange cooling to dark red; they swell as they fly
      active: false, loop: true, rate: 100, maxParticles: 84, lifetime: 0.8, gravity: 1.4,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      shape: ParticleSystem.Shape.Cone({ angle: 12, radius: 0.03 }),
      initialVelocitySpeed: { start: 12, end: 17 }, limitVelocity: { speed: 18, dampen: 0.1 },
      initialSize: { start: 3, end: 4.6 }, sizeOverTime: { start: 0.5, end: 3.2 },
      initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, -150),
      initialColor: { start: Color4.create(1, 0.95, 0.85, 1), end: Color4.create(1, 0.75, 0.5, 1) },
      colorOverTime: { start: Color4.create(1, 1, 1, 0.7), end: Color4.create(0.8, 0.25, 0.08, 0) },
      texture: { src: JET }, spriteSheet: sheet(0.8), blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
    }),
    fx(boss, 'breathSmoke', MOUTH_BREATH, BREATH_PITCH - 8, {
      // black smoke rolling up off the stream
      active: false, loop: true, rate: 46, maxParticles: 70, lifetime: 1.6, gravity: -0.6,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      shape: ParticleSystem.Shape.Cone({ angle: 12, radius: 0.03 }),
      initialVelocitySpeed: { start: 11, end: 16 }, limitVelocity: { speed: 10, dampen: 0.3 },
      additionalForce: Vector3.create(0, 3.2, 0),
      initialSize: { start: 3.5, end: 5.5 }, sizeOverTime: { start: 0.4, end: 3.2 },
      initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 40),
      initialColor: { start: Color4.create(0.07, 0.055, 0.05, 1), end: Color4.create(0.13, 0.09, 0.07, 1) },
      colorOverTime: { start: Color4.create(1, 1, 1, 0.05), end: Color4.create(1, 1, 1, 0.65) },
      texture: { src: 'assets/textures/fx-smokepuff.png' }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 16 / 1.6 },
      blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
    }),
    fx(boss, 'breathSparks', MOUTH_BREATH, BREATH_PITCH, {
      active: false, loop: true, rate: 70, maxParticles: 60, lifetime: 0.8, gravity: 1.2,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      shape: ParticleSystem.Shape.Cone({ angle: 16, radius: 0.03 }),
      initialVelocitySpeed: { start: 18, end: 30 },
      initialSize: { start: 0.31, end: 0.78 }, sizeOverTime: { start: 1, end: 0.2 },
      initialColor: { start: Color4.create(1, 0.95, 0.7, 1), end: Color4.create(1, 0.55, 0.15, 1) },
      colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.3, 0.05, 0) },
      texture: { src: 'assets/textures/fx-streak.png' }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: false, faceTravelDirection: true
    })
  ]
  for (const e of [...layers, made.get('breathBend')!, made.get('breathFront')!, made.get('breathFall')!]) emitterOn(e, on)
}

/** The first blast costs nothing: when the breath is made (the scene's start) it all runs once for a second far under
 *  the desk, out of sight (the pictures load, the renderers and particle systems are built), then rests. */
let warm = 0
const WARM_KEYS = ['breath', 'breathBody', 'breathSmoke', 'breathSparks', 'breathBend', 'breathFront', 'breathFall']
function runWarm(dt: number): void {
  const first = warm === 1.2
  warm = Math.max(0, warm - dt)
  const under = Vector3.create(0, -3, 0)
  if (jet) Transform.getMutable(jet).position = warm > 0 ? under : MOUTH_BREATH
  for (const key of WARM_KEYS) {
    const e = made.get(key)
    if (!e) continue
    if (!['breathBend', 'breathFront', 'breathFall'].includes(key)) Transform.getMutable(e).position = warm > 0 ? under : MOUTH_BREATH
    emitterOn(e, warm > 0)
  }
  for (const p of jetParts) span([p.e], p.from, p.len, warm > 0 ? p.w : 0.001)
  if (first) console.log('[fx] warming the breath')
}
/** the stream reaches out of his mouth in a fifth of a second and then holds, swelling and thinning a little */
export function runJet(dt: number): void {
  if (warm > 0) return runWarm(dt)
  if (!jetOn) return
  jetT += dt
  const k = Math.min(1, jetT / 0.18)
  const pulse = 1 + 0.06 * Math.sin(jetT * 23) + 0.04 * Math.sin(jetT * 37)
  for (const p of jetParts) span([p.e], p.from * k, p.len * k, p.w * pulse * (0.5 + 0.5 * k))
  if (jaw) {
    const tr = Transform.getMutable(jaw)
    tr.position = Vector3.create(0, -0.9, 1.8)
    const s = 11 * (0.85 + 0.15 * Math.sin(jetT * 17)) * k
    tr.scale = Vector3.create(s, s, 1)
  }
}

/** Keep the breath's emitters at his mouth for the breath clip's time `t` (seconds at speed 1): the head sweeps the
 *  blast from the players' left to their right, 14.5 degrees each way, through the fire (frames 46-104). */
export function breathAt(t: number): void {
  const k = Math.max(0, Math.min(1, (t - 46 / 30) / (58 / 30)))
  const rot = Quaternion.fromEulerDegrees(BREATH_PITCH, 14.5 - 29 * k, 0)
  // (the particles of the body leave along the thrown leg; gravity bends them down)
  const thrown = Quaternion.fromEulerDegrees(THROW + 4, 14.5 - 29 * k, 0)
  for (const key of ['breath', 'breathBody', 'breathSmoke', 'breathSparks']) {
    const e = made.get(key)
    if (!e) continue
    const tr = Transform.getMutable(e)
    tr.position = MOUTH_BREATH
    tr.rotation = key === 'breathSmoke' ? Quaternion.fromEulerDegrees(BREATH_PITCH - 8, 14.5 - 29 * k, 0) : key === 'breathBody' ? thrown : rot
  }
  if (jet) Transform.getMutable(jet).rotation = rot
}

/** The long stream of cigar smoke he blows across the desk. */
export function bossSmoke(boss: Entity, on: boolean): void {
  const e = fx(boss, 'smoke', MOUTH_BLOW, 24, {
    active: false, loop: true, rate: 40, maxParticles: 150, lifetime: 3.6, gravity: 0,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Cone({ angle: 6, radius: 0.02 }),
    initialVelocitySpeed: { start: 10, end: 13 },
    limitVelocity: { speed: 13, dampen: 0.15 },
    additionalForce: Vector3.create(0, 0.1, 0),
    initialSize: { start: 1.4, end: 2.2 }, sizeOverTime: { start: 0.6, end: 5 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0),
    rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 30),
    initialColor: { start: Color4.create(0.9, 0.8, 0.68, 0.95), end: Color4.create(0.78, 0.74, 0.7, 0.8) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.4, 0.42, 0.48, 0) },
    texture: { src: 'assets/textures/fx-smokepuff.png' }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 4.4 },
    blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  })
  emitterOn(e, on)
}

/** While he holds the cigar (clip 'cigar', frames 39 to 183) the one in the ashtray and its smoke are hidden. */
export function cigarInHand(inHand: boolean): void {
  setDeskCigar(!inHand)
}

// ───────────────────────── the lit end of his cigar ─────────────────────────
// The model's held cigar keeps the set's baked lit end, which read white: src/office.ts dresses it with a repainted
// picture (tools/make_cigar_coal.py) at three heats, the coal brightening to hot orange on his draws and dull red
// between, never white; a thin thread of smoke rises off it all the time. src/bossFight.ts says each frame where the
// end is (src/bossSockets.ts, null when the cigar is not in his hand) and how hard he is drawing (0..1).
let thread: Entity | null = null
export function runCigar(end: Vector3 | null, heat: number): void {
  setCigarHeat(heat > 0.75 ? 2 : heat > 0.4 ? 1 : 0)
  if (!thread) {
    thread = engine.addEntity()
    Transform.create(thread, { position: Vector3.Zero() })
    emitter(thread, {
      active: false, loop: true, rate: 6, maxParticles: 26, lifetime: 4, gravity: 0,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD, shape: ParticleSystem.Shape.Sphere({ radius: 0.05 }),
      initialVelocitySpeed: { start: 0.05, end: 0.15 }, additionalForce: Vector3.create(0.03, 0.35, 0),
      initialSize: { start: 0.12, end: 0.22 }, sizeOverTime: { start: 1, end: 9 },
      initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 20),
      initialColor: { start: Color4.create(0.78, 0.72, 0.66, 0.45), end: Color4.create(0.7, 0.66, 0.62, 0.35) },
      colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.6, 0.6, 0.62, 0) },
      texture: { src: 'assets/textures/fx-smokepuff.png' }, spriteSheet: { tilesX: 4, tilesY: 4, framesPerSecond: 4 },
      blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
    })
  }
  if (!end) return emitterOn(thread, false)
  Transform.getMutable(thread).position = end
  emitterOn(thread, true)
}
