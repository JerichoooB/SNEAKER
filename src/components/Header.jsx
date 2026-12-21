import Swoosh from './Swoosh.jsx'

export default function Header() {
  return (
    <header className="topbar">
      <a className="brand" href="/" aria-label="Nike By You concept, start over">
        <Swoosh className="brand-swoosh" title="Nike Swoosh" />
        <span className="brand-by">By You</span>
        <span className="badge">Concept</span>
      </a>
      <p className="jdi" aria-hidden="true">Just Do It.</p>
      <a className="btn btn-ghost store" href="https://www.google.com/maps/search/?api=1&query=Nike%20store%20near%20me" target="_blank" rel="noopener noreferrer">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="icon"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" fill="currentColor"/></svg>
        <span>Find a store</span>
      </a>
    </header>
  )
}
