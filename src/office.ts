// The Boss's office, at night, lit by one desk lamp: the giant desk the player stands on, the Boss behind it from the
// waist up (assets/models/boss.glb, built by tools/blender/build_boss.py), and darkness everywhere the lamp does not reach.
//
// The set is modelled and LIT in Blender (tools/blender/build_set.py): the lamp's pool, the fire's glow on the desk and
// every shadow are baked into the pictures, worn as emissive on a black base, because the Explorer here (desktop, Low
// preset) draws no scene light at all: a LightSource and the Sun component change nothing, only emissive pictures and
// the sky's ambient colours show (tested 27 Nov 2026). So the sky is made black and its ambient becomes the lamp's warm
// bounce from below on the player's avatar. What moves is made here: the fire of his eyes (a painted flame played as
// a flipbook), embers, the cigar's smoke, dust in the lamp's light. The LightSources are only an accent for clients
// that draw them (Medium and up): the lamp on the avatar and his fire.
import {
  Animator, ColorGradient, engine, Entity, EnvironmentFog, GltfContainer, GltfNodeModifiers, LightSource, Material,
  MaterialTransparencyMode, MeshCollider, MeshRenderer, ParticleSystem, PBParticleSystem_BlendMode, PBParticleSystem_SimulationSpace,
  Skybox, SkyboxTime, Sun, TextureWrapMode, Transform, Tween, VisibilityComponent
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { emitter, emitterOn, light, lightSet, setupBudget } from './budget'
import { setupDevice } from './device'

/** the middle of the desk's top */
export const DESK = Vector3.create(40, 20, -56)
const DESK_W = 50
const DESK_D = 20
const BOSS_SIZE = 20
const BOSS_WAIST = 0.97 // where the desk's top cuts him, in his own metres
export const BOSS_CLIPS = ['idle', 'typing', 'slam', 'sweep', 'chop', 'eyes', 'hit', 'death', 'taunt', 'roar'] as const
/** his three villain moves, keyed by hand (tools/blender/build_boss.py; timings in src/bossFx.ts) */
export const VILLAIN_CLIPS = ['lean', 'breath', 'cigar', 'tantrum', 'poundP', 'poundN', 'scytheL', 'scytheR', 'deathSlump', 'flick', 'swatMug', 'swatPen', 'smokeIdle'] as const
const LOOPS: Record<string, boolean> = { idle: true, typing: true, smokeIdle: true }

/** A point given in the set's own metres (tools/blender/stage.py: x across, y toward the Boss, z up from the desk top). */
export function officePoint(x: number, y: number, z: number): Vector3 {
  return Vector3.create(DESK.x + x, DESK.y + z, DESK.z + y)
}

/** the same numbers as tools/blender/stage.py */
const LAMP_BULB = officePoint(-10.80, 2.17, 7.34)
const LAMP_AIM = officePoint(-2, 6.5, 0)
const CIGAR_TIP = officePoint(-8.5, 6.0, 0.95)

const constant = (r: number, g: number, b: number): ColorGradient => ({ keys: [{ time: 0, color: Color4.create(r, g, b, 1) }] })

/** the flipbook of the eyes' fire: assets/textures/fire-sheet.png, 8 x 8 frames, painted by tools/make_fire.py */
const FIRE_SHEET = 'assets/textures/fire-sheet.png'
/** the eye-fire's four sizes (same flipbook, same root): an iris, small, two thirds, the full blaze (his rage) */
const FIRE_SHEETS = ['fire-sheet-1', 'fire-sheet-2', 'fire-sheet-3', 'fire-sheet'].map((n) => `assets/textures/${n}.png`)
/** which of them the model's cards show at each level of his rage: they stay down in the sockets (an iris, then a
 *  flame filling the orbit); what rises over the brow is drawn in front of the bone by src/eyeFx.ts */
const CARD_SHEET = [0, 1, 1, 1]
const FIRE_FPS = 22
/** how often the cards are re-dressed with the next frame: a GltfNodeModifiers write takes the Explorer a few frames to
 *  apply (its texture is reloaded), and written faster than about 10 times a second the cards never show anything but
 *  the model's own first frame (measured 28 Nov 2026: 22 a second showed the GLB's full blaze, frozen) */
const CARD_RATE = 7

/** The two scene lights (the lamp as a shadowed spot, the fire) only show on clients that draw scene lights (Medium
 *  and up); this Explorer, on Low, draws none, so they are untested and could wash out the baked look. Off until seen. */
const REAL_LIGHTS = false

export function setupOffice() {
  // the office only needs these two for its emitters and lights (the full game sets them up too: call them once)
  setupDevice()
  setupBudget()

  // ── the dark: no sky, no sun, no fog colour; the ambient is the lamp's warm bounce, from below ──
  SkyboxTime.createOrReplace(engine.RootEntity, { fixedTime: 0 })
  Skybox.createOrReplace(engine.RootEntity, {
    skyColors: { zenith: constant(0, 0, 0), horizon: constant(0.035, 0.03, 0.03), nadir: constant(0.42, 0.22, 0.1) },
    clouds: { opacity: 0 },
    stars: { brightness: 0 }
  })
  Sun.createOrReplace(engine.RootEntity, { intensity: 0, visible: false })
  EnvironmentFog.createOrReplace(engine.RootEntity, { color: constant(0, 0, 0), density: 0.004 })

  // ── the set: Blender's (x, y, z) lands on DESK + (x, z, y) ──
  for (const part of ['set-desk', 'set-lamp', 'set-props', 'set-far', 'set-cigar']) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.clone(DESK), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
    GltfContainer.create(e, { src: `assets/models/${part}.glb` })
    if (part === 'set-cigar') deskCigar = e
    setParts[part] = e
  }
  // ── far behind him, across the dark: a window, the city out of focus beyond it, rain running down the glass ──
  const city = engine.addEntity()
  Transform.create(city, { position: officePoint(0, 105, 18), scale: Vector3.create(360, 110, 1) })
  MeshRenderer.setPlane(city)
  const cityTex = Material.Texture.Common({ src: 'assets/textures/night-city.jpg' })
  Material.setPbrMaterial(city, {
    texture: cityTex, emissiveTexture: cityTex, albedoColor: Color4.create(0, 0, 0, 1),
    emissiveColor: Color3.create(1, 1, 1), emissiveIntensity: 0.55, castShadows: false
  })
  const rain = engine.addEntity()
  Transform.create(rain, { position: officePoint(0, 103, 18), scale: Vector3.create(360, 110, 1) })
  MeshRenderer.setPlane(rain, [0, 0, 0, 4, 16, 4, 16, 0, 0, 0, 0, 4, 16, 4, 16, 0])
  const rainTex = Material.Texture.Common({ src: 'assets/textures/night-rain.png', wrapMode: TextureWrapMode.TWM_REPEAT })
  Material.setPbrMaterial(rain, {
    texture: rainTex, emissiveTexture: rainTex, alphaTexture: rainTex, albedoColor: Color4.create(0, 0, 0, 1),
    emissiveColor: Color3.create(0.3, 0.38, 0.5), emissiveIntensity: 0.12,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
  })
  Tween.setTextureMoveContinuous(rain, Vector2.create(0, 1), 0.05)

  // the desk's top, flat and walkable (the model's moulded edge is only to look at)
  solid(0, 0, -0.6, DESK_W, DESK_D, 1.2)
  // what stands on it, so the player walks round it (or onto it): lamp foot and stem, telephone, ashtray, mug, nameplate
  solid(-13, 1, 0.45, 4.4, 4.4, 0.9)
  solid(-13, 1, 3, 0.9, 0.9, 6)
  solid(19, 1.5, 1.2, 5.2, 5.2, 2.4)
  solid(-8.5, 6, 0.35, 3.7, 3.7, 0.7)
  mugHome = solid(12.5, 6.8, 1, 2.4, 2.4, 2)
  solid(4, 7.8, 0.6, 5.6, 1.2, 1.2)

  // ── the Boss (the fight takes him from here: it finds him by his model and drives his clips) ──
  const boss = engine.addEntity()
  Transform.create(boss, {
    position: Vector3.create(DESK.x, DESK.y - BOSS_WAIST * BOSS_SIZE, DESK.z + 13),
    scale: Vector3.create(BOSS_SIZE, BOSS_SIZE, BOSS_SIZE),
    rotation: Quaternion.fromEulerDegrees(0, 180, 0)
  })
  GltfContainer.create(boss, { src: 'assets/models/boss.glb' })
  bossE = boss
  Animator.create(boss, {
    states: [...BOSS_CLIPS, ...VILLAIN_CLIPS].map((clip) => ({ clip, playing: clip === 'idle', loop: !!LOOPS[clip], weight: 1, speed: 1 }))
  })

  // ── the fire in his eyes, as models on his armature (EYE_FIRE 'model'): the scene's material put on once ──
  if (EYE_FIRE === 'model') {
    for (let n = 0; n <= 3; n++) {
      const e = engine.addEntity()
      // (hidden by a speck of a scale, not by visibility: a model made visible again drew a moment without our material)
      Transform.create(e, { parent: boss, scale: FIRE_SPECK })
      GltfContainer.create(e, { src: `assets/models/boss-fire-${n}.glb`, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
      Animator.create(e, { states: [...BOSS_CLIPS, ...VILLAIN_CLIPS].map((clip) => ({ clip, playing: clip === 'idle', loop: !!LOOPS[clip], weight: 1, speed: 1 })) })
      GltfNodeModifiers.create(e, { modifiers: [{ path: '', material: eyeFireTinted(WHITE_FIRE, n === 0) }] })
      fireModels.push(e)
    }
  }
  // ── the blaze in his sockets while his skull is down in the tantrum's hold (with the scene's fire, EYE_FIRE 'scene'):
  // the full model fire (assets/models/boss-fire-3.glb), playing his clips in step, shown only inside that hold ──
  if (EYE_FIRE === 'scene' && HOLD_BLAZE) {
    const e = engine.addEntity()
    Transform.create(e, { parent: boss, scale: FIRE_SPECK })
    GltfContainer.create(e, { src: 'assets/models/boss-fire-3.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    Animator.create(e, { states: [...BOSS_CLIPS, ...VILLAIN_CLIPS].map((clip) => ({ clip, playing: clip === 'idle', loop: !!LOOPS[clip], weight: 1, speed: 1 })) })
    GltfNodeModifiers.create(e, { modifiers: [{ path: '', material: eyeFireTinted(WHITE_FIRE) }] })
    VisibilityComponent.create(e, { visible: false })
    fireModels.push(e)
    holdBlazeE = e
  }
  // ── the fire in his eyes: each eye's two cards flip through the painted flame (the eyes out of step) ──
  const fireFrame = (f: number) => {
    const c = f % 8
    const r = Math.floor(f / 8) % 8
    const out = eyeShown < 0
    const tex = Material.Texture.Common({ src: FIRE_SHEETS[CARD_SHEET[Math.max(0, eyeShown)]] ?? FIRE_SHEET, offset: Vector2.create(c / 8, 1 - (r + 1) / 8), tiling: Vector2.create(1 / 8, 1 / 8) })
    return {
      material: { material: {
        $case: 'pbr' as const,
        pbr: {
          texture: tex, emissiveTexture: tex, alphaTexture: tex,
          albedoColor: Color4.create(0, 0, 0, out ? 0 : 1), emissiveColor: eyeFire, emissiveIntensity: out ? 0 : 0.95,
          transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false
        }
      } }
    }
  }
  // embers flying off the fire, and its light (on clients that draw lights); both ride on the Boss
  const embers = engine.addEntity()
  fireEmbers = embers
  Transform.create(embers, { parent: boss, position: Vector3.create(0, 1.76, 0.1) })
  emitter(embers, {
    active: true, loop: true, prewarm: true, rate: 1.5, maxParticles: 120, lifetime: 2.6, gravity: -0.6,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Sphere({ radius: 1.2 }),
    additionalForce: Vector3.create(0, 1.2, -0.4),
    initialVelocitySpeed: { start: 0.6, end: 2.6 },
    limitVelocity: { speed: 5, dampen: 0.3 },
    initialSize: { start: 0.16, end: 0.57 }, sizeOverTime: { start: 1, end: 0.1 },
    initialColor: { start: Color4.create(1, 0.82, 0.45, 1), end: Color4.create(1, 0.45, 0.1, 1) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 0.25, 0.05, 0) },
    texture: { src: 'assets/textures/fx-streak.png' }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: false, faceTravelDirection: true
  })
  // a faint dark smoke rising off the fire, above his head
  const fireSmoke = engine.addEntity()
  fireSmokeE = fireSmoke
  Transform.create(fireSmoke, { parent: boss, position: Vector3.create(0, 1.9, 0.08) })
  emitter(fireSmoke, {
    active: true, loop: true, prewarm: true, rate: 0.2, maxParticles: 30, lifetime: 6, gravity: 0,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Sphere({ radius: 0.4 }),
    additionalForce: Vector3.create(0, 1.2, 0),
    initialVelocitySpeed: { start: 0.5, end: 1.5 },
    initialSize: { start: 2, end: 3.5 }, sizeOverTime: { start: 0.7, end: 3 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0),
    rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 20),
    initialColor: { start: Color4.create(0.12, 0.09, 0.08, 0.35), end: Color4.create(0.08, 0.07, 0.07, 0.25) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 1, 1, 0) },
    texture: { src: 'assets/textures/fx-smoke.png' }, blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  })
  const fire = engine.addEntity()
  Transform.create(fire, { parent: boss, position: Vector3.create(0, 1.74, 0.25) })
  if (REAL_LIGHTS) light(fire, { type: LightSource.Type.Point({}), active: true, color: Color3.create(1, 0.42, 0.1), intensity: 60000, range: 40, shadow: false })

  // ── the lamp, for clients that draw lights: a spot from the bulb onto its pool, with shadows (the avatar's) ──
  const lamp = engine.addEntity()
  Transform.create(lamp, { position: LAMP_BULB, rotation: Quaternion.fromLookAt(LAMP_BULB, LAMP_AIM) })
  if (REAL_LIGHTS) light(lamp, { type: LightSource.Type.Spot({ innerAngle: 50, outerAngle: 110 }), active: true, color: Color3.create(1, 0.68, 0.4), intensity: 90000, range: 45, shadow: true })

  // ── the cigar's smoke, rising slow through the lamp's light ──
  const smoke = engine.addEntity()
  cigarSmoke = smoke
  Transform.create(smoke, { position: CIGAR_TIP })
  emitter(smoke, {
    active: true, loop: true, prewarm: true, rate: 2.2, maxParticles: 40, lifetime: 13, gravity: 0,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Point({}),
    additionalForce: Vector3.create(0.05, 0.16, 0.03),
    initialVelocitySpeed: { start: 0.15, end: 0.4 },
    limitVelocity: { speed: 1.4, dampen: 0.2 },
    initialSize: { start: 0.5, end: 0.9 }, sizeOverTime: { start: 0.6, end: 6 },
    initialRotation: Quaternion.fromEulerDegrees(0, 0, 0),
    rotationOverTime: Quaternion.fromEulerDegrees(0, 0, 25),
    initialColor: { start: Color4.create(0.85, 0.66, 0.48, 0.32), end: Color4.create(0.7, 0.58, 0.48, 0.24) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(0.35, 0.36, 0.42, 0) },
    texture: { src: 'assets/textures/fx-smoke.png' }, blendMode: PBParticleSystem_BlendMode.PSB_ALPHA, billboard: true
  })
  // ── dust turning in the lamp's beam ──
  const dust = engine.addEntity()
  Transform.create(dust, { position: officePoint(-7, 1, 4) })
  emitter(dust, {
    active: true, loop: true, prewarm: true, rate: 6, maxParticles: 70, lifetime: 11, gravity: 0,
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Box({ size: Vector3.create(18, 7, 14) }),
    additionalForce: Vector3.create(0.03, 0.01, 0.02),
    initialVelocitySpeed: { start: 0.02, end: 0.1 },
    initialSize: { start: 0.05, end: 0.12 },
    initialColor: { start: Color4.create(1, 0.85, 0.6, 0.55), end: Color4.create(1, 0.75, 0.5, 0.35) },
    colorOverTime: { start: Color4.create(1, 1, 1, 1), end: Color4.create(1, 1, 1, 0) },
    texture: { src: 'assets/textures/fx-glow.png' }, blendMode: PBParticleSystem_BlendMode.PSB_ADD, billboard: true
  })

  // ── the clock: the fire's frames, the fire's light breathing ──
  let t = 0
  let frame = -1
  let breath = 0
  let cardT = 0
  engine.addSystem((dt) => {
    t += dt
    cardT += dt
    const f = Math.floor(t * FIRE_FPS) % 64
    // a change of size flares: a moment of the next size up first
    if (flareLeft > 0) {
      flareLeft -= dt
      const want = flareLeft > 0 ? Math.min(3, eyeLevel + 1) : eyeLevel
      if (want !== eyeShown) {
        eyeShown = want
        eyeDirty = true
      }
    }
    // the node modifiers on him, written when something changes: the cigar in his hand (its lit end repainted as an
    // ember coal, three heats: tools/make_cigar_coal.py) and, for a few frames after a blow, his whole body white-hot
    const eyeKey = `${eyeShown},${eyeFire.r},${eyeFire.g},${eyeFire.b}`
    const cigarKey = cigarGone ? 3 : cigarStep
    if (flashWant !== flashShown || cigarKey !== cigarShown || skullShown !== skullWant || eyeKey !== eyeShownKey) {
      flashShown = flashWant
      cigarShown = cigarKey
      skullShown = skullWant
      eyeShownKey = eyeKey
      const t = Material.Texture.Common({ src: `assets/textures/cigar-held-${cigarStep}.png` })
      const cigar = cigarGone
        // (the payout: his hand throws money, the cigar in it drawn fully see-through)
        ? { path: 'Boss/cigarHeld', material: { material: { $case: 'pbr' as const, pbr: { albedoColor: Color4.create(0, 0, 0, 0), emissiveIntensity: 0, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false } } } }
        : { path: 'Boss/cigarHeld', material: { material: { $case: 'pbr' as const, pbr: { texture: t, emissiveTexture: t, albedoColor: Color4.create(0, 0, 0, 1), emissiveColor: Color3.create(1, 1, 1), emissiveIntensity: 1, roughness: 0.3, castShadows: false } } } }
      const hot = { material: { material: { $case: 'pbr' as const, pbr: { albedoColor: Color4.create(1, 0.93, 0.8, 1), emissiveColor: Color3.create(1, 0.85, 0.6), emissiveIntensity: 6, roughness: 1 } } } }
      // (and the skull's damage state: its own picture swapped on the node 'skull')
      const skull = skullShown > 0 ? [{ path: 'Boss/skull', ...skullMaterial(skullShown) }] : []
      // (the fire models (EYE_FIRE 'model'): the ember and glow whenever it burns, and the flames of its level; none in a white-hot flash)
      fireModels.forEach((e, n) => {
        const on = !flashShown && (n === 0 ? eyeShown >= 0 : n === eyeShown)
        const k = on ? 1 : FIRE_SPECK.x
        if (Transform.get(e).scale.x !== k) Transform.getMutable(e).scale = Vector3.create(k, k, k)
      })
      // (the white-hot flash names his body's parts one by one: on the whole model ('') it also lit the cards of every
      // level of his eye fire, hidden or not, as solid orange squares)
      const body = HOT_PARTS.map((path) => ({ path, ...hot }))
      GltfNodeModifiers.createOrReplace(boss, { modifiers: flashShown ? body : [cigar, ...skull] })
    }
    if (flashLeft > 0) {
      flashLeft -= dt
      flashWant = flashLeft > 0
    }
    // (the hold's blaze: shown only while the fight says so, never in a white-hot flash)
    if (holdBlazeE) {
      // (out of the hold: invisible as well as a speck, since shrunk alone its cards still showed as patches by his face)
      const on = holdBlaze && !flashWant
      const k = on ? 1 : FIRE_SPECK.x
      if (Transform.get(holdBlazeE).scale.x !== k) Transform.getMutable(holdBlazeE).scale = Vector3.create(k, k, k)
      if (VisibilityComponent.get(holdBlazeE).visible !== on) VisibilityComponent.getMutable(holdBlazeE).visible = on
    }
    void f
    void frame
    void cardT
    void fireFrame
    breath -= dt
    if (breath <= 0) {
      breath = 0.12
      if (REAL_LIGHTS) lightSet(fire, { intensity: 50000 + 20000 * Math.sin(t * 9) * Math.sin(t * 3.7) })
    }
  })
}

/** the skull's damage: 0 as modelled, 1..3 after the third, sixth and ninth stomp (assets/textures/skull-d1..3.jpg, baked
 *  pictures in the model's own UVs: the same material as the model's `skull-lit`, the picture swapped. The SDK's
 *  emissive intensity of 2 is what matches the model's own factor 1 in the Explorer: at 1 the swapped skull read darker) */
let skullWant = 0
let skullShown = 0
const skullMaterial = (n: number) => ({
  material: { material: { $case: 'pbr' as const, pbr: {
    albedoColor: Color4.create(0, 0, 0, 1), roughness: 0.38, metallic: 0,
    emissiveTexture: Material.Texture.Common({ src: `assets/textures/skull-d${n}.jpg` }), emissiveColor: Color3.create(1, 1, 1), emissiveIntensity: 2
  } } }
})
export function setSkullDamage(n: number): void {
  skullWant = Math.max(0, Math.min(3, n))
}
/** the three pictures loaded at the start (three quads far under the floor) so a swap never waits for them */
export function preloadSkullDamage(): void {
  for (let i = 1; i <= 3; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(DESK.x, DESK.y - 60, DESK.z), scale: Vector3.create(0.01, 0.01, 0.01) })
    MeshRenderer.setPlane(e)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(0, 0, 0, 1), emissiveTexture: Material.Texture.Common({ src: `assets/textures/skull-d${i}.jpg` }), emissiveColor: Color3.create(1, 1, 1), emissiveIntensity: 1 })
  }
}
let flashLeft = 0
let flashWant = false
let flashShown = false
/** the parts of his model a blow flashes white-hot (all but the cards of his eye fire) */
const HOT_PARTS = ['Boss/bones', 'Boss/cigarHeld', 'Boss/cuffs', 'Boss/eyeballs', 'Boss/pharynx', 'Boss/skull', 'Boss/suit', 'Boss/throat', 'Boss/weave']
let cigarStep = 0
let cigarShown = -1
let cigarGone = false
/** the cigar in his hand not drawn (the win's payout: he flicks money, not stubs); false again for a new night */
export function hideHeldCigar(gone: boolean): void {
  cigarGone = gone
}
/** how hot the coal of the cigar in his hand is: 0 between draws .. 2 on a draw (src/bossFx.ts runCigar) */
export function setCigarHeat(step: number): void {
  cigarStep = Math.max(0, Math.min(2, Math.round(step)))
}
/** his whole body flashes white-hot for `secs` (a blow landing on him) */
export function flashBoss(secs: number): void {
  flashLeft = Math.max(flashLeft, secs)
  flashWant = true
}

let bossE: Entity | null = null
/** his model's entity (src/eyeFx.ts reads the clips his Animator plays, and puts his eyes' fire under his pivot) */
export const bossModel = (): Entity | null => bossE
let deskCigar: Entity | null = null
/** the set's models by name (set-desk, set-lamp, set-props, ...): src/arena.ts dims them when the lamp goes out */
export const setParts: Record<string, Entity> = {}
/** where the fire of his eyes comes from. 'scene': the flipbook flames and glow drawn by src/eyeFx.ts (the published
 *  fire). 'model': four models of fire cards on his own armature (assets/models/boss-fire-0..3.glb, level 0 the ember
 *  and socket glow, 1..3 the flames), children of his entity, each with an Animator that plays his clips in step
 *  (src/bossFight.ts writes every clip change to all five), shown and hidden whole (by scale); boss.glb has no fire of its own */
export const EYE_FIRE = 'scene' as 'scene' | 'model'
/** the four fire models (EYE_FIRE 'model'), level 0..3 */
export const fireModels: Entity[] = []
const FIRE_SPECK = Vector3.create(0.001, 0.001, 0.001)
/** the full model fire in his sockets during the tantrum's hold (with the scene's fire) */
const HOLD_BLAZE = true
let holdBlazeE: Entity | null = null
let holdBlaze = false
/** the fight: show the hold's blaze now (src/bossFight.ts: only while his skull lies still in the hold) */
export function setHoldBlaze(on: boolean): void {
  holdBlaze = on
}
/** TEST: no embers or smoke rising off his eyes (false in play) */
const TEST_NORISERS = false
/** the colour of the fire in his eyes (src/arena.ts: white-blue in the last phase) */
const EYE_FIRE_PAINTED = Color3.create(1, 0.82, 0.62)
let eyeFire = Color3.create(1, 0.82, 0.62)
let eyeShownKey = ''
/** the model's fire drawn with the scene's own material: its atlas, in colour `c` (white: as painted; the last phase:
 *  white-blue) */
const WHITE_FIRE = Color3.create(1, 1, 1)
function eyeFireTinted(c: Color3, ember = false) {
  const t = Material.Texture.Common({ src: 'assets/textures/eyefire-atlas.png', wrapMode: TextureWrapMode.TWM_CLAMP })
  // (the ember and the glow in his sockets at half strength: at full they covered each eyeball with an orange disc)
  return { material: { $case: 'pbr' as const, pbr: { texture: t, emissiveTexture: t, alphaTexture: t, albedoColor: Color4.create(0, 0, 0, ember ? 0.5 : 1), emissiveColor: c, emissiveIntensity: ember ? 0.9 : 1.4, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false } } }
}
let eyeDirty = false
export function setEyeColor(c: Color3): void {
  eyeFire = c
  eyeDirty = true
}
/** the colour of his fire now (src/eyeFx.ts tints the flames round his brow with it) */
export const eyeColor = () => eyeFire
/** a step up of his fire is flaring right now (src/eyeFx.ts: a gout of fire) */
export const eyeFlaring = () => flareLeft > 0
let eyeLevel = 0
let eyeShown = 0
let flareLeft = 0
let fireEmbers: Entity | null = null
let fireSmokeE: Entity | null = null
/** the embers and smoke rising off his fire (src/eyeFx.ts keeps them at his eyes as his head moves) */
export const eyeRisers = (): Entity[] => [fireEmbers, fireSmokeE].filter((e): e is Entity => !!e)
/** how much fire rises off his head at each size (embers a second, smoke a second) */
const FIRE_RATES = [
  [1.5, 0.2],
  [7, 1],
  [14, 2],
  [22, 3]
]
/** The fire in his eyes: -1 out, 0 an iris (calm), 1 small, 2 two thirds, 3 the full blaze. A step up flares. */
export function setEyeFire(level: number): void {
  level = Math.max(-1, Math.min(3, Math.round(level)))
  if (level === eyeLevel) return
  const up = level > eyeLevel
  eyeLevel = level
  if (up && level >= 0) flareLeft = 0.5
  else {
    eyeShown = level
    flareLeft = 0
  }
  if (!up) eyeShown = level
  eyeDirty = true
  const r = FIRE_RATES[Math.max(0, level)]
  if (fireEmbers) {
    emitterOn(fireEmbers, level >= 0 && !TEST_NORISERS)
    const ps = ParticleSystem.getMutableOrNull(fireEmbers)
    if (ps) ps.rate = risersQuiet ? 0 : r[0]
  }
  if (fireSmokeE) {
    emitterOn(fireSmokeE, level >= 0 && !TEST_NORISERS)
    const ps = ParticleSystem.getMutableOrNull(fireSmokeE)
    if (ps) ps.rate = risersQuiet ? 0 : r[1]
  }
}
export const eyeFireLevel = () => eyeLevel
/** in a close shot of him no embers or smoke rise off his eyes (they drift off outside his skull and read as a red blob
 *  beside his head); `quiet` false puts them back at the fire's own rate */
let risersQuiet = false
export function quietRisers(quiet: boolean): void {
  if (quiet === risersQuiet) return
  risersQuiet = quiet
  const r = FIRE_RATES[Math.max(0, eyeLevel)]
  const e = fireEmbers ? ParticleSystem.getMutableOrNull(fireEmbers) : null
  if (e) e.rate = quiet ? 0 : r[0]
  const m = fireSmokeE ? ParticleSystem.getMutableOrNull(fireSmokeE) : null
  if (m) m.rate = quiet ? 0 : r[1]
}
/** his fire flares up for `secs` (the tell of his eyes' beams) */
export function flareEyes(secs: number): void {
  if (eyeLevel < 0) return
  flareLeft = Math.max(flareLeft, secs)
}
let cigarSmoke: Entity | null = null

/** Show or hide the cigar resting in the ashtray, and its smoke (hidden while the Boss holds his: src/bossFx.ts). */
export function setDeskCigar(visible: boolean): void {
  if (deskCigar) VisibilityComponent.createOrReplace(deskCigar, { visible })
  if (cigarSmoke) emitterOn(cigarSmoke, visible)
}

/** an invisible solid box on the desk, in the set's metres (centre x, y, z; size w across, d deep, h tall) */
function solid(x: number, y: number, z: number, w: number, d: number, h: number): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: officePoint(x, y, z), scale: Vector3.create(w, h, d) })
  MeshCollider.setBox(e)
  return e
}
/** the mug's solid where it stands: gone once he swats the mug off its place, back for a new run */
let mugHome: Entity | null = null
let mugHomeSize: Vector3 | null = null
export function mugAtHome(on: boolean): void {
  if (!mugHome) return
  if (!mugHomeSize) mugHomeSize = Transform.get(mugHome).scale
  Transform.getMutable(mugHome).scale = on ? mugHomeSize : Vector3.Zero()
}
