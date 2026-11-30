// The fire models' own material draws wrong in the Explorer (flat squares) until the scene's material is put on it.
// So their own material is made to draw nothing at all (cut out, alpha 0, no picture, no emission): a card is only
// ever seen with the scene's material. Run after each export of assets/models/boss-fire-*.glb:
//   node tools/fire-material.mjs
import fs from 'node:fs'
for (const n of [0, 1, 2, 3]) {
  const p = `assets/models/boss-fire-${n}.glb`
  const b = fs.readFileSync(p)
  const jl = b.readUInt32LE(12)
  const j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'))
  for (const m of j.materials) {
    if (m.name !== 'EyeFire') continue
    m.alphaMode = 'MASK'
    m.alphaCutoff = 0.99
    m.emissiveFactor = [0, 0, 0]
    delete m.emissiveTexture
    m.pbrMetallicRoughness = { baseColorFactor: [0, 0, 0, 0], metallicFactor: 0, roughnessFactor: 1 }
  }
  let js = Buffer.from(JSON.stringify(j), 'utf8')
  const pad = (4 - (js.length % 4)) % 4
  js = Buffer.concat([js, Buffer.alloc(pad, 0x20)])
  const rest = b.subarray(20 + jl)
  const head = Buffer.alloc(20)
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + js.length + rest.length, 8)
  head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16)
  fs.writeFileSync(p, Buffer.concat([head, js, rest]))
  console.log(p, 'own material draws nothing')
}
