// Where the Boss's bones are in each clip, read straight from assets/models/boss.glb (forward kinematics over its
// keyframes), written in the fight pivot's metres as src/bossFight.ts uses them: x across (+ his left, the player's
// right), y up from the desk's top, z toward him (the player stands at negative z). The model is placed by
// src/office.ts: 20 times a man, turned 180 degrees, his waist (0.97) on the desk's top.
//   node tools/boss-bones.mjs <clip> [step=0.1] ['bones=head;head@0,0.1,0;handP']
import { readFileSync } from 'node:fs'

const SIZE = 20
const WAIST = 0.97
const [clip = 'slam', stepArg = '0.1', bonesArg = 'head;fireP;jaw;handP;handN'] = process.argv.slice(2)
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
const anim = gltf.animations.find((a) => a.name === clip)
if (!anim) throw new Error('no clip ' + clip + '; clips: ' + gltf.animations.map((a) => a.name).join(' '))
const chans = anim.channels.map((c) => ({ node: c.target.node, path: c.target.path, t: read(anim.samplers[c.sampler].input), v: read(anim.samplers[c.sampler].output) }))
const len = Math.max(...chans.map((c) => c.t[c.t.length - 1]))
const parent = {}
gltf.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => (parent[c] = i)))
const names = bonesArg.split(';')

function pose(time) {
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
    // 'bone' or 'bone@x,y,z': a point given in the bone's own frame (a man's metres)
    const [nm, off = '0,0,0'] = spec.split('@')
    const o = off.split(',').map(Number)
    const i = gltf.nodes.findIndex((n) => n.name === nm)
    const m = get(i)
    const p = [0, 1, 2].map((r) => m[r] * o[0] + m[4 + r] * o[1] + m[8 + r] * o[2] + m[12 + r])
    // the model's (x, y, z) in the pivot's metres: glTF's x is flipped on import (right- to left-handed), then the
    // model is turned 180 degrees about y: x keeps glTF's sign, z flips; 20 times, the waist on the desk
    return [p[0] * SIZE, (p[1] - WAIST) * SIZE, -p[2] * SIZE]
  })
}
const step = Number(stepArg)
console.log(`${clip}: ${len.toFixed(3)} s   ` + names.join(' | '))
for (let t = 0; t <= len + 1e-6; t += step) {
  console.log(t.toFixed(2).padStart(5) + '  ' + pose(t).map((p) => p.map((v) => v.toFixed(1).padStart(6)).join('')).join(' |'))
}
