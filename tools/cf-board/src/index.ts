// raise-board: the global leaderboard of I WANT A RAISE! on Cloudflare. One Durable Object (SQLite storage, a single
// instance named 'main') keeps each player's BEST win; the scene (src/board.ts) reads and writes it with plain fetch.
//   GET  /top?n=10[&id=<player>]  -> { top: [{ name, score, time, hits, at }] }   (+ rank and best when id is given)
//   POST /score { id, name, score, time, hits } -> { ok: true, rank, best, top }   (one round trip for the game)
// Sorted by score (high first), then time (fast first). Writes are validated hard, one per id per 20 s, and the
// table never holds more than 2000 players (the lowest go). CORS is open; no secrets, no admin endpoints.
// Deploy from this folder:  npx wrangler deploy   (then put the printed address in BOARD_URL, src/board.ts)
import { DurableObject } from 'cloudflare:workers'

interface Env { BOARD: DurableObjectNamespace<Board> }

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } })

const MAX_ROWS = 2000
const WRITE_GAP_MS = 20_000
const MAX_BODY = 1024

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    const path = new URL(req.url).pathname
    if ((req.method === 'GET' && path === '/top') || (req.method === 'POST' && path === '/score')) {
      return env.BOARD.get(env.BOARD.idFromName('main')).fetch(req)
    }
    return json({ error: 'not found' }, 404)
  }
}

type Row = { name: string; score: number; time: number; hits: number; at: number }
const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

export class Board extends DurableObject<Env> {
  sql: SqlStorage
  lastWrite = new Map<string, number>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec(`CREATE TABLE IF NOT EXISTS scores (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, score INTEGER NOT NULL, time INTEGER NOT NULL, hits INTEGER NOT NULL, at INTEGER NOT NULL)`)
    this.sql.exec('CREATE INDEX IF NOT EXISTS by_rank ON scores (score DESC, time ASC, at ASC)')
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url)
    if (req.method === 'GET') {
      const n = Math.max(1, Math.min(50, parseInt(url.searchParams.get('n') || '10', 10) || 10))
      const id = (url.searchParams.get('id') || '').toLowerCase().slice(0, 64)
      return json(id ? { top: this.top(n), ...this.standing(id) } : { top: this.top(n) })
    }
    return this.submit(req)
  }

  top(n: number): Row[] {
    return this.sql.exec<Row>('SELECT name, score, time, hits, at FROM scores ORDER BY score DESC, time ASC, at ASC LIMIT ?', n).toArray()
  }

  /** a player's place (1 = first) and best score; 0 and 0 when they are not on the board */
  standing(id: string): { rank: number; best: number } {
    const me = this.sql.exec<Row>('SELECT score, time, at FROM scores WHERE id = ?', id).toArray()[0]
    if (!me) return { rank: 0, best: 0 }
    const ahead = this.sql.exec<{ c: number }>(
      'SELECT COUNT(*) AS c FROM scores WHERE score > ?1 OR (score = ?1 AND time < ?2) OR (score = ?1 AND time = ?2 AND at < ?3)',
      me.score, me.time, me.at
    ).one().c
    return { rank: ahead + 1, best: me.score }
  }

  async submit(req: Request): Promise<Response> {
    if (Number(req.headers.get('Content-Length') || 0) > MAX_BODY) return json({ ok: false, error: 'too big' }, 413)
    const text = await req.text()
    if (text.length > MAX_BODY) return json({ ok: false, error: 'too big' }, 413)
    let b: any
    try { b = JSON.parse(text) } catch { return json({ ok: false, error: 'bad json' }, 400) }
    if (!b || typeof b !== 'object') return json({ ok: false, error: 'bad body' }, 400)

    const id = typeof b.id === 'string' ? b.id.trim().toLowerCase() : ''
    // (control characters out, then trimmed and cut to 24)
    const name = typeof b.name === 'string' ? b.name.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, 24) : ''
    if (!id || id.length > 64) return json({ ok: false, error: 'bad id' }, 400)
    if (!isInt(b.score, 100, 3500) || !isInt(b.time, 20, 300) || !isInt(b.hits, 0, 60)) return json({ ok: false, error: 'bad score' }, 400)

    const now = Date.now()
    if (now - (this.lastWrite.get(id) ?? 0) < WRITE_GAP_MS) return json({ ok: false, error: 'too fast' }, 429)
    this.lastWrite.set(id, now)
    if (this.lastWrite.size > 5000) for (const [k, t] of this.lastWrite) if (now - t >= WRITE_GAP_MS) this.lastWrite.delete(k)

    // keep only each id's best (a higher score, or the same score faster); the name follows the best run
    this.sql.exec(
      `INSERT INTO scores (id, name, score, time, hits, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, score = excluded.score, time = excluded.time, hits = excluded.hits, at = excluded.at
       WHERE excluded.score > scores.score OR (excluded.score = scores.score AND excluded.time < scores.time)`,
      id, name || 'GUEST', b.score, b.time, b.hits, now
    )
    const count = this.sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM scores').one().c
    if (count > MAX_ROWS) {
      this.sql.exec('DELETE FROM scores WHERE id IN (SELECT id FROM scores ORDER BY score ASC, time DESC, at DESC LIMIT ?)', count - MAX_ROWS)
    }
    return json({ ok: true, ...this.standing(id), top: this.top(10) })
  }
}
