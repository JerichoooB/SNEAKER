import { lazy, Suspense, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDesign } from './useDesign.js'
import {
  DEFAULT_DESIGN, MODELS, decodeDesign, encodeDesign, mixHex, partsFor, price, randomDesign,
} from './data.js'
import Header from './components/Header.jsx'
import ModelSwitcher from './components/ModelSwitcher.jsx'
import Panel from './components/Panel.jsx'
import Footer from './components/Footer.jsx'

const Scene = lazy(() => import('./three/Scene.jsx'))

const params = new URLSearchParams(location.search)
const fromUrl = decodeDesign(params.get('d'))
const CAPTURE = params.get('capture') // used by scripts/capture.mjs only
const CAPTURE_VIEW = CAPTURE && params.get('view')

function useMedia(query) {
  const [match, setMatch] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const on = () => setMatch(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return match
}

export default function App() {
  const initial = useMemo(() => {
    const base = fromUrl || DEFAULT_DESIGN
    if (CAPTURE && MODELS.some((m) => m.id === CAPTURE)) return { ...base, model: CAPTURE }
    return base
  }, [])
  const { design, update, undo, redo, canUndo, canRedo } = useDesign(initial)
  const [selected, setSelected] = useState(CAPTURE_VIEW || null)
  const [hovered, setHovered] = useState(null)
  const [ready, setReady] = useState(false)
  const [toast, setToast] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [visible, setVisible] = useState(true)
  const reducedMotion = useMedia('(prefers-reduced-motion: reduce)')
  const mobile = useMedia('(max-width: 860px)')
  const coarse = useMedia('(pointer: coarse)')
  const lowPower = mobile || coarse || (navigator.hardwareConcurrency || 8) <= 4
  const apiRef = useRef(null)
  const stageRef = useRef(null)
  const model = MODELS.find((m) => m.id === design.model) || MODELS[0]
  const showPoster = !fromUrl && !CAPTURE

  // keep the design in the URL so the link reopens the same shoe
  useEffect(() => {
    if (CAPTURE) return
    const id = setTimeout(() => {
      const url = new URL(location.href)
      url.searchParams.set('d', encodeDesign(design))
      history.replaceState(null, '', url)
    }, 250)
    return () => clearTimeout(id)
  }, [design])

  // pause rendering when the shoe is off screen or the tab is hidden
  useEffect(() => {
    const el = stageRef.current
    let onScreen = true
    const apply = () => setVisible(onScreen && !document.hidden)
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting
      apply()
    })
    io.observe(el)
    document.addEventListener('visibilitychange', apply)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', apply)
    }
  }, [])

  const notify = useCallback((msg) => {
    setToast(msg)
    clearTimeout(notify.t)
    notify.t = setTimeout(() => setToast(null), 2400)
  }, [])

  const setModel = useCallback(
    (id) => {
      startTransition(() => {
        update((d) => ({ ...d, model: id }), null)
        setSelected((s) => (partsFor(id).some((p) => p.id === s) ? s : null))
      })
    },
    [update],
  )
  const stepModel = useCallback(
    (dir) => {
      const i = MODELS.findIndex((m) => m.id === design.model)
      setModel(MODELS[(i + dir + MODELS.length) % MODELS.length].id)
    },
    [design.model, setModel],
  )

  // keyboard shortcuts: undo / redo
  useEffect(() => {
    const onKey = (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type !== 'radio' && document.activeElement.type !== 'button'
      if (typing) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        e.shiftKey ? redo() : undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  // swipe left/right on the shoe (a quick flick) switches models on touch
  const swipe = useRef(null)
  const onPointerDown = (e) => {
    if (e.pointerType !== 'touch') return
    // event timestamps, not handling time, so a busy main thread does not
    // turn a quick flick into a slow drag
    swipe.current = { x: e.clientX, y: e.clientY, t: e.timeStamp }
  }
  const onPointerUp = (e) => {
    const s = swipe.current
    swipe.current = null
    if (!s || e.pointerType !== 'touch') return
    const dx = e.clientX - s.x, dy = e.clientY - s.y, dt = e.timeStamp - s.t
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6 && dt < 400) stepModel(dx < 0 ? 1 : -1)
  }

  const onStageKey = (e) => {
    const api = apiRef.current
    if (!api) return
    const map = {
      ArrowLeft: () => api.rotate(-0.35, 0),
      ArrowRight: () => api.rotate(0.35, 0),
      ArrowUp: () => api.rotate(0, -0.2),
      ArrowDown: () => api.rotate(0, 0.2),
      '+': () => api.zoom(0.85),
      '=': () => api.zoom(0.85),
      '-': () => api.zoom(1.18),
      '0': () => api.reset(),
      Home: () => api.reset(),
    }
    if (map[e.key]) {
      e.preventDefault()
      map[e.key]()
    }
  }

  const share = async () => {
    const url = new URL(location.href)
    url.searchParams.set('d', encodeDesign(design))
    const data = { title: `${model.name} — Nike By You (concept)`, text: 'Check out the sneaker I designed.', url: url.toString() }
    try {
      if (navigator.share && coarse) {
        await navigator.share(data)
        return
      }
      await navigator.clipboard.writeText(data.url)
      notify('Link copied to clipboard')
    } catch (err) {
      if (err?.name !== 'AbortError') notify('Could not share. Copy the address bar link instead.')
    }
  }

  const saveImage = async () => {
    const canvas = apiRef.current?.capture()
    if (!canvas) return notify('The 3D view is still loading')
    const { drawBrand } = await import('./brandImage.js')
    drawBrand(canvas, model, design)
    canvas.toBlob((blob) => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `nike-by-you-concept-${model.id}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
      notify('Image saved')
    }, 'image/png')
  }

  const randomize = () => {
    const r = randomDesign(design.model)
    update((d) => ({ ...d, ...r, text: d.text }), null)
  }

  const applyPreset = (p) => {
    update((d) => ({ ...d, colors: { ...p.colors }, materials: { ...p.materials } }), null)
    notify(p.name)
  }

  const bg = mixHex(design.colors.upper, '#f1f1f0', 0.8)
  const parts = partsFor(design.model)
  const hint = hovered || selected
  const hintLabel = hint && parts.find((p) => p.id === hint)?.label

  return (
    <div className={`app ${CAPTURE ? 'is-capture' : ''} ${sheetOpen ? 'sheet-open' : ''}`} style={{ '--bg': bg }}>
      {!CAPTURE && <Header />}
      <main className="layout">
        <section className="stage" aria-label="3D sneaker preview" ref={stageRef}>
          {!CAPTURE && <ModelSwitcher current={design.model} onPick={setModel} onNext={() => stepModel(1)} />}
          {!CAPTURE && (
            <p className="shoe-name" aria-hidden="true">
              {model.name}
            </p>
          )}
          <div
            className="viewport"
            tabIndex={CAPTURE ? -1 : 0}
            role="application"
            aria-roledescription="3D viewer"
            aria-label={`${model.name}. Arrow keys rotate, plus and minus zoom, 0 resets the view.`}
            onKeyDown={onStageKey}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (swipe.current = null)}
            style={{ cursor: hovered ? 'pointer' : 'grab' }}
          >
            {showPoster && (
              <img className={`poster ${ready ? 'is-hidden' : ''}`} src="/poster.webp" alt="" width="1000" height="1000" />
            )}
            <Suspense fallback={null}>
              <Scene
                apiRef={apiRef}
                design={design}
                selected={selected}
                hovered={hovered}
                outlines={!CAPTURE}
                onSelect={(p) => setSelected(p)}
                onHover={setHovered}
                reducedMotion={reducedMotion || !!CAPTURE}
                lowPower={lowPower && !CAPTURE}
                active={visible}
                onReady={() => {
                  setReady(true)
                  if (CAPTURE) document.body.dataset.ready = '1'
                }}
              />
            </Suspense>
            {!ready && !showPoster && <div className="loader" role="status">Loading 3D…</div>}
          </div>
          {!CAPTURE && (
            <div className="stage-foot">
              <span className={`part-chip ${hintLabel ? 'is-on' : ''}`} aria-live="polite">
                {hintLabel || ''}
              </span>
              <span className="stage-hint">
                {coarse ? 'Drag to rotate · Pinch to zoom · Flick to switch shoe' : 'Drag to rotate · Scroll to zoom · Double-click to reset'}
              </span>
            </div>
          )}
          {!CAPTURE && !mobile && <Footer />}
        </section>
        {!CAPTURE && (
          <Panel
            design={design}
            model={model}
            price={price(design)}
            parts={parts}
            selected={selected}
            onSelect={setSelected}
            update={update}
            undo={undo}
            redo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
            randomize={randomize}
            applyPreset={applyPreset}
            share={share}
            saveImage={saveImage}
            sheetOpen={sheetOpen}
            setSheetOpen={setSheetOpen}
            mobile={mobile}
          >
            {mobile && <Footer />}
          </Panel>
        )}
      </main>
      <div className={`toast ${toast ? 'is-on' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  )
}
