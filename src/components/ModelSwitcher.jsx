import { MODELS } from '../data.js'

export default function ModelSwitcher({ current, onPick, onNext }) {
  const i = MODELS.findIndex((m) => m.id === current)
  const next = MODELS[(i + 1) % MODELS.length]
  return (
    <nav className="switcher" aria-label="Choose a silhouette">
      <ul className="switcher-list">
        {MODELS.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              className={`switcher-item ${m.id === current ? 'is-active' : ''}`}
              aria-pressed={m.id === current}
              onClick={() => onPick(m.id)}
            >
              <img src={m.thumb} alt="" width="160" height="120" loading="eager" />
              <span>{m.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="switcher-next" onClick={onNext} aria-label={`Next shoe: ${next.name}`}>
        <span>Next</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="icon"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </button>
    </nav>
  )
}
