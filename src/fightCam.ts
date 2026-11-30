// The fight's camera: the scene films the fight for everybody, the way Tropical Freeze films a boss fight.
//
//   ARENA   while the players have control: one steady vantage in front of the desk, a little below his chest and
//           looking a little up, wide, centred on the desk, so he towers over the whole play area. Each frame it works out
//           what must be seen (`focus`): every living player (feet and head) and the thing they must deal with now (his
//           skull; in the tantrum window the whole way up, hand, forearm, sleeve and temple; the lanes' entry side of a
//           roll; a shockwave's ring; his eye beams' sockets and burning point; his mouth and the covers for his
//           breath). It eases sideways and back (1.0 to 1.4 times its default distance, never nearer) until all of it
//           sits inside the middle 80% of the screen; if it cannot, the players win over his upper body. It never cuts,
//           never pushes in, never swings: it glides at a comfortable speed.
//   SHOTS   only while the controls are taken (src/bossFight.ts calls `cinematic` with hold): his reply at the start,
//           his rage roar, his death and the elevator; and two jolts that last a fraction of a second: a kick when a
//           player is hurt, a punch toward his temple on the stomp's hit-stop.
//   TITLE   before the fight: low in front of his desk, looking up at him typing.
//
// Three camera entities: the arena one and two used in turn for shots (the client ignores a switch to the camera
// already showing, and reads a camera's lens only when it becomes the one showing).
import { engine, Entity, InputModifier, MainCamera, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { DESK } from './office'

type Shot = { from: Vector3; to: Vector3; lookFrom: Vector3; lookTo: Vector3; len: number; t: number }
const cams: Entity[] = []
let which = 0
let shot: Shot | null = null
let live: Entity | null = null
let holding = false
let pinned = false
let wide: Entity | null = null
let stage = false
let focus: () => { at: Vector3[]; must: Vector3[]; skull: Vector3; mode: Framing } = () => ({ at: [], must: [], skull: DESK, mode: 'follow' })
let camAt = Vector3.create(DESK.x, DESK.y + 4, DESK.z - 20)
let camLook = Vector3.create(DESK.x, DESK.y + 8, DESK.z + 5)
let shotLeft = 0
let logEvery = 2
let kickLeft = 0
let kickSize = 0
let punchLeft = 0
let punchAt = Vector3.Zero()
/** a jolt of the follow camera (`k` metres, a quarter of a second): a hit taken */
export function cameraKick(k: number): void {
  kickLeft = 0.25
  kickSize = Math.max(kickSize * (kickLeft > 0 ? 1 : 0), k)
}
/** a hard short push of the follow camera toward `at` and back (0.3 s): the stomp's contact */
export function cameraPunch(at: Vector3): void {
  punchLeft = 0.3
  punchAt = at
}

/** 'follow' (the arena camera of the fight), 'title' (before it), and two test views: 'top' (straight down) and
 *  'neck' (his neck) */
export type Framing = 'follow' | 'title' | 'top' | 'neck' | 'face' | 'side'
/** the arena camera's lens: vertical field of view (degrees), framed for a screen no wider than 16:9 */
export const WIDE_FOV = 60
const ASPECT = 16 / 9
/** the vantage: in front of the desk's front line, a little below his chest, looking a little up past the desk's
 *  middle; it slides sideways at most PAN_X with what must be seen, and backs off along its own line of sight up to
 *  ZOOM_MAX times its distance */
const VANTAGE = { y: 5.6, z: -16.5 } // above the desk, and from the desk's middle (DESK.z) toward the players
const LOOK = { y: 6.2, z: 2 }
const PAN_X = 7
const ZOOM_MAX = 1.4
/** everything that must be seen sits inside the middle 80% of the screen */
const FRAME = { x0: 0.1, x1: 0.9, y0: 0.1, y1: 0.9 }
/** where a point falls on a screen filmed from `at` looking at `look`: x from the left, y from the top (0..1), z depth */
export function screenOf(at: Vector3, look: Vector3, p: Vector3, fov = WIDE_FOV, aspect = ASPECT): { x: number; y: number; z: number } {
  const f = Vector3.normalize(Vector3.subtract(look, at))
  let r = Vector3.create(f.z, 0, -f.x)
  r = Vector3.length(r) < 1e-4 ? Vector3.create(1, 0, 0) : Vector3.normalize(r)
  const u = Vector3.create(f.y * r.z - f.z * r.y, f.z * r.x - f.x * r.z, f.x * r.y - f.y * r.x)
  const d = Vector3.subtract(p, at)
  const z = Vector3.dot(d, f)
  const t = Math.tan((fov * Math.PI) / 360)
  return { x: 0.5 + (0.5 * Vector3.dot(d, r)) / (Math.max(0.01, z) * t * aspect), y: 0.5 - (0.5 * Vector3.dot(d, u)) / (Math.max(0.01, z) * t), z }
}
/** the ray from the follow camera through a point of the screen (x, y from the top-left, 0..1) */
export function rayOf(sx: number, sy: number, aspect: number): { from: Vector3; dir: Vector3 } {
  const f = Vector3.normalize(Vector3.subtract(camLook, camAt))
  let r = Vector3.create(f.z, 0, -f.x)
  r = Vector3.length(r) < 1e-4 ? Vector3.create(1, 0, 0) : Vector3.normalize(r)
  const u = Vector3.create(f.y * r.z - f.z * r.y, f.z * r.x - f.x * r.z, f.x * r.y - f.y * r.x)
  const t = Math.tan((WIDE_FOV * Math.PI) / 360)
  const dir = Vector3.normalize(Vector3.add(f, Vector3.add(Vector3.scale(r, (sx - 0.5) * 2 * t * aspect), Vector3.scale(u, -(sy - 0.5) * 2 * t))))
  return { from: camAt, dir }
}
/** where the follow camera is now and looks at (for the throw's aim) */
export const followPose = () => ({ at: camAt, look: camLook, live: live !== null })

const inside = (s: { x: number; y: number; z: number }, b: { x0: number; x1: number; y0: number; y1: number }) => s.z > 0.5 && s.x >= b.x0 && s.x <= b.x1 && s.y >= b.y0 && s.y <= b.y1
/** the vantage for the players `ps` (feet; their heads 1.9 m up) and what they must see `must`: sideways to the middle
 *  of it all (a little), then back along the line of sight until it all fits; the players win over the rest */
function arenaWant(ps: Vector3[], must: Vector3[]): { at: Vector3; look: Vector3 } {
  const pts = [...ps, ...ps.map((p) => Vector3.create(p.x, p.y + 1.9, p.z))]
  const all = [...pts, ...must]
  let lo = Infinity
  let hi = -Infinity
  for (const q of all) {
    lo = Math.min(lo, q.x)
    hi = Math.max(hi, q.x)
  }
  const x = Math.max(DESK.x - PAN_X, Math.min(DESK.x + PAN_X, (lo + hi) / 2))
  const base = Vector3.create(x, DESK.y + VANTAGE.y, DESK.z + VANTAGE.z)
  const look = Vector3.create(x + (DESK.x - x) * 0.4, DESK.y + LOOK.y, DESK.z + LOOK.z)
  const back = Vector3.normalize(Vector3.subtract(base, look))
  const d0 = Vector3.distance(base, look)
  const at = (k: number) => Vector3.add(base, Vector3.scale(back, (k - 1) * d0))
  for (const set of [all, pts]) {
    for (let k = 1; k <= ZOOM_MAX + 1e-6; k += 0.05) {
      const a = at(k)
      if (set.every((q) => inside(screenOf(a, look, q), FRAME))) return { at: a, look }
    }
  }
  return { at: at(ZOOM_MAX), look }
}
function wantPose(ps: Vector3[], must: Vector3[], k: Vector3, mode: Framing): { at: Vector3; look: Vector3 } {
  if (mode === 'title') return { at: Vector3.create(DESK.x + 3, DESK.y + 2.4, DESK.z - 19), look: Vector3.create(DESK.x + 0.5, DESK.y + 9.5, DESK.z + 10) }
  if (mode === 'neck') return { at: Vector3.create(k.x - 6, DESK.y + 4.2, k.z - 6), look: Vector3.create(k.x - 0.8, DESK.y + 3.6, k.z + 2.5) }
  // (tests: close on his face, from in front and from his left)
  if (mode === 'face') return { at: Vector3.create(k.x, k.y + 0.4, k.z - 8), look: k }
  if (mode === 'side') return { at: Vector3.create(k.x - 8, k.y + 0.4, k.z - 2.5), look: k }
  if (mode === 'top') return { at: Vector3.create(DESK.x, DESK.y + 48, DESK.z - 1), look: Vector3.create(DESK.x, DESK.y, DESK.z) }
  return arenaWant(ps, must)
}

function cam(fov: number, blend: number): Entity {
  if (!cams.length) {
    for (let i = 0; i < 2; i++) {
      const e = engine.addEntity()
      Transform.create(e, { position: Vector3.Zero() })
      cams.push(e)
    }
  }
  which = (which + 1) % cams.length
  const e = cams[which]
  VirtualCamera.createOrReplace(e, {
    fov,
    defaultTransition: { transitionMode: blend > 0 ? VirtualCamera.Transition.Time(blend) : VirtualCamera.Transition.Time(0.01) }
  })
  return e
}

function showWide(blend: number): void {
  if (!wide) {
    wide = engine.addEntity()
    Transform.create(wide, { position: camAt, rotation: Quaternion.fromLookAt(camAt, camLook) })
  }
  VirtualCamera.createOrReplace(wide, { fov: WIDE_FOV, defaultTransition: { transitionMode: VirtualCamera.Transition.Time(Math.max(0.01, blend)) } })
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: wide })
}

/** The scene films the fight (on) or gives the player their own camera back (off). `who`: the positions to follow. */
export function stageCamera(on: boolean, who?: () => { at: Vector3[]; must: Vector3[]; skull: Vector3; mode: Framing }): void {
  if (who) focus = who
  if (on === stage) return
  stage = on
  if (on) {
    if (!live) showWide(1.0)
  } else if (!live) {
    const m = MainCamera.getMutableOrNull(engine.CameraEntity)
    if (m) m.virtualCameraEntity = undefined
  }
}

/** A shot from `from` looking at `look`, gliding to `to` looking at `lookTo` over `len`; it holds the players (their
 *  controls taken) unless `hold` is false, which only the end of the fight uses (nobody is fighting then). */
export function cinematic(from: Vector3, look: Vector3, len: number, opts: { to?: Vector3; lookTo?: Vector3; fov?: number; blend?: number; hold?: boolean; keep?: boolean } = {}): void {
  const e = cam(opts.fov ?? 55, opts.blend ?? 0.8)
  shot = { from, to: opts.to ?? from, lookFrom: look, lookTo: opts.lookTo ?? look, len: Math.max(0.01, len), t: 0 }
  shotLeft = opts.keep ? Infinity : len + 3 // the latest it may last (a shot nobody ends hands back by itself; `keep`: until ended)
  const tr = Transform.getMutable(e)
  tr.position = from
  tr.rotation = Quaternion.fromLookAt(from, look)
  live = e
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: e })
  holding = opts.hold ?? true
  if (holding) InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
}

/** The shot is over: back to the follow camera in the fight, to the player's own camera outside it. */
export function endCinematic(): void {
  if (live) {
    if (stage) showWide(0.7)
    else {
      const m = MainCamera.getMutableOrNull(engine.CameraEntity)
      if (m) m.virtualCameraEntity = undefined
    }
  }
  live = null
  shot = null
  if (holding && !pinned) InputModifier.deleteFrom(engine.PlayerEntity)
  holding = false
}

/** Hold the player still (down on the desk, out of the fight) or let them go. */
export function pinPlayer(on: boolean): void {
  if (on === pinned) return
  pinned = on
  if (on) InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  else if (!holding) InputModifier.deleteFrom(engine.PlayerEntity)
}

/** where the camera is now: a directed shot's, the fight's follow camera, or the player's own */
export function camNow(): Vector3 {
  const e = live ?? wide
  if (e && MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === e) return Transform.get(e).position
  return Transform.getOrNull(engine.CameraEntity)?.position ?? camAt
}
export function inCinematic(): boolean {
  return live !== null
}

export function setupFightCam(): void {
  // a scene reload can leave the player held: let them go
  InputModifier.deleteFrom(engine.PlayerEntity)
  engine.addSystem((dt) => {
    const fr = focus()
    const ps = fr.at.filter((p) => Math.abs(p.x - DESK.x) < 30 && Math.abs(p.z - DESK.z) < 14 && p.y > DESK.y - 2)
    if (ps.length || fr.mode !== 'follow') {
      const want = wantPose(ps.length ? ps : [DESK], fr.must, fr.skull, fr.mode)
      // (glides at a comfortable speed: never a cut, never a swing)
      const rate = fr.mode === 'follow' ? 1.8 : fr.mode === 'face' || fr.mode === 'side' ? 14 : 2.6
      camAt = Vector3.lerp(camAt, want.at, Math.min(1, dt * rate))
      camLook = Vector3.lerp(camLook, want.look, Math.min(1, dt * rate))
    }
    if (wide) {
      let at = camAt
      if (kickLeft > 0) {
        kickLeft -= dt
        const k = kickSize * (kickLeft / 0.25)
        at = Vector3.add(at, Vector3.create((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, (Math.random() - 0.5) * k * 0.5))
      }
      if (punchLeft > 0) {
        punchLeft -= dt
        const u = 1 - punchLeft / 0.3
        at = Vector3.lerp(at, punchAt, 0.22 * Math.sin(Math.min(1, u) * Math.PI))
      }
      const tr = Transform.getMutable(wide)
      tr.position = at
      tr.rotation = Quaternion.fromLookAt(at, camLook)
    }
    // (for the tests: where the players and his skull are on the screen the follow camera films, every 2 s)
    logEvery -= dt
    if (logEvery <= 0 && stage && fr.mode === 'follow' && ps.length) {
      logEvery = 2
      const sc = (q: Vector3) => {
        const s = screenOf(camAt, camLook, q)
        return `${s.x.toFixed(2)},${s.y.toFixed(2)}`
      }
      console.log(`[fight] cam ${live ? 'shot' : 'follow'} players ${ps.map((p) => `${sc(p)}/${sc(Vector3.create(p.x, p.y + 1.9, p.z))}`).join(' ')} skull ${sc(fr.skull)} must ${fr.must.map(sc).join(' ')}`)
    }
    if (!shot || !live) return
    shotLeft -= dt
    if (shotLeft <= 0) return endCinematic()
    shot.t = Math.min(shot.len, shot.t + dt)
    const k = shot.t / shot.len
    const e = k * k * (3 - 2 * k)
    const p = Vector3.lerp(shot.from, shot.to, e)
    const l = Vector3.lerp(shot.lookFrom, shot.lookTo, e)
    const tr = Transform.getMutable(live)
    tr.position = p
    tr.rotation = Quaternion.fromLookAt(p, l)
  })
}
