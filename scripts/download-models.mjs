// Downloads the CC-BY source models from Sketchfab into models-src/.
// Needs a Sketchfab API token: SKETCHFAB_TOKEN=... node scripts/download-models.mjs
// (In the cloud environment the token is injected by the network proxy, so any
// placeholder value works.)
import { mkdirSync, writeFileSync } from 'node:fs'

export const SOURCES = {
  af1: { uid: 'dc13b616608342909c798d57a313798f', file: 'af1lox.glb', title: 'Nike Air force 1', author: 'freemen (lox148822847)', url: 'https://sketchfab.com/3d-models/nike-air-force-1-dc13b616608342909c798d57a313798f' },
  am90: { uid: 'd488199cd7e540cf9e99cff339af540d', title: 'Air Max 90', author: 'offshoreclipping', url: 'https://sketchfab.com/3d-models/air-max-90-d488199cd7e540cf9e99cff339af540d' },
  aj1: { uid: 'a4b434181fbb48008ad460722fd53725', title: 'Air Jordan 1', author: 'makoto (lu87813)', url: 'https://sketchfab.com/3d-models/air-jordan-1-a4b434181fbb48008ad460722fd53725' },
}

const token = process.env.SKETCHFAB_TOKEN || 'proxy-injected'
const out = new URL('../models-src/', import.meta.url).pathname
mkdirSync(out, { recursive: true })
for (const [id, s] of Object.entries(SOURCES)) {
  const res = await fetch(`https://api.sketchfab.com/v3/models/${s.uid}/download`, { headers: { Authorization: `Token ${token}` } })
  if (!res.ok) throw new Error(`${id}: ${res.status} ${await res.text()}`)
  const { glb } = await res.json()
  const bin = Buffer.from(await (await fetch(glb.url)).arrayBuffer())
  writeFileSync(out + (s.file || id + '.glb'), bin)
  console.log(id, bin.length, 'bytes')
}
