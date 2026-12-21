import { useId } from 'react'
import { MATERIALS, PRESETS, colorName, sanitizeText, swatchesFor, luminance } from '../data.js'

const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export default function Panel({
  design, model, price, parts, selected, onSelect, update, undo, redo, canUndo, canRedo,
  randomize, applyPreset, share, saveImage, sheetOpen, setSheetOpen, mobile, children,
}) {
  const ids = useId()
  const active = parts.find((p) => p.id === selected) || parts[0]
  const current = design.colors[active.id]
  const swatches = swatchesFor(active.id)
  const isCustom = !swatches.some((s) => s.hex === current)

  const setColor = (hex, key) => update((d) => ({ ...d, colors: { ...d.colors, [active.id]: hex } }), key)
  const setMaterial = (m) => update((d) => ({ ...d, materials: { ...d.materials, [active.id]: m } }), null)

  return (
    <aside className={`panel ${sheetOpen ? 'is-open' : ''}`} aria-label="Customize">
      {mobile && (
        <button
          type="button"
          className="sheet-handle"
          aria-expanded={sheetOpen}
          aria-label={sheetOpen ? 'Collapse controls' : 'Expand controls'}
          onClick={() => setSheetOpen(!sheetOpen)}
        >
          <span />
        </button>
      )}
      <div className="panel-scroll">
        <div className="panel-head">
          <div>
            <p className="kicker">{model.kicker} · By You</p>
            <h1 className="title">{model.name}</h1>
          </div>
          <p className="price" aria-live="polite">
            <span className="price-num">${price}</span>
            <span className="price-note">concept price</span>
          </p>
        </div>

        <section className="block" aria-labelledby={ids + 'parts'}>
          <h2 id={ids + 'parts'} className="block-title">Part</h2>
          <div className="parts" role="group" aria-label="Choose a part to customize">
            {parts.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip ${active.id === p.id ? 'is-active' : ''}`}
                aria-pressed={active.id === p.id}
                onClick={() => onSelect(p.id)}
              >
                <i className="chip-dot" style={{ background: design.colors[p.id] }} aria-hidden="true" />
                {p.label}
              </button>
            ))}
          </div>
        </section>

        <section className="block" aria-labelledby={ids + 'color'}>
          <h2 id={ids + 'color'} className="block-title">
            {active.label} color <span className="block-value">{colorName(active.id, current)}</span>
          </h2>
          <div className="swatches" role="group" aria-label={`${active.label} colors`}>
            {swatches.map((s) => (
              <button
                key={s.hex}
                type="button"
                className={`swatch ${current === s.hex ? 'is-active' : ''} ${luminance(s.hex) > 0.75 ? 'is-light' : ''}`}
                style={{ '--c': s.hex }}
                aria-pressed={current === s.hex}
                aria-label={s.name}
                title={s.name}
                onClick={() => setColor(s.hex, null)}
              />
            ))}
            <label className={`swatch swatch-custom ${isCustom ? 'is-active' : ''}`} title="Custom color" style={{ '--c': current }}>
              <span className="sr-only">Custom {active.label} color</span>
              <input type="color" value={current} onChange={(e) => setColor(e.target.value.toLowerCase(), 'picker-' + active.id)} />
            </label>
          </div>
        </section>

        {active.material && (
          <section className="block" aria-labelledby={ids + 'mat'}>
            <h2 id={ids + 'mat'} className="block-title">{active.label} material</h2>
            <div className="segmented" role="group" aria-label={`${active.label} material`}>
              {MATERIALS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={design.materials[active.id] === m.id ? 'is-active' : ''}
                  aria-pressed={design.materials[active.id] === m.id}
                  onClick={() => setMaterial(m.id)}
                >
                  {m.label}
                  {m.price !== 0 && active.id === 'upper' && <small>{m.price > 0 ? '+' : '−'}${Math.abs(m.price)}</small>}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="block" aria-labelledby={ids + 'text'}>
          <h2 id={ids + 'text'} className="block-title">
            Heel tab text <span className="block-value">{design.text.length}/6 · +$10</span>
          </h2>
          <input
            className="text-input"
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck="false"
            maxLength={6}
            placeholder="e.g. MAX23"
            value={design.text}
            aria-labelledby={ids + 'text'}
            onFocus={() => onSelect('heelTab')}
            onChange={(e) => {
              const v = sanitizeText(e.target.value)
              update((d) => ({ ...d, text: v }), 'text')
            }}
          />
        </section>

        <section className="block" aria-labelledby={ids + 'presets'}>
          <h2 id={ids + 'presets'} className="block-title">Colorways</h2>
          <div className="presets">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" className="preset" onClick={() => applyPreset(p)}>
                <span className="preset-dots" aria-hidden="true">
                  {['upper', 'swoosh', 'sole', 'heelTab'].map((k) => (
                    <i key={k} style={{ background: p.colors[k] }} />
                  ))}
                </span>
                {p.name}
              </button>
            ))}
          </div>
        </section>

        <div className="actions">
          <div className="actions-row">
            <button type="button" className="btn btn-icon" onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
              <Icon d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
            </button>
            <button type="button" className="btn btn-icon" onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
              <Icon d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
            </button>
            <button type="button" className="btn btn-ghost grow" onClick={randomize}>
              <Icon d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
              Randomize
            </button>
          </div>
          <div className="actions-row">
            <button type="button" className="btn btn-primary grow" onClick={share}>
              <Icon d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" />
              Share
            </button>
            <button type="button" className="btn btn-ghost grow" onClick={saveImage}>
              <Icon d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
              Save image
            </button>
          </div>
        </div>
        {children}
      </div>
    </aside>
  )
}
