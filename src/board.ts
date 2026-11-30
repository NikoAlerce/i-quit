// The global leaderboard (TOP EARNERS): each player's best win, kept by a small Cloudflare Worker (tools/cf-board).
// Nothing here knows the fight: the game calls submitScore() when a win is decided and refreshBoard() when the lobby
// shows; src/ui/boardPanel.tsx draws `Board`. Every call is fire-and-forget, never throws, and logs one line.
import { engine, executeTask } from '@dcl/sdk/ecs'
import { getPlayer } from '@dcl/sdk/players'

/** the Worker's address (e.g. 'https://raise-board.<account>.workers.dev'), filled in after `npx wrangler deploy` in
 *  tools/cf-board. While it is empty every function here is a harmless no-op and the panel shows nothing. */
export const BOARD_URL = 'https://raise-board.alercebolson.workers.dev'

export type BoardRow = { name: string; score: number; time: number }
/** what the panel reads: the top list, the local player's place (0 = not on it) and best score, and whether the list
 *  has come in at least once */
export const Board: { top: BoardRow[]; rank: number; loaded: boolean; mine: number } = { top: [], rank: 0, loaded: false, mine: 0 }

const TIMEOUT_S = 6
const REFRESH_GAP_S = 30

// (a deadline counted by the engine's own frames: this SDK build has no engine-bound timers)
let clock = 0
const waiting: { until: number; fail: () => void }[] = []
let ticking = false
function tick() {
  if (ticking) return
  ticking = true
  engine.addSystem((dt) => {
    clock += dt
    for (let i = waiting.length - 1; i >= 0; i--) {
      if (clock >= waiting[i].until) {
        waiting[i].fail()
        waiting.splice(i, 1)
      }
    }
  })
}
function within<T>(p: Promise<T>): Promise<T> {
  tick()
  return new Promise<T>((resolve, reject) => {
    const w = { until: clock + TIMEOUT_S, fail: () => reject(new Error(`no answer in ${TIMEOUT_S} s`)) }
    waiting.push(w)
    const done = () => {
      const i = waiting.indexOf(w)
      if (i >= 0) waiting.splice(i, 1)
    }
    p.then((v) => { done(); resolve(v) }, (e) => { done(); reject(e) })
  })
}

function me(): { id: string; name: string } {
  const p = getPlayer()
  // (a guest has no wallet: its userId is its guest id, which is what identifies it here)
  const id = (p?.userId ?? '').toLowerCase().slice(0, 64)
  const name = (p?.name || (p?.isGuest ? 'GUEST' : '')).trim().slice(0, 24) || 'GUEST'
  return { id, name }
}

function take(data: any) {
  if (data && Array.isArray(data.top)) {
    Board.top = data.top
      .filter((r: any) => r && typeof r.name === 'string' && typeof r.score === 'number')
      .map((r: any) => ({ name: r.name, score: r.score, time: Number(r.time) || 0 }))
    Board.loaded = true
  }
  if (data && typeof data.rank === 'number') Board.rank = data.rank
  if (data && typeof data.best === 'number') Board.mine = data.best
}

async function call(path: string, init?: RequestInit): Promise<any> {
  const res = await within(fetch(BOARD_URL.replace(/\/+$/, '') + path, { ...init, timeout: TIMEOUT_S * 1000 }))
  const text = await within(res.text())
  let data: any = null
  try { data = JSON.parse(text) } catch {}
  if (!res.ok) throw new Error(`HTTP ${res.status} ${data && data.error ? data.error : ''}`.trim())
  return data
}

/** sends the local player's win (one round trip: the answer carries the top list and their place) */
export function submitScore(score: number, timeSecs: number, hits: number): void {
  if (!BOARD_URL) return
  const { id, name } = me()
  if (!id) {
    console.log('[board] no player id yet: score not sent')
    return
  }
  const body = JSON.stringify({ id, name, score: Math.round(score), time: Math.round(timeSecs), hits: Math.round(hits) })
  executeTask(async () => {
    try {
      const data = await call('/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
      take(data)
      lastRefresh = clock
      console.log(`[board] score ${Math.round(score)} sent: rank ${Board.rank}, best ${Board.mine}`)
    } catch (e) {
      console.log(`[board] score not sent: ${e instanceof Error ? e.message : String(e)}`)
    }
  })
}

let lastRefresh = -Infinity
let refreshing = false
/** reads the top list again, at most once every 30 s */
export function refreshBoard(): void {
  if (!BOARD_URL || refreshing) return
  tick()
  if (clock - lastRefresh < REFRESH_GAP_S) return
  lastRefresh = clock
  refreshing = true
  const { id } = me()
  executeTask(async () => {
    try {
      take(await call('/top?n=10' + (id ? '&id=' + encodeURIComponent(id) : '')))
      console.log(`[board] top ${Board.top.length} read, rank ${Board.rank}`)
    } catch (e) {
      console.log(`[board] top not read: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      refreshing = false
    }
  })
}
