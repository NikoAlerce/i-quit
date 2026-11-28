// node mcp.mjs <tool> '<json args>' [--out file.jpg]   → prints the tool's text (images saved to --out)
// node mcp.mjs --list                                   → tool names and their argument keys
import { writeFileSync } from 'node:fs'
const URL = 'http://127.0.0.1:8123/unity-explorer-mcp'
const argv = process.argv.slice(2)
async function rpc(method, params) {
  const r = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
  let t = await r.text()
  if (t.includes('data:')) t = t.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('')
  return JSON.parse(t)
}
if (argv[0] === '--list') {
  const res = await rpc('tools/list', {})
  for (const t of res.result.tools) console.log(t.name, '(' + Object.keys(t.inputSchema?.properties ?? {}).join(', ') + ')', '-', (t.description ?? '').split('\n')[0].slice(0, 140))
} else if (argv[0] === '--schema') {
  const res = await rpc('tools/list', {})
  console.log(JSON.stringify(res.result.tools.find((t) => t.name === argv[1]), null, 1))
} else {
  const out = argv.indexOf('--out') >= 0 ? argv[argv.indexOf('--out') + 1] : null
  const res = await rpc('tools/call', { name: argv[0], arguments: argv[1] ? JSON.parse(argv[1]) : {} })
  if (res.error) { console.log('RPC ERROR', JSON.stringify(res.error)); process.exit(1) }
  if (res.result.isError) console.log('TOOL ERROR')
  for (const c of res.result.content ?? []) {
    if (c.type === 'text') console.log(c.text)
    else if (c.type === 'image') { const f = out ?? 'shot.jpg'; writeFileSync(f, Buffer.from(c.data, 'base64')); console.log('image ->', f) }
  }
}
