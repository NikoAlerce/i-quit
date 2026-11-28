// Baked pictures out of Blender come as PNG (5-8 MB a model); the opaque ones are photographs of light and lose
// nothing visible as JPEG. This rewrites, in place, every texture that has no transparency as a quality-90 JPEG.
//
//   node tools/jpeg-models.mjs assets/models/boss.glb assets/models/set-desk.glb ...
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import sharp from 'sharp'
import fs from 'node:fs'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
for (const file of process.argv.slice(2)) {
  const before = fs.statSync(file).size
  const doc = await io.read(file)
  for (const tex of doc.getRoot().listTextures()) {
    if (tex.getMimeType() !== 'image/png') continue
    const img = tex.getImage()
    const meta = await sharp(img).stats()
    const alpha = meta.channels.length === 4 && meta.channels[3].min < 255
    if (alpha) continue
    const jpg = await sharp(img).removeAlpha().jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer()
    tex.setImage(new Uint8Array(jpg)).setMimeType('image/jpeg')
    if (tex.getURI()) tex.setURI(tex.getURI().replace(/\.png$/i, '.jpg'))
  }
  await io.write(file, doc)
  console.log(file, (before / 1e6).toFixed(1), 'MB ->', (fs.statSync(file).size / 1e6).toFixed(1), 'MB')
}
