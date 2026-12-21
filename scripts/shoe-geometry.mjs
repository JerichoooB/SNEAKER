// Procedural sneaker geometry, built for this project and released as CC0.
// Coordinates: x = length (toe at +x), y = up, z = width (lateral side at +z).
// Each part is its own BufferGeometry so it can be coloured independently.
import * as THREE from 'three'
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js'
import svgpath from 'svgpath'

const L = 3.0
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
const lerp = (a, b, t) => a + (b - a) * t
const bump = (x, c, w) => Math.exp(-((x - c) * (x - c)) / (2 * w * w))

// ---------------------------------------------------------------------------
// Silhouette parameters
// ---------------------------------------------------------------------------
export const SILHOUETTES = {
  court: {
    width: 0.37, forefoot: 0.1,
    tc: 0.36, tf: 0.7, throat: 0.1,
    vamp: 0.6, collarFront: 0.84, collar: (t) => 0.8 + 0.14 * smooth(0.14, 0.0, t) - 0.07 * bump(t, 0.22, 0.07),
    soleTop: 0.09, sole: () => 0.3, soleMargin: 0.05,
    spring: 0.16, eyelets: 6,
    swoosh: { hook: [0.62, 0.13], tip: [-1.22, 0.66] },
    air: false,
  },
  runner: {
    width: 0.34, forefoot: 0.09,
    tc: 0.35, tf: 0.72, throat: 0.085,
    vamp: 0.52, collarFront: 0.78, collar: (t) => 0.66 + 0.14 * smooth(0.12, 0.0, t) - 0.07 * bump(t, 0.2, 0.06),
    soleTop: 0.05, sole: (t) => 0.2 + 0.24 * (1 - smooth(0.12, 0.75, t)), soleMargin: 0.045,
    spring: 0.22, eyelets: 6,
    swoosh: { hook: [0.5, 0.14], tip: [-1.0, 0.6] },
    air: true,
  },
  high: {
    width: 0.37, forefoot: 0.1,
    tc: 0.38, tf: 0.71, throat: 0.1,
    vamp: 0.62, collarFront: 1.38, collar: (t) => 1.42 + 0.08 * smooth(0.12, 0.0, t) - 0.05 * bump(t, 0.22, 0.07),
    soleTop: 0.07, sole: () => 0.24, soleMargin: 0.045,
    spring: 0.16, eyelets: 8,
    swoosh: { hook: [0.52, 0.12], tip: [-1.1, 0.98] },
    air: false,
  },
}

// ---------------------------------------------------------------------------
// Upper surface S(t, θ, side)
// ---------------------------------------------------------------------------
const P = 2.6 // superellipse exponent of the side profile
const powSigned = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e)

export function makeShape(cfg) {
  const halfWidth = (t) => {
    const W = cfg.width + cfg.forefoot * smooth(0.42, 0.78, t) - 0.035 * bump(t, 0.45, 0.08)
    const e = Math.abs(2 * t - 1)
    return W * Math.pow(Math.max(0, 1 - Math.pow(e, 2.3)), 1 / 2.3)
  }
  const { tc, tf } = cfg
  const instep = (t) => {
    // t >= tf : the vamp, rounding down to the toe
    const u = clamp((t - tf) / (1 - tf), 0, 1)
    return cfg.vamp * Math.pow(Math.max(0, 1 - Math.pow(u, 2.1)), 0.5) * (1 - 0.32 * u)
  }
  const top = (t) => {
    if (t >= tf) return instep(t)
    if (t >= tc) {
      const s = (tf - t) / (tf - tc)
      return lerp(cfg.vamp, cfg.collarFront, Math.pow(s, 1.35))
    }
    const blend = smooth(tc, tc - 0.08, t)
    return lerp(cfg.collarFront, cfg.collar(t), blend)
  }
  const opening = (t) => {
    const w = halfWidth(t)
    if (t >= tf) return 0
    const throatW = cfg.throat * (0.55 + 0.45 * smooth(tf, tc, t))
    // taper the throat closed at its front end
    const front = smooth(tf, tf - 0.05, t)
    const throat = throatW * front
    const collarOpen = Math.max(0, w - 0.075)
    return Math.min(w - 0.02, lerp(throat, collarOpen, smooth(tc, tc - 0.1, t)))
  }
  const x = (t) => -L / 2 + L * t
  const point = (t, th, side, out = new THREE.Vector3()) => {
    const w = halfWidth(t)
    const o = Math.max(0, opening(t))
    const zt = top(t)
    const c = Math.pow(Math.max(0, Math.cos(th)), 2 / P)
    const s = Math.pow(Math.max(0, Math.sin(th)), 2 / P)
    return out.set(x(t), cfg.soleTop * 0 + zt * s, side * (o + (w - o) * c))
  }
  const normal = (t, th, side) => {
    const e = 1e-3
    const t0 = clamp(t - e, 0.0005, 0.9995), t1 = clamp(t + e, 0.0005, 0.9995)
    const a0 = clamp(th - e, 0.001, Math.PI / 2 - 0.001), a1 = clamp(th + e, 0.001, Math.PI / 2 - 0.001)
    const dt = point(t1, th, side).sub(point(t0, th, side))
    const da = point(t, a1, side).sub(point(t, a0, side))
    const n = new THREE.Vector3().crossVectors(dt, da).normalize()
    // orient outward
    const p = point(t, th, side)
    const outward = new THREE.Vector3(0, p.y * 0.4, side)
    if (n.dot(outward) < 0) n.negate()
    return n
  }
  // θ for an absolute height y on the side at parameter t
  const thetaAt = (t, y) => {
    const zt = top(t)
    const r = clamp(y / zt, 0, 0.999)
    return Math.asin(Math.pow(r, P / 2))
  }
  const tAt = (xx) => clamp((xx + L / 2) / L, 0, 1)
  return { halfWidth, top, opening, instep, x, point, normal, thetaAt, tAt }
}

// cosine-spaced samples dense near the ends
const samples = (n) => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / n)) / 2)

function gridGeometry(cols, rows, fn, { flip = false } = {}) {
  // fn(i, j) -> { p: Vector3, uv: [u, v] }
  const pos = [], uv = [], idx = []
  for (let i = 0; i <= cols; i++)
    for (let j = 0; j <= rows; j++) {
      const r = fn(i, j)
      pos.push(r.p.x, r.p.y, r.p.z)
      uv.push(r.uv[0], r.uv[1])
    }
  const id = (i, j) => i * (rows + 1) + j
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1)
      if (flip) idx.push(a, c, b, a, d, c)
      else idx.push(a, b, c, a, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

function smoothNormals(g) {
  const merged = mergeVertices(g, 1e-5)
  merged.computeVertexNormals()
  return merged
}

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------
function buildUpper(S) {
  const ts = samples(120)
  const rows = 40
  const sideGrid = (side) =>
    gridGeometry(ts.length - 1, rows, (i, j) => {
      const t = ts[i]
      const th = (j / rows) * (Math.PI / 2)
      const p = S.point(t, th, side)
      const w = S.halfWidth(t)
      return { p, uv: [t * L, p.y + (w - Math.abs(p.z))] }
    }, { flip: side < 0 })
  const g = mergeGeometries([sideGrid(1), sideGrid(-1)])
  return smoothNormals(g)
}

function buildLining(S, upperGeom) {
  // inner shell: the upper pushed inward along its normals, faces flipped
  const g = upperGeom.clone()
  const pos = g.attributes.position, nor = g.attributes.normal
  const d = 0.035
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, pos.getX(i) - nor.getX(i) * d, Math.max(0.03, pos.getY(i) - nor.getY(i) * d), pos.getZ(i) - nor.getZ(i) * d)
  }
  const idx = g.index.array
  for (let i = 0; i < idx.length; i += 3) {
    const tmp = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp
  }
  g.computeVertexNormals()

  // collar rim: joins the upper's open top edge to the lining
  const ts = samples(120).filter((t) => t < 0.999)
  const rims = []
  for (const side of [1, -1]) {
    const open = ts.filter((t) => S.opening(t) > 0.001 || t < 0.02)
    const rows = 6
    rims.push(
      gridGeometry(open.length - 1, rows, (i, j) => {
        const t = open[i]
        const p = S.point(t, Math.PI / 2, side)
        const n = S.normal(t, Math.PI / 2 - 0.02, side)
        // roll from outside over the edge to inside
        const a = (j / rows) * Math.PI
        const r = d / 2
        const c = p.clone().addScaledVector(n, -r)
        const up = new THREE.Vector3(0, 1, 0)
        const q = c.clone().addScaledVector(n, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r * 0.9)
        return { p: q, uv: [t * L, j / rows * 0.1] }
      }, { flip: side > 0 }),
    )
  }
  // insole
  const insoleRows = 10
  const its = samples(80)
  const insole = gridGeometry(its.length - 1, insoleRows, (i, j) => {
    const t = its[i]
    const w = Math.max(0, S.halfWidth(t) - 0.045)
    const z = lerp(-w, w, j / insoleRows)
    return { p: new THREE.Vector3(S.x(t), 0.035, z), uv: [t * L, z] }
  })
  const rim = mergeGeometries(rims)
  rim.computeVertexNormals()
  insole.computeVertexNormals()
  return mergeGeometries([g, rim, insole])
}

function buildSole(S, cfg) {
  const m = cfg.soleMargin
  const ts = samples(140)
  const thick = cfg.sole
  // outline loop: lateral heel->toe then medial toe->heel
  const loop = []
  for (const t of ts) loop.push({ t, side: 1 })
  for (let i = ts.length - 2; i >= 1; i--) loop.push({ t: ts[i], side: -1 })
  const L2 = L + 2 * m
  const xs = (t) => -L2 / 2 + L2 * t
  const ws = (t) => S.halfWidth(t) * (1 + m * 0.4) + m
  const top = cfg.soleTop
  // profile rows: [inset, y-fn]; inset in units of margin
  const prof = [
    [1.15, () => top - 0.0], // inner lip touching the upper
    [0.0, () => top],
    [-0.08, () => top - 0.03],
    [-0.12, (t) => top - thick(t) * 0.45],
    [-0.05, (t) => top - thick(t) * 0.82],
    [0.05, (t) => top - thick(t) * 0.97],
    [0.25, (t) => top - thick(t)],
  ]
  const pos = [], uv = [], idx = []
  const rowsN = prof.length
  for (const { t, side } of loop) {
    for (let r = 0; r < rowsN; r++) {
      const [inset, yf] = prof[r]
      const w = Math.max(0, ws(t) - inset * m)
      // pull the ends in the same way so the outline stays rounded
      const ex = (t < 0.5 ? 1 : -1) * inset * m * smooth(0.12, 0.0, Math.min(t, 1 - t))
      const y = yf(t)
      pos.push(xs(t) + ex, y, side * w)
      uv.push(t * L, y)
    }
  }
  const n = loop.length
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n
    for (let r = 0; r < rowsN - 1; r++) {
      const a = i * rowsN + r, b = i2 * rowsN + r, c = i2 * rowsN + r + 1, d = i * rowsN + r + 1
      idx.push(a, d, c, a, c, b)
    }
  }
  // bottom cap
  const shape = loop.map((_, i) => {
    const k = i * rowsN + rowsN - 1
    return new THREE.Vector2(pos[k * 3], pos[k * 3 + 2])
  })
  const tris = THREE.ShapeUtils.triangulateShape(shape, [])
  const base = pos.length / 3
  for (let i = 0; i < n; i++) {
    const k = i * rowsN + rowsN - 1
    pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2])
    uv.push(pos[k * 3] * 0.5, pos[k * 3 + 2] * 0.5)
  }
  for (const [a, b, c] of tris) idx.push(base + a, base + c, base + b)
  let g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g = g.toNonIndexed()
  g.computeVertexNormals()
  // keep crisp edges on the bottom but smooth walls: smooth by merging only wall verts
  g = mergeVertices(g, 1e-5)
  g.computeVertexNormals()
  return { geom: g, xs, ws, thick, top }
}

function fixWinding(g, outwardFn) {
  // flip the whole geometry if most normals point inward
  g.computeVertexNormals()
  const pos = g.attributes.position, nor = g.attributes.normal
  let score = 0
  for (let i = 0; i < pos.count; i += 7) {
    const o = outwardFn(pos.getX(i), pos.getY(i), pos.getZ(i))
    score += nor.getX(i) * o.x + nor.getY(i) * o.y + nor.getZ(i) * o.z
  }
  if (score < 0) {
    const idx = g.index.array
    for (let i = 0; i < idx.length; i += 3) {
      const tmp = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp
    }
    g.computeVertexNormals()
  }
  return g
}

function buildAir(sole, cfg) {
  // a lens-shaped clear window on each side of the heel
  const parts = []
  const cols = 28, rows = 12
  for (const side of [1, -1]) {
    const g = gridGeometry(cols, rows, (i, j) => {
      let a = (i / cols) * 2 - 1, b = (j / rows) * 2 - 1
      // square -> squircle
      const rs = Math.max(Math.abs(a), Math.abs(b))
      const len = Math.hypot(a, b)
      if (len > 0) {
        const dx = a / len, dy = b / len
        const nn = 5
        const rb = Math.pow(Math.pow(Math.abs(dx), nn) + Math.pow(Math.abs(dy), nn), -1 / nn)
        a = dx * rs * rb; b = dy * rs * rb
      }
      const t = lerp(0.075, 0.33, (a + 1) / 2)
      const th = sole.thick(t)
      const y = sole.top - th * lerp(0.78, 0.22, (b + 1) / 2)
      const bulge = 0.006 + 0.018 * (1 - Math.pow(rs, 4))
      const w = sole.ws(t) + 0.004 + bulge
      return { p: new THREE.Vector3(sole.xs(t), y, side * w), uv: [(a + 1) / 2, (b + 1) / 2] }
    }, { flip: side > 0 })
    parts.push(g)
  }
  const g = mergeGeometries(parts)
  g.computeVertexNormals()
  return fixWinding(g, (x, y, z) => new THREE.Vector3(0, 0, Math.sign(z)))
}

function buildTongue(S, cfg) {
  const tTop = cfg.tc - 0.075
  const tBot = cfg.tf + 0.04
  const cols = 48, rows = 18
  const throatSlope = (S.top(cfg.tc) - S.top(cfg.tc + 0.02)) / 0.02
  const centreY = (t) => {
    if (t >= cfg.tc) return S.top(t) - 0.015
    return S.top(cfg.tc) - 0.015 + throatSlope * (cfg.tc - t) * 0.9
  }
  const halfW = (t) => (cfg.throat + 0.075) * (1 - 0.5 * smooth(cfg.tf - 0.05, tBot, t)) * (1 - 0.25 * smooth(tTop + 0.05, tTop, t))
  const surf = (t, r, off) => {
    const hw = halfW(t)
    const z = r * hw
    const y = centreY(t) - 0.09 * r * r * hw * 4 - off
    // round the top end of the tongue
    const endT = tTop + 0.03 * (1 - Math.sqrt(Math.max(0, 1 - r * r)))
    return new THREE.Vector3(S.x(Math.max(t, endT)), y, z)
  }
  const topG = gridGeometry(cols, rows, (i, j) => {
    const t = lerp(tTop, tBot, i / cols)
    const r = (j / rows) * 2 - 1
    return { p: surf(t, r, 0), uv: [t * L, r * 0.3] }
  })
  const botG = gridGeometry(cols, rows, (i, j) => {
    const t = lerp(tTop, tBot, i / cols)
    const r = (j / rows) * 2 - 1
    return { p: surf(t, r * 0.97, 0.045), uv: [t * L, r * 0.3] }
  }, { flip: true })
  // edge band around the border
  const border = []
  for (let i = 0; i <= cols; i++) border.push([i / cols, -1])
  for (let j = 1; j <= rows; j++) border.push([1, (j / rows) * 2 - 1])
  for (let i = cols - 1; i >= 0; i--) border.push([i / cols, 1])
  for (let j = rows - 1; j >= 1; j--) border.push([0, (j / rows) * 2 - 1])
  const edge = gridGeometry(border.length, 1, (i, j) => {
    const [u, r] = border[i % border.length]
    const t = lerp(tTop, tBot, u)
    return { p: j === 0 ? surf(t, r, 0) : surf(t, r * 0.97, 0.045), uv: [t * L, j * 0.05] }
  })
  edge.computeVertexNormals()
  const merged = mergeGeometries([fixWinding(topG, () => new THREE.Vector3(0, 1, 0)), fixWinding(botG, () => new THREE.Vector3(0, -1, 0)), edge])
  merged.computeVertexNormals()

  // label patch on the tongue
  const lr = 10, lc = 12
  const lt0 = tTop + 0.035, lt1 = tTop + 0.135
  const label = gridGeometry(lc, lr, (i, j) => {
    const t = lerp(lt0, lt1, i / lc)
    const r = lerp(-0.42, 0.42, j / lr)
    const p = surf(t, r, -0.006)
    // u along width (lateral -> medial reads left to right from the front)
    return { p, uv: [j / lr, 1 - i / lc] }
  })
  fixWinding(label, () => new THREE.Vector3(0, 1, 0))
  return { tongue: merged, label, centreY, halfW, tTop, tBot }
}

function buildLaces(S, cfg, tongue) {
  const n = cfg.eyelets
  const t0 = cfg.tc + 0.035, t1 = cfg.tf - 0.025
  const eye = []
  for (let i = 0; i < n; i++) {
    const t = lerp(t0, t1, i / (n - 1))
    const o = S.opening(t)
    const z = o + 0.05
    const yEdge = S.top(t)
    eye.push({ t, z, y: yEdge + 0.012 })
  }
  const r = 0.021
  const tubes = []
  const P3 = (t, z, y) => new THREE.Vector3(S.x(t), y, z)
  for (let i = 0; i < n - 1; i++) {
    const a = eye[i], b = eye[i + 1]
    for (const s of [1, -1]) {
      const p0 = P3(a.t, s * a.z, a.y)
      const p1 = P3(b.t, -s * b.z, b.y)
      const mid = p0.clone().lerp(p1, 0.5)
      mid.y = Math.max(mid.y, tongue.centreY((a.t + b.t) / 2) + 0.03) + 0.025 * (s > 0 ? 1 : 0.4)
      const curve = new THREE.CatmullRomCurve3([p0, mid, p1])
      tubes.push(new THREE.TubeGeometry(curve, 20, r, 8, false))
    }
  }
  // front bar
  {
    const a = eye[n - 1]
    const p0 = P3(a.t, a.z, a.y), p1 = P3(a.t, -a.z, a.y)
    const mid = p0.clone().lerp(p1, 0.5); mid.y += 0.03
    tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, mid, p1]), 16, r, 8, false))
  }
  // bow loops at the top
  {
    const a = eye[0]
    const c = P3(a.t - 0.01, 0, a.y + 0.05)
    for (const s of [1, -1]) {
      const pts = [
        c.clone(),
        c.clone().add(new THREE.Vector3(-0.05, 0.08, s * 0.14)),
        c.clone().add(new THREE.Vector3(-0.16, 0.1, s * 0.2)),
        c.clone().add(new THREE.Vector3(-0.12, 0.03, s * 0.06)),
        c.clone().add(new THREE.Vector3(0.0, 0.0, 0)),
      ]
      tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 40, r, 8, true))
      const end = [
        c.clone(),
        c.clone().add(new THREE.Vector3(-0.04, -0.06, s * 0.16)),
        c.clone().add(new THREE.Vector3(-0.02, -0.28, s * 0.3)),
        c.clone().add(new THREE.Vector3(0.04, -0.42, s * 0.33)),
      ]
      tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(end), 30, r, 8, false))
    }
  }
  const g = mergeGeometries(tubes.map((tg) => tg.toNonIndexed()))
  g.computeVertexNormals()
  // eyelet rings
  const rings = eye.flatMap(({ t, z, y }) =>
    [1, -1].map((s) => {
      const ring = new THREE.TorusGeometry(0.032, 0.009, 6, 16)
      const n = S.normal(t, S.thetaAt(t, y - 0.03), s)
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.lengthSq() > 0 ? n : new THREE.Vector3(0, 1, 0))
      ring.applyQuaternion(q)
      ring.translate(S.x(t), y - 0.012, s * z)
      return ring.toNonIndexed()
    }),
  )
  return { laces: g, eyelets: mergeGeometries(rings) }
}

function buildHeelTab(S, cfg) {
  const w = 0.28, h = 0.3, rr = 0.07, depth = 0.035
  const yTop = S.top(0.001) + 0.07
  const shape = new THREE.Shape()
  const x0 = -w / 2, y0 = 0
  shape.moveTo(x0 + rr, y0)
  shape.lineTo(x0 + w - rr, y0)
  shape.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + rr)
  shape.lineTo(x0 + w, y0 + h - rr)
  shape.quadraticCurveTo(x0 + w, y0 + h, x0 + w - rr, y0 + h)
  shape.lineTo(x0 + rr, y0 + h)
  shape.quadraticCurveTo(x0, y0 + h, x0, y0 + h - rr)
  shape.lineTo(x0, y0 + rr)
  shape.quadraticCurveTo(x0, y0, x0 + rr, y0)
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 10,
  })
  // normalise cap UVs into 0..1
  const uv = g.attributes.uv, pos = g.attributes.position
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, pos.getY(i) / h)
  // shape coords: x -> z (width), y -> y, extrude z -> -x (out the back)
  const out = new Float32Array(pos.count * 3)
  // find x of heel surface at a given half-width
  const heelX = (hz) => {
    let lo = 0, hi = 0.5
    for (let k = 0; k < 30; k++) {
      const mid = (lo + hi) / 2
      if (S.halfWidth(mid) < hz) lo = mid
      else hi = mid
    }
    return S.x(lo)
  }
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i), sy = pos.getY(i), sz = pos.getZ(i)
    const z = sx
    const y = yTop - h + sy
    const x = heelX(Math.abs(z)) - 0.006 - sz
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z
  }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3))
  // the mapping mirrors the shape, so flip the winding
  flipNonIndexed(g)
  g.computeVertexNormals()
  return g
}

function flipNonIndexed(g) {
  for (const attr of Object.values(g.attributes)) {
    const sz = attr.itemSize, a = attr.array
    for (let i = 0; i < attr.count; i += 3)
      for (let k = 0; k < sz; k++) {
        const tmp = a[(i + 1) * sz + k]
        a[(i + 1) * sz + k] = a[(i + 2) * sz + k]
        a[(i + 2) * sz + k] = tmp
      }
  }
}

// ---------------------------------------------------------------------------
// Swoosh decal, from the Simple Icons path (CC0 path data; the mark itself is
// a Nike, Inc. trademark).
// ---------------------------------------------------------------------------
export const SWOOSH_PATH =
  'M24 7.8L6.442 15.276c-1.456.616-2.679.925-3.668.925-1.12 0-1.933-.392-2.437-1.177-.317-.504-.41-1.143-.28-1.918.13-.775.476-1.6 1.036-2.478.467-.71 1.232-1.643 2.297-2.8a6.122 6.122 0 00-.784 1.848c-.28 1.195-.028 2.072.756 2.632.373.261.886.392 1.54.392.522 0 1.11-.084 1.764-.252L24 7.8z'

function swooshOutline() {
  const pts = []
  let cur = new THREE.Vector2()
  svgpath(SWOOSH_PATH).abs().unarc().unshort().iterate((seg) => {
    const [cmd, ...a] = seg
    if (cmd === 'M') { cur = new THREE.Vector2(a[0], a[1]); pts.push(cur.clone()) }
    else if (cmd === 'L') {
      const nxt = new THREE.Vector2(a[0], a[1])
      const steps = Math.max(1, Math.ceil(cur.distanceTo(nxt) / 0.6))
      for (let i = 1; i <= steps; i++) pts.push(cur.clone().lerp(nxt, i / steps))
      cur = nxt
    } else if (cmd === 'H') { const nxt = new THREE.Vector2(a[0], cur.y); pts.push(nxt.clone()); cur = nxt }
    else if (cmd === 'V') { const nxt = new THREE.Vector2(cur.x, a[0]); pts.push(nxt.clone()); cur = nxt }
    else if (cmd === 'C') {
      const c = new THREE.CubicBezierCurve(cur.clone(), new THREE.Vector2(a[0], a[1]), new THREE.Vector2(a[2], a[3]), new THREE.Vector2(a[4], a[5]))
      for (const p of c.getPoints(8).slice(1)) pts.push(p)
      cur = new THREE.Vector2(a[4], a[5])
    } else if (cmd === 'Q') {
      const c = new THREE.QuadraticBezierCurve(cur.clone(), new THREE.Vector2(a[0], a[1]), new THREE.Vector2(a[2], a[3]))
      for (const p of c.getPoints(6).slice(1)) pts.push(p)
      cur = new THREE.Vector2(a[2], a[3])
    }
  })
  // drop duplicates
  const out = []
  for (const p of pts) if (!out.length || out[out.length - 1].distanceTo(p) > 1e-4) out.push(p)
  if (out[0].distanceTo(out[out.length - 1]) < 1e-4) out.pop()
  return out
}

function buildSwoosh(S, cfg) {
  const outline = swooshOutline()
  // svg x 0..24 (hook .. tip), svg y 7.8 (top) .. 16.2 (bottom)
  const [hx, hy] = cfg.swoosh.hook, [tx, ty] = cfg.swoosh.tip
  const map2 = (p) => {
    const u = p.x / 24
    const v = (16.2 - p.y) / (16.2 - 7.8)
    return new THREE.Vector2(lerp(hx, tx, u), lerp(hy, ty, v))
  }
  const flat = outline.map(map2)
  if (THREE.ShapeUtils.isClockWise(flat)) flat.reverse()
  const tris = THREE.ShapeUtils.triangulateShape(flat, [])
  const pos = [], uv = []
  for (const p of flat) { pos.push(p.x, p.y, 0); uv.push(p.x, p.y) }
  let g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(tris.flat())
  g = g.toNonIndexed()
  const tess = new TessellateModifier(0.05, 8)
  g = tess.modify(g)
  g = mergeVertices(g, 1e-6)

  const project = (geom, side, off) => {
    const p = geom.attributes.position
    for (let i = 0; i < p.count; i++) {
      const sx = p.getX(i), sy = p.getY(i)
      const t = S.tAt(sx)
      const th = S.thetaAt(t, sy)
      const q = S.point(t, th, side)
      const n = S.normal(t, th, side)
      q.addScaledVector(n, off)
      p.setXYZ(i, q.x, q.y, q.z)
    }
    return geom
  }
  const sides = []
  for (const side of [1, -1]) {
    const face = project(g.clone(), side, 0.009)
    if (side < 0) {
      const ia = face.index.array
      for (let i = 0; i < ia.length; i += 3) { const tmp = ia[i + 1]; ia[i + 1] = ia[i + 2]; ia[i + 2] = tmp }
    }
    fixWinding(face, (x, y, z) => new THREE.Vector3(0, 0, side))
    // edge wall
    const n = flat.length
    const wall = gridGeometry(n, 1, (i, j) => {
      const p = flat[i % n]
      const t = S.tAt(p.x)
      const th = S.thetaAt(t, p.y)
      const q = S.point(t, th, side).addScaledVector(S.normal(t, th, side), j === 0 ? 0.0015 : 0.009)
      return { p: q, uv: [p.x, p.y] }
    })
    // walls want crisp shading: no merging
    const w2 = wall.toNonIndexed()
    w2.computeVertexNormals()
    // orient outward from the swoosh's centre
    const c = new THREE.Vector3()
    face.computeBoundingBox(); face.boundingBox.getCenter(c)
    const wp = w2.attributes.position, wn = w2.attributes.normal
    let score = 0
    for (let i = 0; i < wp.count; i++) {
      score += (wp.getX(i) - c.x) * wn.getX(i) + (wp.getY(i) - c.y) * wn.getY(i)
    }
    if (score < 0) {
      for (let i = 0; i < wp.count; i += 3) {
        for (const attr of [wp, w2.attributes.uv]) {
          const sz = attr.itemSize
          for (let k = 0; k < sz; k++) {
            const a = attr.array[(i + 1) * sz + k]
            attr.array[(i + 1) * sz + k] = attr.array[(i + 2) * sz + k]
            attr.array[(i + 2) * sz + k] = a
          }
        }
      }
      w2.computeVertexNormals()
    }
    sides.push(face.toNonIndexed(), w2)
  }
  const out = mergeGeometries(sides)
  return out
}

// ---------------------------------------------------------------------------
export function buildShoe(kind) {
  const cfg = SILHOUETTES[kind]
  const S = makeShape(cfg)
  const upper = buildUpper(S)
  const lining = buildLining(S, upper)
  const sole = buildSole(S, cfg)
  const tongue = buildTongue(S, cfg)
  const laces = buildLaces(S, cfg, tongue)
  const heelTab = buildHeelTab(S, cfg)
  const swoosh = buildSwoosh(S, cfg)
  fixWinding(sole.geom, (x, y, z) => new THREE.Vector3(x * 0.2, y < -0.05 ? -1 : 0, z))

  const parts = {
    upper,
    swoosh,
    sole: sole.geom,
    laces: mergeGeometries([laces.laces, laces.eyelets]),
    tongue: tongue.tongue,
    tongueLabel: tongue.label,
    heelTab,
    lining,
  }
  if (cfg.air) parts.air = buildAir(sole, cfg)

  // global toe spring + centre the shoe
  const spring = (x) => {
    const t = (x + L / 2) / L
    return cfg.spring * Math.pow(smooth(0.68, 1.04, t), 2) + 0.04 * Math.pow(smooth(0.1, -0.04, t), 2)
  }
  const box = new THREE.Box3()
  for (const g of Object.values(parts)) {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + spring(p.getX(i)))
    g.computeVertexNormals()
    g.computeBoundingBox()
    box.union(g.boundingBox)
  }
  const c = new THREE.Vector3(); box.getCenter(c)
  for (const g of Object.values(parts)) {
    g.translate(-c.x, -c.y, -c.z)
    g.computeBoundingBox()
  }
  return parts
}
