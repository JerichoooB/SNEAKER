# Work in progress: handoff notes

Status at the end of the first session (2026-12-21).

## Done
- React 19 + Vite 8 app, Vercel config, three.js in its own chunk.
- UI: header with Swoosh, model switcher, part chips, Nike-named swatches,
  custom picker, 5 materials (upper/swoosh), heel text, 4 colourways,
  undo/redo, randomize, share link (?d=), save PNG, Find a store, disclaimer.
- Real Nike-style models (CC BY 4.0 from Sketchfab, credited in the footer):
  `scripts/download-models.mjs` fetches them into `models-src/` (gitignored),
  `scripts/prepare-models.mjs` aligns them, splits them into parts, builds
  per-part shading maps and writes `public/models/{af1,am1,aj1}.glb` (< 2 MB each).
- Heel text is projected as a decal on the back of the shoe.

## Next steps
1. **Fix the fine stripe artefacts** on the AF1 / AJ1 uppers. Check whether
   they come from the shading map (`map`), the model normal map, or the
   procedural bump on atlas UVs (try toggling each).
2. **Split the AF1 upper by UV islands** (raw vertex connectivity inside piece
   `m0i3`) instead of the geometric rule, which gives a jagged heel tab.
   Mapping found with `dev/islands.html` (u-numbers sorted by size):
   u0 heelTab (heel counter + collar back), u1 overlay (eyestay),
   u2 overlay (mudguard), u3 heelTab, u4 lining (collar edge), u5 upper (toe box),
   u6 tongue, u7 overlay (lower strip), u8/u9 overlay (rear quarters),
   u10/u11 upper (mid quarters), u12 lining (insole), u13 lining, small rest: upper.
   Then add `af1` to the `overlay` part's `only` list in `src/data.js`.
3. **AJ1 upper `m0i2`** UV islands: u1 upper (main sail body), u2 tongue,
   u0 and u3 thin edges (lining). Use these instead of the tongue rule.
4. Render thumbnails (`public/thumbs/*.webp`), the poster still
   (`public/poster.webp`) and the OG image (`public/og.png`) with the capture
   mode (`?capture=<model>&view=<part>`), e.g. a `scripts/capture.mjs`.
5. Tune `PART_VIEWS` in `src/data.js` for the new models; check the heel text
   decal is readable (not mirrored).
6. README (features, controls, deploy, credits, trademark disclaimer).
7. Final headless checks at desktop and phone sizes; fix console errors.

## Debug tools (`scripts/dev/`; copy islands.html into a served folder such as `dev/`)
`node scripts/dev/islands.mjs models-src/<id>.glb dev/<id>-islands.glb [mXiY]` writes one
node per mesh piece (or per UV island of piece mXiY); `dev/islands.html?f=/dev/...&hl=<name>`
renders it with one piece highlighted (run `npx vite` first).
