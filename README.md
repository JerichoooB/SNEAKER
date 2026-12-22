# Nike By You: 3D sneaker configurator (concept)

A fan-made concept of a Nike By You style configurator. Pick one of three
sneakers, colour every part in 3D, choose materials, print text on the heel
tab and share the design as a link or an image.

> **Concept project. Not affiliated with or endorsed by Nike, Inc. Nike and
> the Swoosh are trademarks of Nike, Inc.** Nothing is for sale: there is no
> cart, checkout, payment or account. Prices are illustrative.

Built with React 19, Vite, three.js and @react-three/fiber, ready to deploy on
Vercel.

## Features

- **Three shoes:** a low-top court shoe (Air Force 1 Low), a runner with a
  visible Air unit (Air Max 90) and a high-top (Air Jordan 1 High). The switcher
  at the top shows 3D-rendered thumbnails and has a Next button.
- **Parts:** upper / toe box, Swoosh, overlays, sole / midsole, laces, tongue,
  heel tab and lining, plus the Air unit on the Air Max 90. Click a part on the
  shoe or pick it from the list. The selected part gets an outline and the
  camera eases to it.
- **Colours:** 10–12 Nike-named swatches per part (sole and Air unit have their
  own sets) plus a custom colour picker. Colours blend smoothly.
- **Materials** for the upper and Swoosh: leather, suede, mesh, canvas and
  patent, each with its own surface detail and sheen.
- **Heel tab text** of up to 6 characters, printed on the back of the shoe.
- **Colourways:** Triple White, Bred, Panda and Volt Rush animate in.
  Randomize, and undo / redo (also Ctrl/⌘+Z and Ctrl/⌘+Shift+Z).
- **Studio look:** environment lighting, a soft floor shadow, a slow idle
  turn and a background that follows the upper's colour. The display-only
  price updates as you go.
- **Sharing:** the whole design lives in the URL (`?d=…`). Share opens the
  phone share sheet or copies the link. Save image downloads a branded PNG.
  Open Graph tags and a preview image are included.
- **Find a store** opens a Google Maps search for "Nike store near me".
- **Phones:** the controls sit in a bottom sheet with the shoe above it. Swipe
  left or right on the shoe to switch models. Rendering is lighter, and it
  pauses when the shoe is off screen or the tab is hidden.
- **Fast first paint:** the page HTML holds a still of the default shoe that
  hands over to the 3D model in the same pose. three.js loads in its own chunk.
- **Accessible:** keyboard-operable controls with visible focus, labelled
  swatches, and less motion when the system asks for reduced motion.

## Controls

| Action | Mouse / touch | Keyboard (stage focused) |
| --- | --- | --- |
| Rotate | Drag | Arrow keys |
| Zoom (clamped) | Scroll / pinch | `+` / `-` |
| Reset view | Double-click | `0` or `Home` |
| Select a part | Click it on the shoe | Tab to the part list |
| Switch shoe | Switcher, Next, or swipe (touch) | Tab to the switcher |
| Undo / redo | Buttons in the panel | Ctrl/⌘+Z, Ctrl/⌘+Shift+Z |

## Run it

Needs Node 20.19+ or 22.12+ (Vite 8).

```bash
npm install
```

```bash
npm run dev
```

Production build and local preview:

```bash
npm run build
```

```bash
npm run preview
```

## Deploy to Vercel

The repo includes `vercel.json` (Vite framework preset, `dist/` output,
long cache headers for models and assets).

1. Push the repo to GitHub and import it at vercel.com/new. The defaults
   work: build `npm run build`, output `dist`.
2. Or deploy from the CLI with `npx vercel` (and `npx vercel --prod`).

Open Graph URLs use Vercel's production domain automatically
(`VERCEL_PROJECT_PRODUCTION_URL`). For a custom domain, set `SITE_URL`
(for example `https://sneakers.example.com`) in the project's environment
variables.

## Models and the asset pipeline

The shipped models in `public/models/` are already processed (meshopt
geometry, JPEG textures, UVs kept; the full source detail is kept, so the Air Force 1 is about 12 MB). Each
model also ships as `<model>.glb.gz`, which the app downloads and unpacks in the
browser (same bytes, about 30% less to transfer). You only need the steps
below to rebuild them.

1. `npm run models:download` downloads the source GLBs from Sketchfab into
   `models-src/` (gitignored). Set `SKETCHFAB_TOKEN` to your Sketchfab API
   token first.
2. `npm run models:prepare` aligns each shoe, splits its meshes into
   configurator parts (from a per-model map of mesh pieces and UV islands in
   `scripts/prepare-models.mjs`), and replaces the original colour textures
   with neutral shading maps. These keep stitching, seams and grain, so any
   colour can go on top. It then compresses the result with gltf-transform.
3. `npm run build && npm run capture` renders the switcher thumbnails
   (`public/thumbs/`), the first-paint still (`public/poster.webp`) and the
   social image (`public/og.png`) from the real 3D scene in headless Chromium.
   It needs Playwright with Chromium. If it isn't installed globally, run
   `npm i -D playwright` and then `npx playwright install chromium`.

`scripts/dev/islands.mjs` and `islands.html` are the tools used to map mesh
pieces and UV islands to parts.

## Credits

3D models, all licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
They were recoloured, split into parts and compressed for this project:

- [Nike Air force 1](https://sketchfab.com/3d-models/nike-air-force-1-dc13b616608342909c798d57a313798f) by freemen (lox148822847)
- [Air Max 90](https://sketchfab.com/3d-models/air-max-90-d488199cd7e540cf9e99cff339af540d) by offshoreclipping
- [Air Jordan 1](https://sketchfab.com/3d-models/air-jordan-1-a4b434181fbb48008ad460722fd53725) by makoto (lu87813)

Also used:

- Swoosh path: [Simple Icons](https://simpleicons.org/) (CC0).
- Fonts: [Anton](https://fonts.google.com/specimen/Anton) and
  [Inter](https://rsms.me/inter/), both under the SIL Open Font License, via
  Fontsource.

## Disclaimer

Concept project. Not affiliated with or endorsed by Nike, Inc. Nike and the
Swoosh are trademarks of Nike, Inc. Product names are used only to describe
the shoe styles. Prices are illustrative and nothing is for sale.
