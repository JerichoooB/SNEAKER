// Turns the CC-BY source sneakers (models-src/*.glb, downloaded from Sketchfab,
// see README) into configurator-ready GLBs in public/models/:
//   * keeps one shoe, aligns it (toe +x, up +y), scales it to 3 units long
//   * labels every triangle with a configurator part (upper, swoosh, sole, ...)
//     from the source mesh pieces plus a few geometric rules
//   * writes one node per part (one primitive per source texture), keeping UVs
//   * replaces each colour texture with a high-pass shading map
//     ("detail"), so any new colour keeps the original stitching and shadows
//   * compresses with gltf-transform (meshopt geometry, JPEG textures)
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune, dedup, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import { readSource, decodeImage, sampler, islands } from './lib-mesh.mjs'

const SRC = new URL('../models-src/', import.meta.url).pathname
const OUT = new URL('../public/models/', import.meta.url).pathname
const TEX = 1024

// Piece maps were made by rendering every mesh piece on its own
// (dev/islands.html). Keys are `m<primitive>i<island>`.
const CONFIG = {
  af1: {
    src: 'af1lox.glb',
    pieces: {},
    meshFallback: { 0: 'sole', 1: 'sole', 2: 'sole', 3: 'sole', 4: 'sole', 5: 'lining', 6: 'sole', 85: 'heelTab', 86: 'heelTab', 87: 'heelTab', 88: 'heelTab', 89: 'swoosh', 90: 'swoosh', 91: 'laces', 92: 'laces', 93: 'laces', 94: 'laces', 95: 'laces', 96: 'laces', 97: 'laces', 98: 'laces', 99: 'laces', 100: 'laces', 101: 'laces', 102: 'laces', 103: 'laces', 104: 'overlay', 105: 'upper', 106: 'overlay', 107: 'lining', 108: 'lining', 109: 'upper', 110: 'overlay', 111: 'tongue', 112: 'tongue', 113: 'lining', 114: 'lining', 115: 'upper', 116: 'overlay', 117: 'overlay', 118: 'overlay', 119: 'overlay', 120: 'overlay', 121: 'overlay' },
    // meshes 7-84 are the 3D topstitching: each stitch takes the part of the
    // panel it sits on, so it recolours with that panel
    nearest: [7, 84],
    fallback: 'upper',
    split: {},
  },
  am90: {
    src: 'am90.glb',
    // one mesh per piece, so the map is by mesh (dev/islands.html)
    pieces: {},
    meshFallback: {
      0: 'sole', 1: 'sole', 2: 'sole', 8: 'sole', 9: 'sole', 12: 'sole', 14: 'sole',
      3: 'air', 4: 'air', 5: 'air', 6: 'air',
      7: 'laces',
      10: 'overlay', 11: 'overlay', 13: 'overlay', 15: 'overlay', 18: 'overlay',
      16: 'upper', 17: 'upper', 19: 'upper',
      20: 'lining', 21: 'lining', 25: 'lining', 27: 'lining',
      22: 'tongue', 24: 'tongue',
      23: 'heelTab',
      26: 'swoosh',
    },
    fallback: 'upper',
    split: {},
  },
  aj1: {
    src: 'aj1.glb',
    keep: (c) => c[0] > 0, // the source is a pair: keep one shoe
    pieces: {
      m0i0: 'sole', m0i1: 'overlay', m0i2: 'upper', m0i3: 'heelTab', m0i4: 'upper', m0i5: 'upper', m0i6: 'overlay', m0i7: 'overlay',
      m0i8: 'overlay', m0i9: 'overlay', m0i10: 'tongue', m0i11: 'lining', m0i24: 'swoosh',
    },
    meshFallback: { 1: 'laces' },
    fallback: 'upper',
    uvIslands: { m0i2: ['lining', 'upper', 'tongue', 'lining'] },
    split: { sole: true },
  },

}

await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
mkdirSync(OUT, { recursive: true })

const only = process.argv[2]
for (const [id, cfg] of Object.entries(CONFIG)) {
  if (only && only !== id) continue
  if (!existsSync(SRC + cfg.src)) {
    console.warn(`skip ${id}: models-src/${cfg.src} is missing (see README)`)
    continue
  }
  await buildModel(id, cfg)
}

async function buildModel(id, cfg) {
  const prims = await readSource(SRC + cfg.src)
  for (const p of prims) smoothNormals(p, cfg.crease ?? 60)

  // ---- 1. collect triangles with labels from the piece map --------------
  const tris = [] // { p: prim index, t: tri index, part }
  for (const [pi, p] of prims.entries()) {
    if (cfg.skipPrims?.(pi)) continue
    const ext = extent(p.P)
    const { triIsland } = islands(p.P, p.idx, ext * 1e-4)
    const uvPart = new Map() // tri -> part, for pieces split by UV island
    for (const [key, list] of Object.entries(cfg.uvIslands || {})) {
      const m = /^m(\d+)i(\d+)$/.exec(key)
      if (+m[1] !== pi) continue
      const pieceTris = []
      for (let t = 0; t < triIsland.length; t++) if (triIsland[t] === +m[2]) pieceTris.push(t)
      uvGroups(p.idx0 || p.idx, pieceTris).forEach((g, u) => { for (const t of g) uvPart.set(t, list[u] || null) })
    }
    for (let t = 0; t < p.idx.length / 3; t++) {
      const c = centroid(p, t)
      if (cfg.keep && !cfg.keep(c)) continue
      const key = `m${pi}i${triIsland[t]}`
      const part = uvPart.get(t) || cfg.pieces[key] || cfg.meshFallback?.[pi] || cfg.fallback
      tris.push({ p: pi, t, part, c })
    }
  }

  if (cfg.nearest) assignNearest(prims, tris, (pi) => pi >= cfg.nearest[0] && pi <= cfg.nearest[1])

  // ---- 2. align: PCA in the ground plane, toe = lower end, centre & scale -
  const pts = tris.map((r) => r.c)
  const frame = alignFrame(pts)
  for (const r of tris) r.q = frame.apply(r.c)
  const bb = bounds(tris.map((r) => r.q))
  const L = bb.max[0] - bb.min[0], H = bb.max[1] - bb.min[1], W = bb.max[2] - bb.min[2]
  const norm = (q) => [(q[0] - bb.min[0]) / L, (q[1] - bb.min[1]) / H, (q[2] - (bb.min[2] + bb.max[2]) / 2) / (W / 2)]
  for (const r of tris) r.n = norm(r.q)

  // ---- 3. geometric splits (the sock liner inside a one-piece sole) -----------------------
  for (const r of tris) {
    if (!cfg.split[r.part]) continue
    const nrm = frame.dir(faceNormal(prims[r.p], r.t))
    r.part = splitRule(r.part, r.n, nrm)
  }

  // ---- 4. detail textures, one per source texture ------------------------
  const detail = new Map() // prim index -> jpeg buffer
  const normals = new Map()
  const texKey = (p) => (p.base ? p.base.data : null)
  const byTex = new Map()
  prims.forEach((p, pi) => {
    const k = texKey(p)
    if (!k) return
    if (!byTex.has(k)) byTex.set(k, [])
    byTex.get(k).push(pi)
  })
  for (const [k, pis] of byTex) {
    const img = await decodeImage(prims[pis[0]].base)
    const buf = await detailMap(img, prims, pis, tris)
    for (const pi of pis) detail.set(pi, buf)
    if (prims[pis[0]].normal) {
      const nb = await sharp(Buffer.from(prims[pis[0]].normal.data)).resize(TEX, TEX, { kernel: 'lanczos3' }).jpeg({ quality: 92, mozjpeg: true }).toBuffer()
      for (const pi of pis) normals.set(pi, nb)
    }
  }

  // ---- 5. write the GLB --------------------------------------------------
  const doc = new Document()
  doc.createBuffer()
  const scene = doc.createScene('Scene')
  const root = doc.createNode('Shoe')
  scene.addChild(root)
  const scale = 3 / L
  const centre = [(bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2, (bb.min[2] + bb.max[2]) / 2]
  const textures = new Map()
  const getTex = (buf, name) => {
    if (!textures.has(buf)) textures.set(buf, doc.createTexture(name).setImage(new Uint8Array(buf)).setMimeType('image/jpeg'))
    return textures.get(buf)
  }
  const parts = [...new Set(tris.map((r) => r.part))]
  const counts = {}
  for (const part of parts) {
    const node = doc.createNode(part).setExtras({ part })
    const mesh = doc.createMesh(part)
    // one primitive per part and texture set (fewer draw calls), not one
    // per source mesh
    const texId = new Map()
    const tid = (buf) => (buf ? (texId.has(buf) || texId.set(buf, texId.size), texId.get(buf)) : -1)
    const groups = new Map()
    for (const r of tris) {
      if (r.part !== part) continue
      const key = tid(detail.get(r.p)) + ',' + tid(normals.get(r.p))
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(r)
    }
    for (const list of groups.values()) {
      const pi = list[0].p
      const n = list.length * 3
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2)
      list.forEach((r, j) => {
        const p = prims[r.p]
        for (let v = 0; v < 3; v++) {
          const vi = p.idx[r.t * 3 + v], o = (j * 3 + v)
          const q = frame.apply([p.P[vi * 3], p.P[vi * 3 + 1], p.P[vi * 3 + 2]])
          for (let k = 0; k < 3; k++) P[o * 3 + k] = (q[k] - centre[k]) * scale
          const nn = frame.dir([p.N[vi * 3], p.N[vi * 3 + 1], p.N[vi * 3 + 2]])
          N.set(nn, o * 3)
          U[o * 2] = p.U[vi * 2]; U[o * 2 + 1] = p.U[vi * 2 + 1]
        }
      })
      if (frame.mirror) for (let j = 0; j < n; j += 3) swapVerts(P, N, U, j + 1, j + 2)
      const prim = doc.createPrimitive()
        .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P))
        .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N))
        .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(U))
      const mat = doc.createMaterial(`${part}-${pi}`).setRoughnessFactor(0.6).setMetallicFactor(0)
      if (detail.has(pi)) mat.setBaseColorTexture(getTex(detail.get(pi), `detail-${pi}`))
      if (normals.has(pi)) mat.setNormalTexture(getTex(normals.get(pi), `normal-${pi}`))
      prim.setMaterial(mat)
      mesh.addPrimitive(prim)
      counts[part] = (counts[part] || 0) + list.length
    }
    node.setMesh(mesh)
    root.addChild(node)
  }
  doc.getRoot().getAsset().copyright = cfg.copyright || ''
  await doc.transform(weld(), dedup())
  await doc.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await io.write(`${OUT}${id}.glb`, doc)
  // A gzipped copy the app downloads and unpacks in the browser: the exact
  // same bytes, ~30% less to transfer (static hosts rarely gzip .glb).
  writeFileSync(`${OUT}${id}.glb.gz`, gzipSync(readFileSync(`${OUT}${id}.glb`), { level: 9 }))
  console.log(id, counts)
}

// ---------------------------------------------------------------------------
function splitRule(part, [u, h, w], n) {
  const aw = Math.abs(w)
  if (part === 'sole') {
    // the sock liner sits inside the shoe, facing up
    return n[1] > 0.6 && h > 0.08 && aw < 0.75 && u > 0.04 && u < 0.96 ? 'lining' : 'sole'
  }
  return part
}

// Recomputes vertex normals: each corner averages the (area-weighted) normals
// of the faces around its welded position that lie within `crease` degrees of
// its own face. Flat-shaded or faceted sources come out smooth; real edges
// (sole walls, panel lips) stay sharp.
function smoothNormals(p, crease) {
  const { P, idx } = p
  const nT = idx.length / 3, n = P.length / 3
  const { weld } = islands(P, idx, extent(P) * 1e-5)
  const fn = new Float32Array(nT * 3)
  for (let t = 0; t < nT; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2]
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    fn[t * 3] = uy * vz - uz * vy; fn[t * 3 + 1] = uz * vx - ux * vz; fn[t * 3 + 2] = ux * vy - uy * vx
  }
  // faces around each welded vertex (CSR)
  const start = new Int32Array(n + 1)
  for (let i = 0; i < idx.length; i++) start[weld[idx[i]] + 1]++
  for (let i = 0; i < n; i++) start[i + 1] += start[i]
  const fill = start.slice(0, n), faces = new Int32Array(idx.length)
  for (let i = 0; i < idx.length; i++) faces[fill[weld[idx[i]]]++] = (i / 3) | 0
  const cosT = Math.cos((crease * Math.PI) / 180)
  const unit = (t) => { const l = Math.hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]) || 1; return [fn[t * 3] / l, fn[t * 3 + 1] / l, fn[t * 3 + 2] / l] }
  // a corner can't keep a per-face normal when the vertex is shared, so
  // split vertices: rebuild as unindexed-per-corner, the writer re-welds
  const N2 = new Float32Array(idx.length * 3), P2 = new Float32Array(idx.length * 3), U2 = new Float32Array(idx.length * 2)
  for (let i = 0; i < idx.length; i++) {
    const t = (i / 3) | 0, vi = idx[i], w = weld[vi], f = unit(t)
    let x = 0, y = 0, z = 0
    for (let k = start[w]; k < start[w + 1]; k++) {
      const o = faces[k], g = unit(o)
      if (g[0] * f[0] + g[1] * f[1] + g[2] * f[2] >= cosT) { x += fn[o * 3]; y += fn[o * 3 + 1]; z += fn[o * 3 + 2] }
    }
    const l = Math.hypot(x, y, z) || 1
    N2[i * 3] = x / l; N2[i * 3 + 1] = y / l; N2[i * 3 + 2] = z / l
    // keep the source's own orientation (some files wind faces inward)
    const sn = [p.N[vi * 3], p.N[vi * 3 + 1], p.N[vi * 3 + 2]]
    if (p.hasNormals && sn[0] * N2[i * 3] + sn[1] * N2[i * 3 + 1] + sn[2] * N2[i * 3 + 2] < 0) { N2[i * 3] *= -1; N2[i * 3 + 1] *= -1; N2[i * 3 + 2] *= -1 }
    P2.set(P.subarray(vi * 3, vi * 3 + 3), i * 3)
    U2.set(p.U.subarray(vi * 2, vi * 2 + 2), i * 2)
  }
  p.idx0 = idx
  p.P = P2; p.N = N2; p.U = U2; p.idx = Uint32Array.from({ length: idx.length }, (_, i) => i)
}

// Gives triangles of the matching primitives the part of the closest other
// triangle (centroid distance, on a uniform grid).
function assignNearest(prims, tris, match) {
  const src = tris.filter((r) => !match(r.p)), dst = tris.filter((r) => match(r.p))
  if (!src.length || !dst.length) return
  const b = bounds(src.map((r) => r.c))
  const cell = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) / 400
  const key = (c) => c.map((v, k) => Math.floor((v - b.min[k]) / cell)).join(',')
  const grid = new Map()
  for (const r of src) { const k = key(r.c); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r) }
  for (const r of dst) {
    const [x, y, z] = r.c.map((v, k) => Math.floor((v - b.min[k]) / cell))
    let best = null, bd = Infinity
    for (let ring = 1; ring <= 12 && !best; ring++) {
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) for (let k = -ring; k <= ring; k++) {
        for (const o of grid.get(`${x + i},${y + j},${z + k}`) || []) {
          const d = (o.c[0] - r.c[0]) ** 2 + (o.c[1] - r.c[1]) ** 2 + (o.c[2] - r.c[2]) ** 2
          if (d < bd) { bd = d; best = o }
        }
      }
    }
    if (best) r.part = best.part
  }
}

// UV islands of a piece: triangles joined by shared (unwelded) vertices,
// largest first. Same order as dev/islands.mjs prints them.
function uvGroups(idx, tris) {
  const parent = new Map()
  const find = (a) => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a) } return a }
  for (const t of tris) for (let v = 0; v < 3; v++) { const x = idx[t * 3 + v]; if (!parent.has(x)) parent.set(x, x) }
  for (const t of tris) { const a = find(idx[t * 3]); parent.set(a, find(idx[t * 3 + 1])); parent.set(find(idx[t * 3 + 1]), find(idx[t * 3 + 2])) }
  const groups = new Map()
  for (const t of tris) { const r = find(idx[t * 3]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t) }
  return [...groups.values()].sort((a, b) => b.length - a.length)
}

function extent(P) {
  let r = 0
  for (let a = 0; a < 3; a++) {
    let lo = 1e9, hi = -1e9
    for (let i = a; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]) }
    r = Math.max(r, hi - lo)
  }
  return r
}
function centroid(p, t) {
  const c = [0, 0, 0]
  for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) c[k] += p.P[p.idx[t * 3 + v] * 3 + k] / 3
  return c
}
function faceNormal(p, t) {
  const a = p.idx[t * 3], b = p.idx[t * 3 + 1], c = p.idx[t * 3 + 2]
  const e1 = [0, 1, 2].map((k) => p.P[b * 3 + k] - p.P[a * 3 + k]), e2 = [0, 1, 2].map((k) => p.P[c * 3 + k] - p.P[a * 3 + k])
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
  const l = Math.hypot(...n) || 1
  return n.map((v) => v / l)
}
function bounds(pts) {
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]
  for (const q of pts) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], q[k]); max[k] = Math.max(max[k], q[k]) }
  return { min, max }
}
function swapVerts(P, N, U, a, b) {
  for (const [arr, s] of [[P, 3], [N, 3], [U, 2]]) for (let k = 0; k < s; k++) { const t = arr[a * s + k]; arr[a * s + k] = arr[b * s + k]; arr[b * s + k] = t }
}

// Rotation about y that puts the long axis on x with the toe at +x.
// Sources are y-up already. The lateral side is not forced (that would
// mirror the shoe), so `mirror` stays false.
function alignFrame(pts) {
  let mx = 0, mz = 0
  for (const q of pts) { mx += q[0]; mz += q[2] }
  mx /= pts.length; mz /= pts.length
  let sxx = 0, szz = 0, sxz = 0
  for (const q of pts) { const x = q[0] - mx, z = q[2] - mz; sxx += x * x; szz += z * z; sxz += x * z }
  let a = 0.5 * Math.atan2(2 * sxz, sxx - szz) // angle of main axis from +x
  const make = (ang) => {
    const c = Math.cos(-ang), s = Math.sin(-ang)
    return { dir: (v) => [c * v[0] - s * v[2], v[1], s * v[0] + c * v[2]], apply: (v) => [c * v[0] - s * v[2], v[1], s * v[0] + c * v[2]], mirror: false }
  }
  let f = make(a)
  // toe end: the collar end is taller
  const r = pts.map(f.apply)
  let lo = Infinity, hi = -Infinity
  for (const q of r) { lo = Math.min(lo, q[0]); hi = Math.max(hi, q[0]) }
  let topLo = -1e9, topHi = -1e9
  for (const q of r) {
    const t = (q[0] - lo) / (hi - lo)
    if (t < 0.2) topLo = Math.max(topLo, q[1])
    if (t > 0.8) topHi = Math.max(topHi, q[1])
  }
  if (topHi > topLo) f = make(a + Math.PI)
  return f
}

// High-pass shading map: 128 = the local average shade of the panel.
async function detailMap(img, prims, pis, tris) {
  const S = TEX
  const samp = sampler(img)
  const partOf = new Int16Array(S * S).fill(-1)
  const names = []
  // A tiled texture (fabric repeated across the mesh) is a pattern, not an
  // atlas: every texel counts as covered and nothing is rasterised.
  let span = 0
  for (const pi of pis) { const U = prims[pi].U; let a = Infinity, b = -Infinity; for (let i = 0; i < U.length; i++) { a = Math.min(a, U[i]); b = Math.max(b, U[i]) } span = Math.max(span, b - a) }
  if (span > 1.5) partOf.fill(0)
  else for (const r of tris) {
    if (!pis.includes(r.p)) continue
    let id = names.indexOf(r.part)
    if (id < 0) { names.push(r.part); id = names.length - 1 }
    const p = prims[r.p]
    const uv = [0, 1, 2].map((v) => { const vi = p.idx[r.t * 3 + v]; return [p.U[vi * 2] * S, p.U[vi * 2 + 1] * S] })
    rasterTri(uv, S, (x, y) => (partOf[y * S + x] = id))
  }
  // resample source to S x S luminance
  const lum = new Float32Array(S * S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = samp((x + 0.5) / S, (y + 0.5) / S)
    lum[y * S + x] = srgbToLin(c[0]) * 0.2126 + srgbToLin(c[1]) * 0.7152 + srgbToLin(c[2]) * 0.0722
  }
  // High-pass: divide by a local mean taken over covered texels only, so the
  // source colourway (panel colours) drops out and only seams, stitches,
  // perforations and grain remain. Texels outside every triangle are neutral.
  const cov = new Float32Array(S * S)
  for (let i = 0; i < S * S; i++) cov[i] = partOf[i] < 0 ? 0 : 1
  const wl = new Float32Array(S * S)
  for (let i = 0; i < S * S; i++) wl[i] = lum[i] * cov[i]
  const R = 14
  const mLum = boxBlur(boxBlur(wl, S, R), S, R), mCov = boxBlur(boxBlur(cov, S, R), S, R)
  const out = Buffer.alloc(S * S)
  for (let i = 0; i < S * S; i++) {
    if (!cov[i]) { out[i] = 128; continue }
    const mean = mLum[i] / Math.max(1e-4, mCov[i])
    // the floor keeps 8-bit steps in near-black leather from turning into bands
    const E = 0.12
    const d = Math.pow((lum[i] + E) / (mean + E), 0.85)
    out[i] = Math.max(40, Math.min(200, Math.round(d * 128)))
  }
  return sharp(out, { raw: { width: S, height: S, channels: 1 } }).jpeg({ quality: 93, mozjpeg: true }).toBuffer()
}

// separable box blur with clamped edges
function boxBlur(src, S, r) {
  const tmp = new Float32Array(S * S), dst = new Float32Array(S * S), n = 2 * r + 1
  for (let y = 0; y < S; y++) {
    let acc = 0
    for (let k = -r; k <= r; k++) acc += src[y * S + Math.min(S - 1, Math.max(0, k))]
    for (let x = 0; x < S; x++) {
      tmp[y * S + x] = acc / n
      acc += src[y * S + Math.min(S - 1, x + r + 1)] - src[y * S + Math.max(0, x - r)]
    }
  }
  for (let x = 0; x < S; x++) {
    let acc = 0
    for (let k = -r; k <= r; k++) acc += tmp[Math.min(S - 1, Math.max(0, k)) * S + x]
    for (let y = 0; y < S; y++) {
      dst[y * S + x] = acc / n
      acc += tmp[Math.min(S - 1, y + r + 1) * S + x] - tmp[Math.max(0, y - r) * S + x]
    }
  }
  return dst
}

function srgbToLin(c) {
  c /= 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

function rasterTri(t, S, plot) {
  const wrap = (v) => v - Math.floor(v / S) * S
  // keep triangles that cross a UV tile edge in one tile
  const ox = Math.floor(Math.min(t[0][0], t[1][0], t[2][0]) / S) * S
  const oy = Math.floor(Math.min(t[0][1], t[1][1], t[2][1]) / S) * S
  const p = t.map(([x, y]) => [x - ox, y - oy])
  const minx = Math.floor(Math.min(p[0][0], p[1][0], p[2][0])) - 1, maxx = Math.ceil(Math.max(...p.map((q) => q[0]))) + 1
  const miny = Math.floor(Math.min(...p.map((q) => q[1]))) - 1, maxy = Math.ceil(Math.max(...p.map((q) => q[1]))) + 1
  const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const A = area(p[0], p[1], p[2])
  if (Math.abs(A) < 1e-9) return
  for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
    const q = [x + 0.5, y + 0.5]
    // grow a little so seams are covered
    const w0 = area(p[1], p[2], q) / A, w1 = area(p[2], p[0], q) / A, w2 = area(p[0], p[1], q) / A
    if (w0 >= -0.02 && w1 >= -0.02 && w2 >= -0.02) plot(wrap(x) | 0, wrap(y) | 0)
  }
}
