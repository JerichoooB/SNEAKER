// Builds public/models/{court,runner,high}.glb from the procedural geometry,
// then compresses them with gltf-transform (meshopt; UVs are kept).
import { mkdirSync } from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune, dedup } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import { buildShoe } from './shoe-geometry.mjs'

const OUT = new URL('../public/models/', import.meta.url)
mkdirSync(OUT, { recursive: true })
await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })

for (const kind of ['court', 'runner', 'high']) {
  const parts = buildShoe(kind)
  const doc = new Document()
  doc.createBuffer()
  const scene = doc.createScene('Scene')
  const root = doc.createNode('Shoe')
  scene.addChild(root)
  for (const [name, g] of Object.entries(parts)) {
    const prim = doc.createPrimitive()
    for (const [attr, key] of [['position', 'POSITION'], ['normal', 'NORMAL'], ['uv', 'TEXCOORD_0']]) {
      const a = g.getAttribute(attr)
      if (!a) throw new Error(`${kind}/${name} is missing ${attr}`)
      prim.setAttribute(key, doc.createAccessor().setType(a.itemSize === 3 ? 'VEC3' : 'VEC2').setArray(new Float32Array(a.array)))
    }
    if (g.index) prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.index.array)))
    prim.setMaterial(doc.createMaterial(name).setRoughnessFactor(0.6).setMetallicFactor(0))
    const mesh = doc.createMesh(name).addPrimitive(prim)
    root.addChild(doc.createNode(name).setMesh(mesh).setExtras({ part: name }))
  }
  doc.getRoot().getAsset().copyright = 'Procedural sneaker model for the Nike By You concept project. CC0 1.0.'
  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  const file = new URL(`${kind}.glb`, OUT)
  await io.write(file.pathname, doc)
  console.log(kind, Object.keys(parts).join(','))
}
