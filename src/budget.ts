// Particle emitters and lights, within what the device allows.
//
// The fight has many particle emitters (the cigar's smoke, the eyes' fire, the breath of fire, a burst for every blow)
// and several lights (the desk lamp, the fire in his eyes). A computer runs them all. The mobile
// app counts every emitter and every light that EXISTS in the scene, lit or not, and allows 8 of each (it refuses a
// scene past 10 emitters or 16 lights). So nothing creates a ParticleSystem or a LightSource directly: it asks here.
// On a computer the component is made at once, as before. On a phone only the eight that matter most right now have
// one: the nearest that are switched on, and for emitters up to three one-shot bursts (the hit under your nose) before
// the standing ones. The rest wait as plain data and get their component when you come near.
import { engine, Entity, LightSource, ParticleSystem, PBLightSource, PBParticleSystem, Transform } from '@dcl/sdk/ecs'
import { lean } from './device'

type Emitter = { e: Entity; def: PBParticleSystem; has: boolean; d: number; burst: boolean; born: number }
type Light = { e: Entity; def: PBLightSource; has: boolean; d: number }
const emitters = new Map<Entity, Emitter>()
const lights = new Map<Entity, Light>()

/** the mobile app's soft limits */
const LEAN_EMITTERS = 8
const LEAN_BURSTS = 3
const LEAN_LIGHTS = 8

let dirty = true
let born = 0

export const BudgetStats = { emitters: 0, emittersOn: 0, lights: 0, lightsOn: 0 }

/** An emitter on `e` (instead of ParticleSystem.create). `burst`: a one-shot puff that is removed a moment later. */
export function emitter(e: Entity, def: PBParticleSystem, burst = false): void {
  const was = emitters.get(e)
  const it: Emitter = { e, def: { ...def }, has: was?.has ?? false, d: 0, burst, born: born++ }
  emitters.set(e, it)
  if (it.has || !lean()) {
    ParticleSystem.createOrReplace(e, it.def)
    it.has = true
  } else dirty = true
}

/** Switch an emitter on or off (instead of ParticleSystem.getMutable(e).active = on). */
export function emitterOn(e: Entity, on: boolean): void {
  const it = emitters.get(e)
  if (!it || (it.def.active ?? true) === on) return
  it.def.active = on
  if (it.has) ParticleSystem.getMutable(e).active = on
  dirty = true
}

/** Is it switched on (whether or not this device is showing it)? */
export function emitterIsOn(e: Entity): boolean {
  return emitters.get(e)?.def.active ?? true
}

/** Its entity is about to be removed. */
export function dropEmitter(e: Entity): void {
  emitters.delete(e)
}

/** A light on `e` (instead of LightSource.create / createOrReplace). */
export function light(e: Entity, def: PBLightSource): void {
  const was = lights.get(e)
  const it: Light = { e, def: { ...def }, has: was?.has ?? false, d: 0 }
  lights.set(e, it)
  if (it.has || !lean()) {
    LightSource.createOrReplace(e, it.def)
    it.has = true
  } else dirty = true
}

/** Change a light (instead of LightSource.getMutable(e).x = y). */
export function lightSet(e: Entity, patch: Partial<PBLightSource>): void {
  const it = lights.get(e)
  if (!it) return
  const wasLit = lit(it.def)
  let changed = false
  for (const k in patch) {
    const key = k as keyof PBLightSource
    if (it.def[key] !== patch[key]) {
      ;(it.def as Record<string, unknown>)[key] = patch[key]
      changed = true
    }
  }
  if (!changed) return
  if (it.has) Object.assign(LightSource.getMutable(e), patch)
  if (lit(it.def) !== wasLit) dirty = true
}

/** What the light is set to (whether or not this device is showing it). */
export function lightDef(e: Entity): PBLightSource {
  return lights.get(e)!.def
}

const lit = (d: PBLightSource): boolean => (d.active ?? true) && (d.intensity ?? 1) > 0

/** Where it is, near enough: the positions up its chain of parents added up (turns and scales left out). */
function place(e: Entity): { x: number; z: number; ok: boolean } {
  let x = 0
  let z = 0
  let cur: Entity | undefined = e
  for (let i = 0; i < 6 && cur; i++) {
    const t = Transform.getOrNull(cur)
    if (!t) return { x, z, ok: i > 0 }
    x += t.position.x
    z += t.position.z
    cur = t.parent as Entity | undefined
  }
  return { x, z, ok: true }
}

export function setupBudget(): void {
  let wait = 0
  let wasLean = true
  engine.addSystem((dt) => {
    wait -= dt
    const isLean = lean()
    if (isLean !== wasLean) dirty = true
    if (wait > 0 && !dirty) return
    wait = 0.3
    dirty = false
    wasLean = isLean
    const p = Transform.getOrNull(engine.PlayerEntity)?.position
    const c = Transform.getOrNull(engine.CameraEntity)?.position
    const far = (x: number, z: number) => Math.min(p ? Math.hypot(x - p.x, z - p.z) : 1e9, c ? Math.hypot(x - c.x, z - c.z) : 1e9)

    // ── emitters ──
    let on = 0
    if (!isLean) {
      for (const it of emitters.values()) {
        if (!it.has) {
          ParticleSystem.createOrReplace(it.e, it.def)
          it.has = true
        }
        on++
      }
    } else {
      const want: Emitter[] = []
      for (const it of emitters.values()) {
        const w = place(it.e)
        if (!w.ok) {
          // its entity is gone
          emitters.delete(it.e)
          continue
        }
        if (!(it.def.active ?? true)) {
          it.d = 1e9
          continue
        }
        it.d = far(w.x, w.z) * (it.has ? 0.85 : 1)
        want.push(it)
      }
      // the newest few bursts first (what just happened in front of you), then the standing ones, nearest first
      const bursts = want.filter((it) => it.burst).sort((a, b) => b.born - a.born).slice(0, LEAN_BURSTS)
      const loops = want.filter((it) => !it.burst && it.d < 70).sort((a, b) => a.d - b.d).slice(0, LEAN_EMITTERS - bursts.length)
      const keep = new Set<Emitter>([...bursts, ...loops])
      for (const it of emitters.values()) {
        const k = keep.has(it)
        if (k && !it.has) ParticleSystem.createOrReplace(it.e, it.def)
        else if (!k && it.has) ParticleSystem.deleteFrom(it.e)
        it.has = k
        if (k) on++
      }
    }
    BudgetStats.emitters = emitters.size
    BudgetStats.emittersOn = on

    // ── lights ──
    on = 0
    if (!isLean) {
      for (const it of lights.values()) {
        if (!it.has) {
          LightSource.createOrReplace(it.e, it.def)
          it.has = true
        }
        on++
      }
    } else {
      const want: Light[] = []
      for (const it of lights.values()) {
        const w = place(it.e)
        if (!w.ok) {
          lights.delete(it.e)
          continue
        }
        if (!lit(it.def)) continue
        it.d = far(w.x, w.z) * (it.has ? 0.85 : 1)
        if (it.d < 80) want.push(it)
      }
      const keep = new Set<Light>(want.sort((a, b) => a.d - b.d).slice(0, LEAN_LIGHTS))
      for (const it of lights.values()) {
        const k = keep.has(it)
        // (a phone's light casts no shadow: its own budget for those is two)
        if (k && !it.has) LightSource.createOrReplace(it.e, { ...it.def, shadow: false })
        else if (!k && it.has) LightSource.deleteFrom(it.e)
        it.has = k
        if (k) on++
      }
    }
    BudgetStats.lights = lights.size
    BudgetStats.lightsOn = on
  })
}
