// Office props for the Boss's preview render only (tools/blender/build_boss.py places them around him for design/ pictures;
// none of them is exported or shipped). The source packs (Sketchfab models from a separate library, not in this repository)
// are meshopt-compressed and quantized, which Blender's importer refuses: this writes plain copies into art-src/props.
//   PROPS_LIB=<folder holding retro-office/, office-props/, office-assets/> node tools/unpack-props.mjs
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { dequantize } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import fs from 'node:fs'
import path from 'node:path'

await MeshoptDecoder.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const LIB = process.env.PROPS_LIB
if (!LIB) throw new Error('set PROPS_LIB to the folder that holds the prop packs')
const PACKS = ['retro-office', 'office-props', 'office-assets']
for (const pack of PACKS) {
  const out = path.join('art-src', 'props', pack)
  fs.mkdirSync(out, { recursive: true })
  for (const f of fs.readdirSync(path.join(LIB, pack)).filter((f) => f.endsWith('.glb'))) {
    const doc = await io.read(path.join(LIB, pack, f))
    await doc.transform(dequantize())
    for (const ext of doc.getRoot().listExtensionsUsed()) if (ext instanceof EXTMeshoptCompression || ext instanceof KHRMeshQuantization) ext.dispose()
    fs.writeFileSync(path.join(out, f), await io.writeBinary(doc))
  }
  console.log(pack, fs.readdirSync(out).length)
}
