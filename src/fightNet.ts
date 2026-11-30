// One fight for everyone in the scene, with no server: the SDK's own synchronisation (syncEntity).
//
//   SHARED  one synced entity (sync id 1) holds the fight as all players see it: which run, what the Boss is doing
//           (mode, phase, move, its place in the chain, and `seq`, which counts every new thing he starts), his hits,
//           the clock, the seed his random choices come from, and who his aimed blows go for (`target`).
//   REPORT  every player's client keeps one synced entity of its own (removed when it leaves) with what only it can
//           know: its hearts, whether it is down, the blows it landed on the Boss (counted, with the `seq` of the
//           opening they used), the times it clicked him to quit, the teammates it picked up.
//   DRIVER  the present player with the lowest address writes SHARED (src/bossFight.ts, `direct`); everybody else only
//           reads it. When the driver leaves, the next lowest takes over from the state as it stands.
//
// Every client plays the Boss from SHARED on its own (his clip, the warnings, the hazards: all derived from `seq` and
// `seed`, so every client makes the same choices) and judges damage to its OWN player only. A blow on the Boss is
// reported by the client that landed it and applied once, by the driver. A single client runs exactly this path: it
// is its own driver and reads its own report.
import { engine, Entity, PlayerIdentityData, Schemas, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { isStateSyncronized, syncEntity } from '@dcl/sdk/network'
import { getPlayer } from '@dcl/sdk/players'

export const FightShared = engine.defineComponent('boss::FightShared', {
  run: Schemas.Int,
  seq: Schemas.Int,
  /** 'wait' | 'intro' | 'fight' | 'dying' | 'won' | 'over' */
  mode: Schemas.String,
  phase: Schemas.Int,
  /** the move he is making now (see bossFight.ts: Move) and its place in the phase's chain */
  move: Schemas.String,
  idx: Schemas.Int,
  /** how many times the chain of this phase has gone round */
  loop: Schemas.Int,
  hits: Schemas.Int,
  /** the `seq` of the last opening a blow was taken from (one blow per opening) */
  usedSeq: Schemas.Int,
  lastHitBy: Schemas.String,
  lastHitKind: Schemas.String,
  clock: Schemas.Float,
  elapsed: Schemas.Float,
  seed: Schemas.Int,
  target: Schemas.String,
  driver: Schemas.String,
  /** players in the fight (not down) when this move started: his blows scale with it */
  crew: Schemas.Int,
  /** he hurt somebody since the chain last started (he laughs) */
  gloat: Schemas.Boolean,
  /** why the last run was lost: 'midnight' | 'hearts' */
  why: Schemas.String,
  /** his RAGE gauge 0..1 (full: a tantrum, and his skull comes down) */
  rage: Schemas.Float,
  /** the quiet mercy for this run (0-3): the gentlest owed among the players here who have lost since their last win */
  easy: Schemas.Int
})

export const FightReport = engine.defineComponent('boss::FightReport', {
  address: Schemas.String,
  name: Schemas.String,
  hearts: Schemas.Int,
  down: Schemas.Boolean,
  run: Schemas.Int,
  hitN: Schemas.Int,
  hitSeq: Schemas.Int,
  hitKind: Schemas.String,
  quitN: Schemas.Int,
  reviveN: Schemas.Int,
  reviveOf: Schemas.String,
  /** standing on the pin mark (holds him down in the EXPOSED window) */
  pin: Schemas.Boolean,
  onDesk: Schemas.Boolean,
  hurtN: Schemas.Int,
  /** runs this player has lost since their last win (0-3): the mercy they are owed */
  easy: Schemas.Int
})

export type Shared = ReturnType<typeof FightShared.get>
export type Report = ReturnType<typeof FightReport.get>

enum SyncId {
  FIGHT = 1
}

let shared: Entity
let mine: Entity | null = null
let since = 0

export function setupFightNet(): void {
  shared = engine.addEntity()
  FightShared.create(shared, {
    run: 0, seq: 0, mode: 'wait', phase: 1, move: '', idx: 0, loop: 0, hits: 0, usedSeq: -1, lastHitBy: '', lastHitKind: '',
    clock: 250, elapsed: 0, seed: 1, target: '', driver: '', crew: 1, gloat: false, why: '', rage: 0, easy: 0
  })
  syncEntity(shared, [FightShared.componentId], SyncId.FIGHT)
  engine.addSystem((dt) => {
    since += dt
    if (!mine) {
      const me = myAddress()
      if (!me) return
      mine = engine.addEntity()
      FightReport.create(mine, {
        address: me, name: getPlayer()?.name ?? '', hearts: 3, down: false, run: -1, hitN: 0, hitSeq: -1, hitKind: '', quitN: 0,
        reviveN: 0, reviveOf: '', pin: false, onDesk: false, hurtN: 0, easy: 0
      })
      syncEntity(mine, [FightReport.componentId])
    }
  })
}

export function myAddress(): string {
  return (getPlayer()?.userId ?? '').toLowerCase()
}

/** the shared fight (read) */
export function fight(): Shared {
  return FightShared.get(shared)
}
/** the shared fight (write: the driver only) */
export function fightW() {
  return FightShared.getMutable(shared)
}
/** this client's own report (null until the player is known) */
export function myReport() {
  return mine ? FightReport.getMutable(mine) : null
}
export function myReportR(): Report | null {
  return mine ? FightReport.get(mine) : null
}

export type Member = { address: string; name: string; entity: Entity; report: Report | null; at: Vector3 }
/** everybody in the scene, sorted by address (the same order on every client), with their reports and positions */
export function roster(): Member[] {
  const reports = new Map<string, Report>()
  for (const [, r] of engine.getEntitiesWith(FightReport)) if (r.address) reports.set(r.address.toLowerCase(), r)
  const out: Member[] = []
  for (const [e, id] of engine.getEntitiesWith(PlayerIdentityData, Transform)) {
    const a = id.address.toLowerCase()
    out.push({ address: a, name: reports.get(a)?.name ?? '', entity: e, report: reports.get(a) ?? null, at: Transform.get(e).position })
  }
  out.sort((x, y) => (x.address < y.address ? -1 : x.address > y.address ? 1 : 0))
  return out
}

/** where a player is (the engine's own avatar transform), by address */
export function positionOf(address: string): Vector3 | null {
  if (!address) return null
  for (const [e, id] of engine.getEntitiesWith(PlayerIdentityData, Transform)) if (id.address.toLowerCase() === address) return Transform.get(e).position
  return null
}

/** Is this client the one that writes the shared fight? The lowest address present; not before the shared state has
 *  arrived (or a few seconds have passed alone), so a late joiner never overwrites a fight in progress. */
export function amDriver(): boolean {
  const me = myAddress()
  if (!me) return false
  if (!isStateSyncronized() && since < 5) return false
  const all = roster()
  if (!all.length) return true
  // (30 Nov: whoever is driving KEEPS driving while present. A newcomer with a lower address used to take the fight
  // over from its lobby, and the Boss's attacks stopped for the player already fighting)
  try {
    const cur = (fight().driver || '').toLowerCase()
    if (cur === me) return true
    if (cur && all.some((m) => m.address === cur)) return false
  } catch (e) {
    // (the shared state is not there yet: the lowest address, as before)
  }
  return all[0].address === me
}
