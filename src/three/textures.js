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
  t.anisotropy = 4
  t.colorSpace = THREE.NoColorSpace
  return t
}

// Draws with wrap-around so the tile is seamless.
function wrapDraw(size, draw) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(dx, dy)
}

function grain(size = 512) {
  const c = canvas(size), g = c.getContext('2d'), r = rng(7)
  g.fillStyle = '#d8d8d8'
  g.fillRect(0, 0, size, size)
  for (let i = 0; i < 2600; i++) {
    const x = r() * size, y = r() * size, rad = 3 + r() * 7
    const v = 150 + r() * 90
    wrapDraw(size, (dx, dy) => {
      const grd = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad)
      grd.addColorStop(0, `rgba(${v},${v},${v},0.55)`)
      grd.addColorStop(1, `rgba(${v},${v},${v},0)`)
      g.fillStyle = grd
      g.beginPath()
      g.arc(x + dx, y + dy, rad, 0, Math.PI * 2)
      g.fill()
    })
  }
  // fine crease lines
  g.strokeStyle = 'rgba(90,90,90,0.25)'
  g.lineWidth = 1
  for (let i = 0; i < 220; i++) {
    const x = r() * size, y = r() * size, a = r() * Math.PI, l = 6 + r() * 14
    wrapDraw(size, (dx, dy) => {
      g.beginPath()
      g.moveTo(x + dx, y + dy)
      g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l)
      g.stroke()
    })
  }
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
    grain: toTexture(grain(), 3),
    suede: toTexture(suede(), 6),
    mesh: toTexture(mesh(), 7),
    weave: toTexture(weave(), 6),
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

export function makeLabel() {
  const c = canvas(256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return {
    tex,
    draw(bg, ink) {
      const g = c.getContext('2d')
      g.fillStyle = bg
      g.fillRect(0, 0, 256, 256)
      g.strokeStyle = ink
      g.globalAlpha = 0.35
      g.lineWidth = 3
      g.setLineDash([6, 6])
      g.strokeRect(14, 14, 228, 228)
      g.setLineDash([])
      g.globalAlpha = 1
      drawSwoosh(g, 38, 92, 180, ink)
      g.fillStyle = ink
      g.font = '700 30px Anton, Impact, sans-serif'
      g.textAlign = 'center'
      g.fillText('BY YOU', 128, 210)
      tex.needsUpdate = true
    },
  }
}

export function makeHeelPrint() {
  const c = canvas(256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return {
    tex,
    draw(bg, ink, text) {
      const g = c.getContext('2d')
      g.fillStyle = bg
      g.fillRect(0, 0, 256, 256)
      // stitching
      g.strokeStyle = ink
      g.globalAlpha = 0.3
      g.lineWidth = 3
      g.setLineDash([7, 6])
      g.strokeRect(22, 22, 212, 212)
      g.setLineDash([])
      g.globalAlpha = 1
      if (text) {
        g.fillStyle = ink
        const size = text.length <= 3 ? 92 : text.length <= 4 ? 74 : 58
        g.font = `400 ${size}px Anton, Impact, sans-serif`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(text, 128, 120, 200)
      } else {
        drawSwoosh(g, 58, 112, 140, ink)
      }
      tex.needsUpdate = true
    },
  }
}
