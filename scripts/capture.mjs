// Renders the static images the site ships with, from the real 3D scene:
//   public/thumbs/<model>.webp  model switcher thumbnails (4:3, transparent)
//   public/poster.webp          first-paint still of the default shoe (square)
//   public/og.png               Open Graph / social preview (1200x630)
//
// Usage: npm run build && npm run capture
// It serves dist/ with Vite's preview server and drives headless Chromium
// (Playwright) through the app's capture mode: ?capture=<model>&view=<part>.
import { writeFileSync, mkdirSync } from 'node:fs'
import { preview } from 'vite'
import { createRequire } from 'node:module'
import sharp from 'sharp'
import { MODELS, PRESETS, DEFAULT_DESIGN, encodeDesign, SWOOSH_PATH } from '../src/data.js'

// Playwright is not a project dependency (it is large); use a global install
// or `npm i -D playwright && npx playwright install chromium`.
const { chromium } = createRequire(import.meta.url)('playwright')

const PUBLIC = new URL('../public/', import.meta.url).pathname
mkdirSync(PUBLIC + 'thumbs', { recursive: true })

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'warn' })
const base = 'http://localhost:4179/'
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })

async function shot({ model, view = 'overview', design, width, height }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 })
  page.on('pageerror', (e) => console.error('pageerror', e.message))
  const d = design ? '&d=' + encodeDesign(design) : ''
  await page.goto(`${base}?capture=${model}&view=${view}${d}`)
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 90000 })
  await page.waitForTimeout(1500) // let colours, camera and shadows settle
  const png = await page.screenshot({ omitBackground: true })
  await page.close()
  return png
}

try {
  for (const m of MODELS) {
    const png = await shot({ model: m.id, width: 400, height: 300 })
    // crop to the shoe (and its shadow), then fit it into 4:3 with a margin
    const trimmed = await sharp(png).trim({ threshold: 2 }).toBuffer()
    await sharp(trimmed)
      .resize(296, 216, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .extend({ top: 12, bottom: 12, left: 12, right: 12, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 82, alphaQuality: 90 })
      .toFile(`${PUBLIC}thumbs/${m.id}.webp`)
    console.log('thumb', m.id)
  }

  // Same viewport shape as the stage on first paint: a square.
  const poster = await shot({ model: DEFAULT_DESIGN.model, width: 700, height: 700 })
  await sharp(poster).resize(1000, 1000).webp({ quality: 80, alphaQuality: 85 }).toFile(`${PUBLIC}poster.webp`)
  console.log('poster')

  // Social preview: a Bred AF1 on the light studio background with the
  // concept branding. Laid out in the page so it uses the site's fonts.
  const bred = PRESETS.find((p) => p.id === 'bred') || PRESETS[0]
  const shoe = await shot({ model: 'af1', design: { ...DEFAULT_DESIGN, colors: bred.colors, materials: bred.materials, model: 'af1' }, width: 560, height: 560 })
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.goto(base)
  await page.evaluate(() => document.fonts.ready)
  const dataUrl = await page.evaluate(async ({ img, swoosh }) => {
    await Promise.all([document.fonts.load('120px Anton'), document.fonts.load('600 24px "Inter Variable"')])
    const c = document.createElement('canvas')
    c.width = 1200; c.height = 630
    const g = c.getContext('2d')
    const bg = g.createRadialGradient(780, 300, 60, 780, 300, 720)
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#e4e4e2')
    g.fillStyle = bg; g.fillRect(0, 0, 1200, 630)
    const im = new Image()
    im.src = img
    await im.decode()
    g.drawImage(im, 410, -95, 820, 820)
    g.fillStyle = '#111'
    g.save(); g.translate(64, 70); g.scale(4.2, 4.2); g.fill(new Path2D(swoosh)); g.restore()
    g.font = '600 22px "Inter Variable", sans-serif'
    g.fillText('BY YOU  ·  CONCEPT', 64, 210)
    g.font = '112px Anton, Impact, sans-serif'
    g.fillText('JUST', 60, 350); g.fillText('DO IT.', 60, 470)
    g.font = '500 22px "Inter Variable", sans-serif'
    g.fillStyle = '#444'
    g.fillText('Design your own sneaker in 3D', 64, 525)
    g.font = '400 15px "Inter Variable", sans-serif'
    g.fillStyle = '#666'
    g.fillText('Concept project. Not affiliated with or endorsed by Nike, Inc.', 64, 584)
    g.fillText('Nike and the Swoosh are trademarks of Nike, Inc.', 64, 604)
    return c.toDataURL('image/png')
  }, { img: 'data:image/png;base64,' + shoe.toString('base64'), swoosh: SWOOSH_PATH })
  const og = Buffer.from(dataUrl.split(',')[1], 'base64')
  writeFileSync(`${PUBLIC}og.png`, await sharp(og).png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer())
  await page.close()
  console.log('og')
} finally {
  await browser.close()
  await server.close()
}
