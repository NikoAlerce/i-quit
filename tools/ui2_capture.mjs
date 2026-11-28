// Captures each staged state of the fight interface in the running Explorer. Needs a temporary staging hook that
// assigns a staged copy of Fight to `F` in src/ui/drive.ts and logs "[ui2-debug] <state>" (removed after use):
// waits for the "[ui2-debug] <state>" log line, lets the state play for a moment, then saves a screenshot.
//   node tools/ui2_capture.mjs [prefix] [state ...]      -> design/<prefix>-<state>.jpg (prefix default ui2-ingame)
import { writeFileSync } from 'node:fs'
const URL = 'http://127.0.0.1:8123/unity-explorer-mcp'
const argv = process.argv.slice(2)
const prefix = argv[0] || 'ui2-ingame'
const want = argv.slice(1)
const DELAY = { onboard: 3.2, idle: 2.5, attack: 2.0, chance: 1.2, hit: Number(process.env.HIT_DELAY || 1.1), phase: 1.4, midnight: 2.2, victory: 3.0, defeat: 1.7 }
async function call(name, args) {
  const r = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
  })
  let t = await r.text()
  if (t.includes('data:')) t = t.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('')
  return JSON.parse(t).result
}
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000))
const todo = new Set(want.length ? want : Object.keys(DELAY))
let since = 0
const first = await call('get_scene_logs', { limit: 1 })
const m0 = /#(\d+)/.exec(first.content?.[0]?.text ?? '')
if (m0) since = Number(m0[1])
const deadline = Date.now() + 240000
while (todo.size && Date.now() < deadline) {
  const res = await call('get_scene_logs', { limit: 50, sinceSeq: since })
  const text = res.content?.map((c) => c.text).join('\n') ?? ''
  let hit = null
  for (const line of text.split('\n')) {
    const m = /#(\d+).*\[ui2-debug\] (\w+)/.exec(line)
    if (m) {
      since = Math.max(since, Number(m[1]))
      if (todo.has(m[2])) hit = m[2]
    } else {
      const s = /#(\d+)/.exec(line)
      if (s) since = Math.max(since, Number(s[1]))
    }
  }
  if (hit) {
    await sleep(DELAY[hit])
    const shot = await call('screenshot', { maxWidth: 1920, quality: 'jpg' })
    const img = shot.content.find((c) => c.type === 'image')
    if (img) {
      writeFileSync(`design/${prefix}-${hit}.jpg`, Buffer.from(img.data, 'base64'))
      console.log('saved', hit)
      todo.delete(hit)
    }
  }
  await sleep(0.4)
}
if (todo.size) console.log('missed:', [...todo].join(' '))
