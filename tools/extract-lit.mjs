// The set's baked pictures (light included) as files of their own, so the fight can show the same models dimmer when
// the desk lamp goes out (src/arena.ts puts them back on the models through GltfNodeModifiers at a lower emission).
//   node tools/extract-lit.mjs   ->  assets/textures/lit-<material>.jpg  (from set-desk, set-lamp and set-props)
import { readFileSync, writeFileSync } from 'node:fs'

for (const model of ['set-desk', 'set-lamp', 'set-props']) {
  const glb = readFileSync(new URL(`../assets/models/${model}.glb`, import.meta.url))
  const jlen = glb.readUInt32LE(12)
  const gltf = JSON.parse(glb.subarray(20, 20 + jlen).toString())
  const bin = glb.subarray(20 + jlen + 8)
  for (const img of gltf.images) {
    const v = gltf.bufferViews[img.bufferView]
    const out = new URL(`../assets/textures/lit-${img.name.replace(/-lit$/, '')}.jpg`, import.meta.url)
    writeFileSync(out, bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength))
    console.log(out.pathname, v.byteLength)
  }
}
