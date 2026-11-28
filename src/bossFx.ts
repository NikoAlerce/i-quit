// The Boss's breath of fire and his cigar smoke, ready for the fight to switch on (art only: nothing here decides when).
//
// The fight plays his clips (src/bossFight.ts); these are the effects that go with two of them. Timings are in the
// clips' own frames at 30 fps (tools/blender/build_boss.py writes them, see VILLAIN_CLIPS):
//   breath  135 frames: the fire pours from his mouth from frame 46 to 104  ->  bossBreath(boss, true / false)
//   cigar   190 frames: he takes the cigar at 39, draws 72-104, blows smoke 122-166, puts it back at 183
//           ->  cigarInHand(true / false) at 39 / 183, bossSmoke(boss, true / false) at 122 / 166
//   lean    120 frames: hands on the desk at 22, the skull thrust out at 34, laughing 38-92, upright at 120
// At speed s a frame f comes at f / 30 / s seconds.
//
// The emitters ride on the Boss's entity (so they follow the fight's pivot) at where his mouth is in that clip's
// moment; his head's motion inside a clip is not followed (the scene cannot read his bones).
import { engine, Entity, ParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace, Transform } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { emitter, emitterOn } from './budget'
import { setDeskCigar } from './office'

export const VILLAIN_TIMING = {
  lean: { frames: 120, handsPlanted: 22, skullOut: 34, laugh: [38, 92] },
  breath: { frames: 135, breath: [46, 104] },
  cigar: { frames: 190, takes: 39, draw: [72, 104], blow: [122, 166], putsBack: 183 }
} as const

// where his mouth is during the breath and the blow, in the Boss model's own space (a man's metres; the entity is
// scaled 20 times): Blender's (x, y, z) as (-x, z, -y). Written from art-src/villain-clips.json.
const MOUTH_BREATH = Vector3.create(-0.041, 1.332, 0.477)
const MOUTH_BLOW = Vector3.create(-0.046, 1.566, 0.251)
// how steeply the breath pours down (degrees below his front): at 45 the stream, from 7.2 m above the desk, meets it
// about 15-17 m in front of the fight's pivot, where src/bossFight.ts lays the burning lane
const BREATH_PITCH = 45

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

/** His breath of fire: a roaring jet from the mouth, in four layers that overlap so no single sprite can be picked
 *  out: a white-hot core that tears into a turbulent orange body, dark smoke rolling off its far end, and sparks.
 *  All of it is left behind in the world as he sweeps, so the jet bends like a hose. */
export function bossBreath(boss: Entity, on: boolean): void {
  const layers = [
    fx(boss, 'breath', MOUTH_BREATH, BREATH_PITCH, {
      // the core: small, many, fast, white-yellow, gone before it reaches the desk
      active: false, loop: true, rate: 240, maxParticles: 100, lifetime: 0.36, gravity: 0,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      shape: ParticleSystem.Shape.Cone({ angle: 3, radius: 0.012 }),
      initialVelocitySpeed: { start: 22, end: 27 },
      initialSize: { start: 1.4, end: 2.2 }, sizeOverTime: { start: 0.6, end: 2.8 },
      initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 260),
      initialColor: { start: Color4.create(1, 1, 0.92, 1), end: Color4.create(1, 0.9, 0.6, 1) },
      colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.7, 0.3, 0.6) },
      texture: { src: JET }, spriteSheet: sheet(0.36 * 3), blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
    }),
    fx(boss, 'breathBody', MOUTH_BREATH, BREATH_PITCH, {
      // the body: bigger, slower, turbulent, orange cooling to dark red; it swells as it flies
      active: false, loop: true, rate: 240, maxParticles: 190, lifetime: 0.8, gravity: -0.6,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      shape: ParticleSystem.Shape.Cone({ angle: 7, radius: 0.02 }),
      initialVelocitySpeed: { start: 17, end: 23 }, limitVelocity: { speed: 24, dampen: 0.08 },
      initialSize: { start: 2.4, end: 3.6 }, sizeOverTime: { start: 0.5, end: 3.4 },
      initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, -150),
      initialColor: { start: Color4.create(1, 0.95, 0.85, 1), end: Color4.create(1, 0.75, 0.5, 1) },
      colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.8, 0.25, 0.08, 0) },
      texture: { src: JET }, spriteSheet: sheet(0.8), blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
    }),
    fx(boss, 'breathSmoke', MOUTH_BREATH, BREATH_PITCH - 6, {
      // black smoke rolling off the jet's far end
      active: false, loop: true, rate: 40, maxParticles: 60, lifetime: 1.4, gravity: -0.5,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      shape: ParticleSystem.Shape.Cone({ angle: 10, radius: 0.03 }),
      initialVelocitySpeed: { start: 13, end: 17 }, limitVelocity: { speed: 15, dampen: 0.25 },
      additionalForce: Vector3.create(0, 2.2, 0),
      initialSize: { start: 3.5, end: 5 }, sizeOverTime: { start: 0.4, end: 3 },
      initialRotation: Quaternion.fromEulerDegrees(0, 0, 0), rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 40),
      initialColor: { start: Color4.create(0.09, 0.07, 0.06, 1), end: Color4.create(0.16, 0.11, 0.08, 1) },
      colorOverTime: { start: Color4.create(1, 1, 1, 0.05), end: Color4.create(1, 1, 1, 0.6) },
      texture: { src: 'assets/textures/fx-smoke.png' }, blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
    }),
    fx(boss, 'breathSparks', MOUTH_BREATH, BREATH_PITCH, {
      active: false, loop: true, rate: 70, maxParticles: 60, lifetime: 0.8, gravity: 1.2,
      simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
      shape: ParticleSystem.Shape.Cone({ angle: 16, radius: 0.03 }),
      initialVelocitySpeed: { start: 18, end: 30 },
      initialSize: { start: 0.12, end: 0.3 }, sizeOverTime: { start: 1, end: 0.2 },
      initialColor: { start: Color4.create(1, 0.95, 0.7, 1), end: Color4.create(1, 0.55, 0.15, 1) },
      colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.3, 0.05, 0) },
      texture: { src: 'assets/textures/fx-spark.png' }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
    })
  ]
  for (const e of layers) emitterOn(e, on)
}

// where his mouth is through the breath clip (seconds at speed 1; model space as above): his jaw bone sampled in
// Blender, the x turned to how it shows in the scene. His head sways about a metre each way while he breathes.
const MOUTH_TRACK: number[][] = [
  [1.375, -0.011, 1.506, 0.259], [1.5, -0.005, 1.363, 0.424], [1.75, -0.003, 1.355, 0.43], [1.875, -0.01, 1.356, 0.428],
  [2.0, -0.033, 1.357, 0.422], [2.125, -0.049, 1.357, 0.418], [2.25, -0.055, 1.356, 0.418], [2.375, -0.054, 1.355, 0.418],
  [2.5, -0.041, 1.357, 0.421], [2.625, -0.02, 1.357, 0.425], [2.75, 0.001, 1.356, 0.43], [2.875, 0.023, 1.355, 0.432],
  [3.0, 0.044, 1.356, 0.431], [3.125, 0.053, 1.357, 0.428], [3.25, 0.052, 1.357, 0.429], [3.375, 0.044, 1.355, 0.431],
  [3.5, -0.008, 1.358, 0.429]
]
/** Keep the breath's emitters at his mouth for the breath clip's time `t` (seconds at speed 1). */
export function breathAt(t: number): void {
  const k = MOUTH_TRACK
  let i = 0
  while (i < k.length - 2 && k[i + 1][0] < t) i++
  const a = k[i]
  const b = k[i + 1]
  const f = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])))
  const at = Vector3.create(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f)
  for (const key of ['breath', 'breathBody', 'breathSmoke', 'breathSparks']) {
    const e = made.get(key)
    if (e) Transform.getMutable(e).position = at
  }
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
