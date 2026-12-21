// Helpers to read a source GLB into flat world-space triangle data.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'

export async function readSource(path) {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const doc = await io.read(path)
  const prims = []
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const m = node.getWorldMatrix()
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0')
      const n = pos.getCount()
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2)
      const v = [0, 0, 0]
      for (let i = 0; i < n; i++) {
        pos.getElement(i, v)
        P[i * 3] = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]
        P[i * 3 + 1] = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]
        P[i * 3 + 2] = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]
        if (nor) {
          nor.getElement(i, v)
          let x = m[0] * v[0] + m[4] * v[1] + m[8] * v[2], y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2], z = m[2] * v[0] + m[6] * v[1] + m[10] * v[2]
          const l = Math.hypot(x, y, z) || 1
          N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l
        }
        if (uv) { uv.getElement(i, v); U[i * 2] = v[0]; U[i * 2 + 1] = v[1] }
      }
      const idx = prim.getIndices() ? Uint32Array.from(prim.getIndices().getArray()) : Uint32Array.from({ length: n }, (_, i) => i)
      const mat = prim.getMaterial()
      const tex = (t) => (t ? { data: t.getImage(), mime: t.getMimeType() } : null)
      prims.push({
        name: mesh.getName(), P, N, U, idx,
        base: tex(mat?.getBaseColorTexture()), normal: tex(mat?.getNormalTexture()), mr: tex(mat?.getMetallicRoughnessTexture()),
        hasNormals: !!nor,
      })
    }
  }
  return prims
}

export async function decodeImage(img) {
  const { data, info } = await sharp(Buffer.from(img.data)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, w: info.width, h: info.height, ch: info.channels }
}

export function sampler(im) {
  return (u, v) => {
    u = u - Math.floor(u); v = v - Math.floor(v)
    const x = Math.min(im.w - 1, Math.floor(u * im.w)), y = Math.min(im.h - 1, Math.floor(v * im.h))
    const o = (y * im.w + x) * im.ch
    return [im.data[o], im.data[o + 1], im.data[o + 2]]
  }
}

// Union-find islands over position-welded vertices.
export function islands(P, idx, tol = 1e-4) {
  const n = P.length / 3
  const key = new Map(), weld = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const k = Math.round(P[i * 3] / tol) + ',' + Math.round(P[i * 3 + 1] / tol) + ',' + Math.round(P[i * 3 + 2] / tol)
    if (!key.has(k)) key.set(k, i)
    weld[i] = key.get(k)
  }
  const parent = Int32Array.from({ length: n }, (_, i) => i)
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a] } return a }
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b }
  for (let t = 0; t < idx.length; t += 3) {
    union(weld[idx[t]], weld[idx[t + 1]]); union(weld[idx[t]], weld[idx[t + 2]])
  }
  const triIsland = new Int32Array(idx.length / 3)
  const ids = new Map()
  for (let t = 0; t < idx.length / 3; t++) {
    const r = find(weld[idx[t * 3]])
    if (!ids.has(r)) ids.set(r, ids.size)
    triIsland[t] = ids.get(r)
  }
  return { triIsland, count: ids.size, weld }
}
