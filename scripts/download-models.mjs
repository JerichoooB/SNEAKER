// Downloads the CC-BY source models from Sketchfab into models-src/.
// Needs a Sketchfab API token: SKETCHFAB_TOKEN=... node scripts/download-models.mjs
// (In the cloud environment the token is injected by the network proxy, so any
// placeholder value works.)
import { mkdirSync, writeFileSync } from 'node:fs'

export const SOURCES = {
  af1: { uid: 'b580fb8a337e4609807185f1fab2f305', title: 'Nike Air Force 1', author: 'misterdude', url: 'https://sketchfab.com/3d-models/nike-air-force-1-b580fb8a337e4609807185f1fab2f305' },
  am1: { uid: '91c9af4fcc4a415583ad93c791601094', title: 'Nike Air Max 1 Low Poly', author: 'caseybrandonmcbride', url: 'https://sketchfab.com/3d-models/nike-air-max-1-low-poly-91c9af4fcc4a415583ad93c791601094' },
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
  writeFileSync(out + id + '.glb', bin)
  console.log(id, bin.length, 'bytes')
}
