// Design data shared by the UI and the 3D scene. No three.js here, so the UI
// chunk stays small.

export const SWOOSH_PATH =
  'M24 7.8L6.442 15.276c-1.456.616-2.679.925-3.668.925-1.12 0-1.933-.392-2.437-1.177-.317-.504-.41-1.143-.28-1.918.13-.775.476-1.6 1.036-2.478.467-.71 1.232-1.643 2.297-2.8a6.122 6.122 0 00-.784 1.848c-.28 1.195-.028 2.072.756 2.632.373.261.886.392 1.54.392.522 0 1.11-.084 1.764-.252L24 7.8z'

export const MODELS = [
  {
    id: 'af1',
    name: 'Air Force 1 Low',
    kicker: 'Low-top court classic',
    price: 115,
    file: '/models/af1.glb',
    thumb: '/thumbs/af1.webp',
  },
  {
    id: 'am90',
    name: 'Air Max 90',
    kicker: 'Visible Air running icon',
    price: 140,
    file: '/models/am90.glb',
    thumb: '/thumbs/am90.webp',
  },
  {
    id: 'aj1',
    name: 'Air Jordan 1 High',
    kicker: 'High-top basketball legend',
    price: 180,
    file: '/models/aj1.glb',
    thumb: '/thumbs/aj1.webp',
  },
]

// Order matters: it is the order used in the share URL.
export const PARTS = [
  { id: 'upper', label: 'Upper / Toe Box', short: 'Upper', material: true },
  { id: 'swoosh', label: 'Swoosh', short: 'Swoosh', material: true },
  { id: 'overlay', label: 'Overlays', short: 'Overlays', only: ['af1', 'am90', 'aj1'] },
  { id: 'sole', label: 'Sole / Midsole', short: 'Sole' },
  { id: 'laces', label: 'Laces', short: 'Laces' },
  { id: 'tongue', label: 'Tongue', short: 'Tongue' },
  { id: 'heelTab', label: 'Heel Tab', short: 'Heel' },
  { id: 'lining', label: 'Lining', short: 'Lining' },
  { id: 'air', label: 'Air Unit', short: 'Air', only: ['am90'] },
]

export const partsFor = (modelId) => PARTS.filter((p) => !p.only || p.only.includes(modelId))

const C = (name, hex) => ({ name, hex })
const CORE = [
  C('White', '#f4f4f2'),
  C('Black', '#141414'),
  C('Sail', '#ebe3d1'),
  C('Photon Dust', '#d9d8d3'),
  C('Wolf Grey', '#9d9fa3'),
  C('University Red', '#c8102e'),
  C('Volt', '#d4f53c'),
  C('Royal Blue', '#1f4fb4'),
  C('Midnight Navy', '#1c2442'),
  C('Pine Green', '#1f5a3e'),
  C('University Gold', '#f2a81d'),
  C('Hyper Pink', '#f45b9c'),
]
const SOLE = [
  C('White', '#f4f4f2'),
  C('Sail', '#ebe3d1'),
  C('Black', '#141414'),
  C('Gum Light Brown', '#b9824a'),
  C('Photon Dust', '#d9d8d3'),
  C('Wolf Grey', '#9d9fa3'),
  C('University Red', '#c8102e'),
  C('Volt', '#d4f53c'),
  C('Royal Blue', '#1f4fb4'),
  C('Total Orange', '#ff6a1f'),
  C('Midnight Navy', '#1c2442'),
  C('Light Bone', '#e2d8c0'),
]
const AIR = [
  C('Clear', '#e9eef2'),
  C('Smoke', '#6b7178'),
  C('University Red', '#e0263f'),
  C('Volt', '#d4f53c'),
  C('Royal Blue', '#3a6fe0'),
  C('Hyper Pink', '#f45b9c'),
  C('Total Orange', '#ff6a1f'),
  C('University Gold', '#f2b42d'),
  C('Aqua', '#3fd0d4'),
  C('Black', '#141414'),
]
export const SWATCHES = { sole: SOLE, air: AIR }
export const swatchesFor = (part) => SWATCHES[part] || CORE

export const colorName = (part, hex) => {
  const h = hex.toLowerCase()
  const found = [...swatchesFor(part), ...CORE].find((s) => s.hex === h)
  return found ? found.name : 'Custom ' + h.toUpperCase()
}

export const MATERIALS = [
  { id: 'leather', label: 'Leather', price: 0 },
  { id: 'suede', label: 'Suede', price: 10 },
  { id: 'mesh', label: 'Mesh', price: 0 },
  { id: 'canvas', label: 'Canvas', price: -10 },
  { id: 'patent', label: 'Patent', price: 15 },
]

export const DEFAULT_DESIGN = {
  model: 'af1',
  colors: {
    upper: '#f4f4f2',
    swoosh: '#141414',
    overlay: '#f4f4f2',
    sole: '#f4f4f2',
    laces: '#f4f4f2',
    tongue: '#f4f4f2',
    heelTab: '#141414',
    lining: '#f4f4f2',
    air: '#e9eef2',
  },
  materials: { upper: 'leather', swoosh: 'leather' },
  text: '',
}

export const PRESETS = [
  {
    id: 'triple-white',
    name: 'Triple White',
    colors: { upper: '#f4f4f2', swoosh: '#f4f4f2', overlay: '#f4f4f2', sole: '#f4f4f2', laces: '#f4f4f2', tongue: '#f4f4f2', heelTab: '#f4f4f2', lining: '#f4f4f2', air: '#e9eef2' },
    materials: { upper: 'leather', swoosh: 'leather' },
  },
  {
    id: 'bred',
    name: 'Bred',
    colors: { upper: '#141414', swoosh: '#c8102e', overlay: '#c8102e', sole: '#f4f4f2', laces: '#141414', tongue: '#141414', heelTab: '#c8102e', lining: '#c8102e', air: '#e0263f' },
    materials: { upper: 'leather', swoosh: 'patent' },
  },
  {
    id: 'panda',
    name: 'Panda',
    colors: { upper: '#f4f4f2', swoosh: '#141414', overlay: '#141414', sole: '#f4f4f2', laces: '#f4f4f2', tongue: '#141414', heelTab: '#141414', lining: '#f4f4f2', air: '#e9eef2' },
    materials: { upper: 'leather', swoosh: 'leather' },
  },
  {
    id: 'volt-rush',
    name: 'Volt Rush',
    colors: { upper: '#141414', swoosh: '#d4f53c', overlay: '#141414', sole: '#f4f4f2', laces: '#d4f53c', tongue: '#141414', heelTab: '#d4f53c', lining: '#d4f53c', air: '#d4f53c' },
    materials: { upper: 'mesh', swoosh: 'suede' },
  },
]

export const price = (d) => {
  const model = MODELS.find((m) => m.id === d.model) || MODELS[0]
  let p = model.price
  for (const part of ['upper', 'swoosh']) {
    const m = MATERIALS.find((x) => x.id === d.materials[part])
    if (m) p += part === 'upper' ? m.price : Math.round(m.price / 2)
  }
  if (d.text.trim()) p += 10
  const custom = Object.entries(d.colors).filter(([part, hex]) => !swatchesFor(part).some((s) => s.hex === hex))
  if (custom.length) p += 5
  return p
}

// ---------------------------------------------------------------------------
// URL encoding: ?d=<model>.<8 colours as hex>.<upper mat><swoosh mat>.<text>
// e.g. ?d=f.f4f4f2141414....ll.MAX
// ---------------------------------------------------------------------------
// 'm' was the Air Max 1; old links now open the Air Max 90
const MODEL_CODES = { af1: 'f', am90: 'm', aj1: 'j' }
const MAT_CODES = { leather: 'l', suede: 's', mesh: 'm', canvas: 'c', patent: 'p' }
const invert = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]))

export const sanitizeText = (t) =>
  (t || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 .!#&'*+\-]/g, '')
    .slice(0, 6)

export function encodeDesign(d) {
  const cols = PARTS.map((p) => (d.colors[p.id] || '#000000').slice(1)).join('')
  const mats = MAT_CODES[d.materials.upper] + MAT_CODES[d.materials.swoosh]
  const txt = encodeURIComponent(sanitizeText(d.text)).replace(/%20/g, '_')
  return [MODEL_CODES[d.model], cols, mats, txt].join('.')
}

export function decodeDesign(s) {
  try {
    if (!s) return null
    const [m, cols, mats, txt = ''] = s.split('.')
    const model = invert(MODEL_CODES)[m]
    if (!model || !/^[0-9a-f]+$/i.test(cols) || cols.length !== PARTS.length * 6) return null
    const colors = {}
    PARTS.forEach((p, i) => (colors[p.id] = '#' + cols.slice(i * 6, i * 6 + 6).toLowerCase()))
    const mi = invert(MAT_CODES)
    const materials = { upper: mi[mats?.[0]] || 'leather', swoosh: mi[mats?.[1]] || 'leather' }
    const text = sanitizeText(decodeURIComponent(txt.replace(/_/g, '%20')))
    return { model, colors, materials, text }
  } catch {
    return null
  }
}

export function randomDesign(model) {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
  // a small palette keeps random designs looking intentional
  const base = pick([C('White', '#f4f4f2'), C('Black', '#141414'), C('Sail', '#ebe3d1'), C('Photon Dust', '#d9d8d3'), ...CORE.slice(4)])
  const accent = pick(CORE.filter((c) => c.hex !== base.hex))
  const neutral = pick([CORE[0], CORE[1], CORE[2]].filter((c) => c.hex !== base.hex))
  const choose = () => pick([base, accent, neutral, accent]).hex
  const colors = {
    upper: base.hex,
    swoosh: accent.hex,
    overlay: pick([accent.hex, neutral.hex, base.hex]),
    sole: pick([CORE[0].hex, CORE[2].hex, '#b9824a', neutral.hex, CORE[1].hex]),
    laces: choose(),
    tongue: pick([base.hex, neutral.hex]),
    heelTab: pick([accent.hex, neutral.hex]),
    lining: choose(),
    air: pick(AIR).hex,
  }
  const materials = { upper: pick(MATERIALS).id, swoosh: pick(MATERIALS).id }
  return { model, colors, materials }
}

// Relative luminance, used to pick readable ink colours.
export function luminance(hex) {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    v /= 255
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

export function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16)
  const ch = (p, s) => (p >> s) & 255
  const c = [16, 8, 0].map((s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t))
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')
}

export const PART_VIEWS = {
  // azimuth (rad, 0 = lateral side, +PI/2 = toe), polar (rad from top), zoom factor
  overview: { az: 0.42, polar: 1.3, zoom: 1 },
  upper: { az: 0.75, polar: 1.15, zoom: 0.85 },
  swoosh: { az: 0.0, polar: 1.38, zoom: 0.82 },
  overlay: { az: 0.55, polar: 1.2, zoom: 0.85 },
  sole: { az: 0.3, polar: 1.62, zoom: 0.85 },
  laces: { az: 0.9, polar: 0.62, zoom: 0.78 },
  tongue: { az: 1.15, polar: 0.85, zoom: 0.8 },
  heelTab: { az: -1.95, polar: 1.3, zoom: 0.7 },
  lining: { az: -2.0, polar: 0.6, zoom: 0.8 },
  air: { az: -0.6, polar: 1.5, zoom: 0.72 },
}
