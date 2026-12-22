import * as THREE from 'three'
import { SWOOSH_PATH } from '../data.js'

// Small seeded RNG so textures look the same on every load.
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvas(size) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c
}

function toTexture(c, repeat = 1) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  t.colorSpace = THREE.NoColorSpace
  return t
}

// Draws with wrap-around so the tile is seamless.
function wrapDraw(size, draw) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(dx, dy)
}

// Pebbled leather: a jittered cell pattern (distance to the nearest two
// feature points) gives rounded pebbles with fine creases between them, plus
// a little high-frequency noise for the skin. Seamless.
function grain(size = 1024) {
  const c = canvas(size), g = c.getContext('2d'), r = rng(7)
  const n = 44, cell = size / n
  const pts = new Float32Array(n * n * 2)
  for (let i = 0; i < n * n; i++) { pts[i * 2] = r(); pts[i * 2 + 1] = r() }
  const img = g.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell)
      let f1 = 9, f2 = 9
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const gx = (cx + i + n) % n, gy = (cy + j + n) % n, k = (gy * n + gx) * 2
        const px = (cx + i + pts[k]) * cell, py = (cy + j + pts[k + 1]) * cell
        const d = Math.hypot(px - x, py - y) / cell
        if (d < f1) { f2 = f1; f1 = d } else if (d < f2) f2 = d
      }
      // pebble dome, a crease where two cells meet, fine skin noise
      const edge = Math.min(1, (f2 - f1) * 2.2)
      const v = 0.35 + 0.5 * Math.sqrt(edge) - 0.18 * f1 + (r() - 0.5) * 0.08
      const o = (y * size + x) * 4
      img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.max(0, Math.min(255, v * 255))
      img.data[o + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

function suede(size = 256) {
  const c = canvas(size), g = c.getContext('2d'), r = rng(11)
  const img = g.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const v = 170 + r() * 70
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  return c
}

function mesh(size = 256) {
  const c = canvas(size), g = c.getContext('2d')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, size, size)
  const n = 8, step = size / n
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = i * step + (j % 2 ? step / 2 : 0), y = j * step * 0.98
      const grd = g.createRadialGradient(x, y, 0, x, y, step * 0.42)
      grd.addColorStop(0, '#202020')
      grd.addColorStop(0.75, '#5a5a5a')
      grd.addColorStop(1, '#ffffff')
      g.fillStyle = grd
      wrapDraw(size, (dx, dy) => {
        g.beginPath()
        g.ellipse(x + dx, y + dy, step * 0.4, step * 0.33, 0, 0, Math.PI * 2)
        g.fill()
      })
    }
  return c
}

function weave(size = 256) {
  const c = canvas(size), g = c.getContext('2d'), r = rng(3)
  g.fillStyle = '#808080'
  g.fillRect(0, 0, size, size)
  const n = 32, step = size / n
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const over = (i + j) % 2 === 0
      const x = i * step, y = j * step
      const grd = over ? g.createLinearGradient(x, y, x, y + step) : g.createLinearGradient(x, y, x + step, y)
      const hi = 210 + r() * 40
      grd.addColorStop(0, '#6a6a6a')
      grd.addColorStop(0.5, `rgb(${hi},${hi},${hi})`)
      grd.addColorStop(1, '#6a6a6a')
      g.fillStyle = grd
      g.fillRect(x + 0.5, y + 0.5, step - 1, step - 1)
    }
  return c
}

function flat(size = 4) {
  const c = canvas(size), g = c.getContext('2d')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, size, size)
  return c
}

let cache
export function getTextures() {
  if (cache) return cache
  cache = {
    grain: toTexture(grain(), 1),
    suede: toTexture(suede(), 1),
    mesh: toTexture(mesh(), 1),
    weave: toTexture(weave(), 1),
    flat: toTexture(flat(), 1),
  }
  return cache
}

// ---------------------------------------------------------------------------
// Printed details: heel tab text and tongue label (with the Swoosh)
// ---------------------------------------------------------------------------
const swooshPath2D = typeof Path2D !== 'undefined' ? new Path2D(SWOOSH_PATH) : null

export function drawSwoosh(g, x, y, w, color) {
  // the path box is 24 x ~8.4 starting at y 7.8
  const s = w / 24
  g.save()
  g.translate(x, y - 7.8 * s)
  g.scale(s, s)
  g.fillStyle = color
  g.fill(swooshPath2D)
  g.restore()
}

// Transparent canvas with the heel text, projected as a decal.
export function makeHeelText() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return {
    tex,
    draw(ink, text) {
      const g = c.getContext('2d')
      g.clearRect(0, 0, 512, 256)
      if (text) {
        g.fillStyle = ink
        g.font = '400 150px Anton, Impact, sans-serif'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(text, 256, 132, 470)
      }
      tex.needsUpdate = true
    },
  }
}
