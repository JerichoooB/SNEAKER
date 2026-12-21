import { SWOOSH_PATH, colorName, luminance } from './data.js'

// Adds a small caption to the saved PNG.
export function drawBrand(canvas, model, design) {
  const g = canvas.getContext('2d')
  const W = canvas.width, H = canvas.height
  g.save()
  // swoosh
  const s = 3.4
  g.translate(64, 70 - 7.8 * s)
  g.scale(s, s)
  g.fillStyle = '#111111'
  g.fill(new Path2D(SWOOSH_PATH))
  g.restore()
  g.fillStyle = '#111111'
  g.font = '400 64px Anton, Impact, sans-serif'
  g.textBaseline = 'alphabetic'
  g.fillText(model.name.toUpperCase(), 64, 170)
  g.font = '500 24px Inter, Helvetica, Arial, sans-serif'
  g.fillStyle = '#555555'
  const desc = `${colorName('upper', design.colors.upper)} / ${colorName('swoosh', design.colors.swoosh)} / ${colorName('sole', design.colors.sole)}`
  g.fillText(desc, 66, 210)
  // colour dots
  let x = 66
  for (const hex of Object.values(design.colors)) {
    g.beginPath()
    g.arc(x + 12, 250, 12, 0, Math.PI * 2)
    g.fillStyle = hex
    g.fill()
    if (luminance(hex) > 0.8) {
      g.strokeStyle = '#cccccc'
      g.stroke()
    }
    x += 34
  }
  g.font = '500 18px Inter, Helvetica, Arial, sans-serif'
  g.fillStyle = '#777777'
  g.textAlign = 'right'
  g.fillText('Concept project. Not affiliated with or endorsed by Nike, Inc.', W - 48, H - 40)
  return canvas
}
