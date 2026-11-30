// The office changes with the fight's phases (src/bossFight.ts calls `arena(phase)`):
//   1  as the set was baked: the desk lamp's pool of light.
//   2  papers on the desk catch fire: three burning patches that stay (less safe floor). (The desk going dark as the
//      lamp dies, the set's baked pictures shown dimmer through GltfNodeModifiers, is switched off: DIM_SET.)
//   3  the edges of the desk burn (a band along the front and both sides: the safe floor shrinks) and the fire in his
//      eyes burns white-blue.
// And the telephone of phase 3 (a surprise): it rings for a while; answer it (stand by it, press E) and it is HR on the
// line: a heart back, and he is not pleased.
import { Billboard, BillboardMode, engine, Entity, GltfNodeModifiers, Material, Transform } from '@dcl/sdk/ecs'
import { Color3, Vector3 } from '@dcl/sdk/math'
import { park, quad, sfx, TEX } from './fightFx'
import { burningEdges, clearBurns, spawnBurn } from './hazards'
import { DESK, setEyeColor, setParts } from './office'

/** the burning papers of phase 2 (x, z from the desk's middle, radius): the stack of files, the letter, a dropped sheet */
export const PAPERS = [
  { x: 17.5, z: -6, r: 2.8 },
  { x: -3.0, z: 1.4, r: 2.6 },
  { x: -17, z: -6.5, r: 2.4 }
]
/** where the telephone stands (office.ts: solid(19, 1.5, ...), 2.4 m tall) */
export const PHONE = Vector3.create(DESK.x + 19, DESK.y + 2.4, DESK.z + 1.5)

const NODES: Record<string, string[]> = { 'set-desk': ['topL', 'topR', 'body', 'blotter'], 'set-lamp': ['lamp'], 'set-props': ['props'] }
let lit = 1
/** how bright the set would stay once the lamp is dead (with DIM_SET) */
const DARK = 0.6
let flicker = 0
let phaseNow = 1

/** The set is no longer dimmed when the lamp dies (false). Swapped in through GltfNodeModifiers, the desk's own dimmed
 *  pictures drew wrong in the Explorer (29 Nov 2026: the desk top and the blotter black or one flat colour, while the
 *  lamp and the props took theirs fine), and the fight's floor must stay readable: wood grain, the green blotter, the
 *  mug and the pens. Phase 2 keeps its burning papers and his fire. */
const DIM_SET = false
/** how bright the lamp-lit set shows (1 = as baked) */
function dim(k: number): void {
  if (!DIM_SET) k = 1
  if (Math.abs(k - lit) < 0.02) return
  lit = k
  for (const part in NODES) {
    const e = setParts[part]
    if (!e) continue
    if (k >= 0.99) {
      GltfNodeModifiers.deleteFrom(e)
      continue
    }
    GltfNodeModifiers.createOrReplace(e, {
      modifiers: NODES[part].map((n) => {
        const t = Material.Texture.Common({ src: `assets/textures/lit-${n}.jpg` })
        return {
          path: n,
          material: { material: { $case: 'pbr' as const, pbr: {
            albedoColor: { r: 0, g: 0, b: 0, a: 1 }, emissiveTexture: t, emissiveColor: Color3.create(k, k * 0.88, k * 0.76),
            emissiveIntensity: 1, roughness: 0.3, metallic: 0
          } } }
        }
      })
    })
  }
}

/** The office as phase `phase` has it (`fresh`: a new run, everything back as it was). */
export function arena(phase: number, fresh = false): void {
  if (fresh) {
    phaseNow = 1
    flicker = 0
    dim(1)
    clearBurns('paper')
    burningEdges(false)
    setEyeColor(Color3.create(1, 0.82, 0.62))
    ringing = 0
    answered = false
    return
  }
  if (phase === phaseNow) return
  phaseNow = phase
  if (phase >= 2) {
    flicker = 1.6
    for (const p of PAPERS) spawnBurn(DESK.x + p.x, DESK.z + p.z, p.r, Infinity, 'paper')
    // (no glow laid over the whole desk any more: a 70 m sheet of orange 4 cm over the wood washed the desk top to one
    // flat tan and left the blotter, which stands higher, as a black shape poking through it. The burning papers light
    // their own patches.)
  }
  if (phase >= 3) {
    burningEdges(true)
    // (his fire hotter in the last phase, still fire: the white-blue tint read as anything but fire)
    setEyeColor(Color3.create(1, 0.72, 0.42))
  }
}

// ── the telephone ──
let ringing = 0
let answered = false
let ringEvery = 0
let bell: Entity | null = null
/** start it ringing (phase 3, once a run) */
export function ringPhone(secs: number): void {
  if (answered) return
  if (ringing <= 0) console.log('[fight] the phone rings')
  ringing = secs
}
export function phoneRinging(): boolean {
  return ringing > 0 && !answered
}
/** this client's player answers it: true the first time */
export function answerPhone(): boolean {
  if (!phoneRinging()) return false
  answered = true
  ringing = 0
  if (bell) park(bell)
  sfx('ding', PHONE, 1, 0.8)
  return true
}

export function setupArena(): void {
  engine.addSystem((dt) => {
    // the lamp dying: a few stutters, then dark
    if (flicker > 0) {
      flicker -= dt
      const on = flicker > 0 && Math.sin(flicker * 37) * Math.sin(flicker * 11) > 0.1
      dim(flicker <= 0 ? DARK : on ? 1 : 0.3)
    }
    if (ringing > 0 && !answered) {
      ringing -= dt
      ringEvery -= dt
      if (!bell) {
        // (a small warm lamp on the receiver: at 4x and full strength it drew as a big white ball over the phone)
        bell = quad(TEX('glow'), Color3.create(1, 0.62, 0.22), 1.1, 0.55)
        Billboard.create(bell, { billboardMode: BillboardMode.BM_ALL })
      }
      const tr = Transform.getMutable(bell)
      const s = 0.9 + 0.4 * Math.abs(Math.sin(ringing * 9))
      tr.position = Vector3.create(PHONE.x, PHONE.y + 1.2, PHONE.z)
      tr.scale = Vector3.create(s, s, 1)
      if (ringEvery <= 0) {
        ringEvery = 0.45
        sfx('ding', PHONE, 0.8, 1.5 + Math.random() * 0.1)
      }
      if (ringing <= 0) park(bell)
    }
  })
}
