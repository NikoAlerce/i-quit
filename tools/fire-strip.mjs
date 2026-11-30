// Fire cards skinned to the fire bones themselves (fireP/fireN) are thrown off his eyes by the Explorer in some
// clips; the cards on the flame bones are not. This collapses every card that hangs on fireP/fireN in
// assets/models/boss-fire-1..3.glb to a point (its triangles get no area), leaving the files' layout untouched.
//   node tools/fire-strip.mjs      (after each export, before tools/fire-material.mjs)
import fs from 'node:fs'
for (const n of [1, 2, 3]) {
  const p = `assets/models/boss-fire-${n}.glb`
  const b = fs.readFileSync(p)
  const jl = b.readUInt32LE(12)
  const j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'))
  const bin = 20 + jl + 8
  const bad = new Set(['fireP', 'fireN'])
  let cut = 0
  for (const node of j.nodes) {
    if (node.mesh === undefined || node.skin === undefined) continue
    const joints = j.skins[node.skin].joints
    for (const prim of j.meshes[node.mesh].primitives) {
      const ja = j.accessors[prim.attributes.JOINTS_0], wa = j.accessors[prim.attributes.WEIGHTS_0], pa = j.accessors[prim.attributes.POSITION]
      const jv = j.bufferViews[ja.bufferView], wv = j.bufferViews[wa.bufferView], pv = j.bufferViews[pa.bufferView]
      const jsz = ja.componentType === 5121 ? 1 : 2
      const jst = jv.byteStride || jsz * 4, wst = wv.byteStride || 16, pst = pv.byteStride || 12
      const jo = bin + (jv.byteOffset || 0) + (ja.byteOffset || 0), wo = bin + (wv.byteOffset || 0) + (wa.byteOffset || 0)
      const po = bin + (pv.byteOffset || 0) + (pa.byteOffset || 0)
      if (wa.componentType !== 5126) throw new Error('weights are not floats')
      for (let i = 0; i < ja.count; i++) {
        let best = 0, bw = -1
        for (let k = 0; k < 4; k++) { const w = b.readFloatLE(wo + i * wst + k * 4); if (w > bw) { bw = w; best = k } }
        const ji = jsz === 1 ? b.readUInt8(jo + i * jst + best) : b.readUInt16LE(jo + i * jst + best * 2)
        if (!bad.has(j.nodes[joints[ji]].name)) continue
        for (let k = 0; k < 3; k++) b.writeFloatLE(0, po + i * pst + k * 4)   // (to the armature's origin: no area)
        cut++
      }
    }
  }
  fs.writeFileSync(p, b)
  console.log(p, cut, 'vertices on fireP/fireN collapsed')
}
