// The fight's camera: the scene films the fight for everybody, like a fixed-camera platformer.
//
//   STAGE   from the fight's start to the elevator: one camera low behind the players, a little above their heads,
//           looking UP at him so he towers over the frame (his skull and eyes in its upper part). It follows the group
//           (biased to the player he is after), pulls back and up only while a blow's mark or a shockwave must be read
//           ('read'), and comes down in front of his head while it lies on the desk in a tantrum ('slump'). It moves
//           smoothly (never a cut). Every client runs the same rule on the same positions, so a group sees the same
//           film. The avatars move under it with their own keys (movement follows the camera: forward is toward him).
//   SHOTS   directed moments (src/bossFight.ts calls `cinematic`): his entrance, a blow landing on him, a tantrum, his
//           face when he leans in, the win. A shot glides between two poses and then hands back to WIDE (or, outside
//           the fight, to the player's own camera). Shots that come while the fight goes on do not hold the player.
//
// Three camera entities: the wide one and two used in turn for shots (the client ignores a switch to the camera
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
let focus: () => { at: Vector3[]; target: Vector3 | null; skull: Vector3; mode: Framing } = () => ({ at: [], target: null, skull: DESK, mode: 'near' })
let camAt = Vector3.create(DESK.x, DESK.y + 4, DESK.z - 20)
let camLook = Vector3.create(DESK.x, DESK.y + 8, DESK.z + 5)
let shotLeft = 0

/** how the stage camera frames the fight now: 'near' (default: low behind the players, looking up at him), 'read'
 *  (pulled back and up while a blow's mark or a shockwave must be read), 'slump' (in front of his head, low, while it
 *  is down on the desk: his face, his hands, the way up) */
export type Framing = 'near' | 'read' | 'slump' | 'top' | 'title' | 'beams' | 'penSide' | 'neck'
const WIDE_FOV = 52
/** where the camera wants to be for the players' middle `f` (biased to the one he is after), his skull `k` */
function wantPose(f: Vector3, k: Vector3, mode: Framing): { at: Vector3; look: Vector3 } {
  // before the fight: low in front of his desk, looking up at him typing (the title beside him)
  if (mode === 'title') return { at: Vector3.create(DESK.x + 3, DESK.y + 2.4, DESK.z - 19), look: Vector3.create(DESK.x + 0.5, DESK.y + 9.5, DESK.z + 10) }
  // his eye beams: from the players' side and above, so his sockets (k) and the burning point (f) are both in frame
  // and the two beams part instead of lying on top of each other
  if (mode === 'beams') {
    const side = f.x > DESK.x ? -1 : 1
    return {
      at: Vector3.create(f.x + side * 13, DESK.y + 7, f.z - 15),
      look: Vector3.create((f.x + k.x) / 2, DESK.y + (k.y - DESK.y) * 0.45, (f.z + k.z) / 2)
    }
  }
  // his pen swat: from the players' right, low, so his skull (which comes down beside it) does not hide it
  if (mode === 'penSide') return { at: Vector3.create(f.x + 11, DESK.y + 3.5, f.z - 8), look: Vector3.create(f.x, DESK.y + 1.2, f.z) }
  if (mode === 'neck') return { at: Vector3.create(k.x - 6, DESK.y + 4.2, k.z - 6), look: Vector3.create(k.x - 0.8, DESK.y + 3.6, k.z + 2.5) }
  if (mode === 'top') return { at: Vector3.create(DESK.x, DESK.y + 48, DESK.z - 1), look: Vector3.create(DESK.x, DESK.y, DESK.z) }
  if (mode === 'slump') {
    // low in front of his bowed head: his crown, both hands and forearms (the way up) in the frame, the collar hidden
    return { at: Vector3.create(k.x + (f.x - k.x) * 0.25, DESK.y + 2.6, k.z - 15), look: Vector3.create(k.x + (f.x - k.x) * 0.1, DESK.y + 2.8, k.z) }
  }
  const read = mode === 'read'
  // nearer him the camera stands further back, so his skull and the players' feet both stay in the frame
  const close = Math.max(0, f.z - DESK.z)
  const back = (read ? 17 : 11) + close * 0.8
  const at = Vector3.create(DESK.x + (f.x - DESK.x) * 0.85 + (k.x - DESK.x) * 0.1, DESK.y + (read ? 8.5 : 4), f.z - back)
  const look = Vector3.create((f.x + k.x) / 2, (DESK.y + 0.8 + k.y) / 2, (f.z + k.z) / 2)
  return { at, look }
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
export function stageCamera(on: boolean, who?: () => { at: Vector3[]; target: Vector3 | null; skull: Vector3; mode: Framing }): void {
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

/** Cut (blend 0) or blend to a shot from `from` looking at `look`, gliding to `to` looking at `lookTo` over `len`. */
export function cinematic(from: Vector3, look: Vector3, len: number, opts: { to?: Vector3; lookTo?: Vector3; fov?: number; blend?: number; hold?: boolean } = {}): void {
  const e = cam(opts.fov ?? 55, opts.blend ?? 0.8)
  shot = { from, to: opts.to ?? from, lookFrom: look, lookTo: opts.lookTo ?? look, len: Math.max(0.01, len), t: 0 }
  shotLeft = len + 3 // the latest it may last (a shot nobody ends hands back by itself)
  const tr = Transform.getMutable(e)
  tr.position = from
  tr.rotation = Quaternion.fromLookAt(from, look)
  live = e
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: e })
  holding = opts.hold ?? true
  if (holding) InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
}

/** The shot is over: back to the wide shot in the fight, to the player's own camera outside it. */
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

export function inCinematic(): boolean {
  return live !== null
}

export function setupFightCam(): void {
  // a scene reload can leave the player held: let them go
  InputModifier.deleteFrom(engine.PlayerEntity)
  engine.addSystem((dt) => {
    // the stage camera follows the group (biased to the player he is after), low, looking up at him
    const fr = focus()
    const ps = fr.at.filter((p) => Math.abs(p.x - DESK.x) < 30 && Math.abs(p.z - DESK.z) < 14 && p.y > DESK.y - 2)
    if (!ps.length && fr.mode === 'title') ps.push(DESK)
    if (ps.length) {
      let sx = 0
      let sz = 0
      let w = 0
      for (const p of ps) {
        sx += p.x
        sz += p.z
        w += 1
      }
      if (fr.target) {
        sx += fr.target.x
        sz += fr.target.z
        w += 1
      }
      const f = fr.mode === 'penSide' && fr.target ? fr.target : Vector3.create(sx / w, DESK.y, sz / w)
      const want = wantPose(f, fr.skull, fr.mode)
      const rate = fr.mode === 'slump' ? 2 : 2.6
      camAt = Vector3.lerp(camAt, want.at, Math.min(1, dt * rate))
      camLook = Vector3.lerp(camLook, want.look, Math.min(1, dt * rate * 1.3))
    }
    if (wide) {
      const tr = Transform.getMutable(wide)
      tr.position = camAt
      tr.rotation = Quaternion.fromLookAt(camAt, camLook)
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
