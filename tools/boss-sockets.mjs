// Where the fire of the Boss's eyes is in every clip, read from assets/models/boss.glb (the same forward kinematics as
// tools/boss-bones.mjs), written as a table the scene plays back: src/bossSockets.ts. The effects that come out of his
// eyes (the flames licking round his brow, the lasers of his 'eyes' attack) follow his head with it, because the scene
// cannot read his bones. Run it again after every new export of the model:
//   node tools/boss-sockets.mjs      -> src/bossSockets.ts
import { readFileSync } from 'node:fs'

const SIZE = 20
const WAIST = 0.97
const glb = readFileSync(new URL('../assets/models/boss.glb', import.meta.url))
const jlen = glb.readUInt32LE(12)
const gltf = JSON.parse(glb.subarray(20, 20 + jlen).toString())
const bin = glb.subarray(20 + jlen + 8)

function read(i) {
  const a = gltf.accessors[i]
  const v = gltf.bufferViews[a.bufferView]
  const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type]
  const stride = v.byteStride ?? n * 4
  const out = []
  for (let k = 0; k < a.count; k++) {
    const row = []
    for (let c = 0; c < n; c++) row.push(bin.readFloatLE((v.byteOffset ?? 0) + (a.byteOffset ?? 0) + k * stride + c * 4))
    out.push(n === 1 ? row[0] : row)
  }
  return out
}
const nlerp = (a, b, f) => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
  const s = d < 0 ? -1 : 1
  const q = a.map((x, i) => x + (s * b[i] - x) * f)
  const l = Math.hypot(...q)
  return q.map((x) => x / l)
}
function mat(t, r, s) {
  const [x, y, z, w] = r
  const m = [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    t[0], t[1], t[2], 1
  ]
  for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) m[c * 4 + k] *= s[c]
  return m
}
const mul = (a, b) => {
  const o = new Array(16).fill(0)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return o
}

const FPS = 15
/** the body's joints, in order (src/bossBody.ts BODY_JOINTS): the spine's foot, the chest, the neck; each arm's shoulder,
 *  elbow, wrist and knuckles (P: his right, N: his left) */
const BODY = ['spine', 'chest', 'neck', 'upperarmP', 'forearmP', 'handP', 'middleP1', 'upperarmN', 'forearmN', 'handN', 'middleN1']
const BODY_FPS = 10
const out = []
const bodyOut = []
for (const anim of gltf.animations) {
  const chans = anim.channels.map((c) => ({ node: c.target.node, path: c.target.path, t: read(anim.samplers[c.sampler].input), v: read(anim.samplers[c.sampler].output) }))
  const len = Math.max(...chans.map((c) => c.t[c.t.length - 1]))
  const parent = {}
  gltf.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => (parent[c] = i)))
  const pose = (time, names) => {
    const trs = gltf.nodes.map((n) => ({ t: n.translation ?? [0, 0, 0], r: n.rotation ?? [0, 0, 0, 1], s: n.scale ?? [1, 1, 1] }))
    for (const c of chans) {
      let k = 0
      while (k < c.t.length - 2 && c.t[k + 1] < time) k++
      const f = c.t.length < 2 ? 0 : Math.max(0, Math.min(1, (time - c.t[k]) / (c.t[k + 1] - c.t[k] || 1)))
      const a = c.v[k]
      const b = c.v[Math.min(k + 1, c.v.length - 1)]
      const key = c.path === 'translation' ? 't' : c.path === 'rotation' ? 'r' : 's'
      trs[c.node][key] = key === 'r' ? nlerp(a, b, f) : a.map((x, i) => x + (b[i] - x) * f)
    }
    const world = {}
    const get = (i) => {
      if (world[i]) return world[i]
      const own = mat(trs[i].t, trs[i].r, trs[i].s)
      world[i] = parent[i] === undefined ? own : mul(get(parent[i]), own)
      return world[i]
    }
    return names.map((spec) => {
      const [nm, off = '0,0,0'] = spec.split('@')
      const o = off.split(',').map(Number)
      const i = gltf.nodes.findIndex((n) => n.name === nm)
      const m = get(i)
      const p = [0, 1, 2].map((r) => m[r] * o[0] + m[4 + r] * o[1] + m[8 + r] * o[2] + m[12 + r])
      return [p[0] * SIZE, (p[1] - WAIST) * SIZE, -p[2] * SIZE]
    })
  }
  const n = Math.floor(len * FPS) + 1
  const nums = []
  // per frame: the middle of the right eyeball (eyeP), the left's (eyeN), and a point 0.1 m up the head's own up (its
  // tilt), and the head bone
  // and the cigar in his hand: its lit end (the ash's tip, 0.075 behind its bone's head) and the bone's head (the two
  // fall together when the cigar is hidden: its bone is scaled to nothing)
  for (let k = 0; k < n; k++) for (const p of pose(k / FPS, ['eyeP', 'eyeN', 'head@0,0.1,0', 'head', 'cigar@0,-0.075,0', 'cigar'])) nums.push(...p.map((v) => Math.round(v * 100) / 100))
  out.push(`  ${anim.name}: { len: ${len.toFixed(3)}, n: ${n}, p: [${nums.join(',')}] }`)
  // his body for the colliders (src/bossBody.ts), 10 times a second: the joints the boxes run between
  const bn = Math.floor(len * BODY_FPS) + 1
  const bnums = []
  for (let k = 0; k < bn; k++) for (const q of pose(k / BODY_FPS, BODY)) bnums.push(...q.map((v) => Math.round(v * 100) / 100))
  bodyOut.push(`  ${anim.name}: { len: ${len.toFixed(3)}, n: ${bn}, p: [${bnums.join(',')}] }`)
}
const ts = `// The fire of the Boss's eyes in every clip, in the fight pivot's metres (x across, y up from the desk, z toward him),
// sampled ${FPS} times a second: per sample the middle of the right eyeball (eyeP), the left's (eyeN), a point 2 m up his head's own up,
// his head bone, the lit end of the cigar in his hand and its bone.
// Written by tools/boss-sockets.mjs from assets/models/boss.glb: run it again after a new export.
export const SOCKET_FPS = ${FPS}
export const SOCKETS: Record<string, { len: number; n: number; p: number[] }> = {
${out.join(',\n')}
}
/** points per sample */
const PER = 6
/** where his eyes are in \`clip\` at its own time \`t\` (seconds at speed 1; looping clips wrap): [right eyeball, left
 *  eyeball, 2 m up his head, his head, the cigar's lit end, the cigar's bone], pivot's metres (unturned) */
export function sockets(clip: string, t: number, loop = false): [number, number, number][] {
  const c = SOCKETS[clip] ?? SOCKETS.idle
  const f = Math.min(c.n - 1, (loop ? ((t % c.len) + c.len) % c.len : Math.max(0, Math.min(c.len, t))) * SOCKET_FPS)
  const i = Math.floor(f)
  const j = Math.min(c.n - 1, i + 1)
  const k = f - i
  const out: [number, number, number][] = []
  for (let q = 0; q < PER; q++) {
    const a = (i * PER + q) * 3
    const b = (j * PER + q) * 3
    out.push([c.p[a] + (c.p[b] - c.p[a]) * k, c.p[a + 1] + (c.p[b + 1] - c.p[a + 1]) * k, c.p[a + 2] + (c.p[b + 2] - c.p[a + 2]) * k])
  }
  return out
}
`
const body = `// The Boss's body in every clip, for the colliders that make him solid (src/bossFight.ts bodyColliders): the
// joints below in the fight pivot's metres (as src/bossSockets.ts), sampled ${BODY_FPS} times a second.
// Written by tools/boss-sockets.mjs from assets/models/boss.glb: run it again after a new export.
export const BODY_FPS = ${BODY_FPS}
export const BODY_JOINTS = ${JSON.stringify(BODY)}
export const BODY: Record<string, { len: number; n: number; p: number[] }> = {
${bodyOut.join(',\n')}
}
const PER = BODY_JOINTS.length
/** the joints of his body in \`clip\` at its own time \`t\` (looping clips wrap), pivot's metres (unturned) */
export function bodyAt(clip: string, t: number, loop = false): [number, number, number][] {
  const c = BODY[clip] ?? BODY.idle
  const f = Math.min(c.n - 1, (loop ? ((t % c.len) + c.len) % c.len : Math.max(0, Math.min(c.len, t))) * BODY_FPS)
  const i = Math.floor(f)
  const j = Math.min(c.n - 1, i + 1)
  const k = f - i
  const out: [number, number, number][] = []
  for (let q = 0; q < PER; q++) {
    const a = (i * PER + q) * 3
    const b = (j * PER + q) * 3
    out.push([c.p[a] + (c.p[b] - c.p[a]) * k, c.p[a + 1] + (c.p[b + 1] - c.p[a + 1]) * k, c.p[a + 2] + (c.p[b + 2] - c.p[a + 2]) * k])
  }
  return out
}
`
import('node:fs').then(({ writeFileSync }) => {
  writeFileSync(new URL('../src/bossSockets.ts', import.meta.url), ts)
  console.log('src/bossSockets.ts', ts.length, 'bytes')
  writeFileSync(new URL('../src/bossBody.ts', import.meta.url), body)
  console.log('src/bossBody.ts', body.length, 'bytes')
})
