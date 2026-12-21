// Writes dev/<name>-islands.glb: one node per (mesh, island) for inspection.
import { Document, NodeIO } from '@gltf-transform/core'
import { readSource, islands } from '../lib-mesh.mjs'
const [src, out, splitKey] = process.argv.slice(2)
const prims = await readSource(src)
const doc = new Document(); doc.createBuffer()
const scene = doc.createScene()
let k = 0
for (const [pi, p] of prims.entries()) {
  const ext = Math.max(...[0, 1, 2].map((a) => { let lo = 1e9, hi = -1e9; for (let i = a; i < p.P.length; i += 3) { lo = Math.min(lo, p.P[i]); hi = Math.max(hi, p.P[i]) } return hi - lo }))
  const { triIsland, count } = islands(p.P, p.idx, ext * 1e-4)
  for (let isl = 0; isl < count; isl++) {
    const tris = []
    for (let t = 0; t < triIsland.length; t++) if (triIsland[t] === isl) tris.push(t)
    if (tris.length < 40) continue
    if (splitKey === `m${pi}i${isl}`) {
      // split by UV islands: raw vertex connectivity (no position weld)
      const parent = new Map()
      const find = (a) => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a) } return a }
      for (const t of tris) for (let v = 0; v < 3; v++) { const x = p.idx[t * 3 + v]; if (!parent.has(x)) parent.set(x, x) }
      for (const t of tris) { const a = find(p.idx[t * 3]); parent.set(a, find(p.idx[t * 3 + 1])); parent.set(find(p.idx[t * 3 + 1]), find(p.idx[t * 3 + 2])) }
      const groups = new Map()
      for (const t of tris) { const r = find(p.idx[t * 3]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t) }
      let u = 0
      for (const g of [...groups.values()].sort((a, b) => b.length - a.length)) {
        if (g.length < 20) continue
        const pos = new Float32Array(g.length * 9)
        g.forEach((t, j) => { for (let v = 0; v < 3; v++) for (let c = 0; c < 3; c++) pos[j * 9 + v * 3 + c] = p.P[p.idx[t * 3 + v] * 3 + c] })
        const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos))
        const name = `m${pi}i${isl}u${u++}`
        scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
      }
      continue
    }
    const pos = new Float32Array(tris.length * 9)
    tris.forEach((t, j) => { for (let v = 0; v < 3; v++) for (let c = 0; c < 3; c++) pos[j * 9 + v * 3 + c] = p.P[p.idx[t * 3 + v] * 3 + c] })
    const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos))
    const name = `m${pi}i${isl}`
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
    k++
  }
}
await new NodeIO().write(out, doc)
console.log('wrote', out, k, 'islands')
