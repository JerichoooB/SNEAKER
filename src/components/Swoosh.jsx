import { SWOOSH_PATH } from '../data.js'

export default function Swoosh({ className, title = 'Nike Swoosh', color = 'currentColor' }) {
  return (
    <svg className={className} viewBox="0 7.2 24 9.6" role="img" aria-label={title} focusable="false">
      <path d={SWOOSH_PATH} fill={color} />
    </svg>
  )
}
