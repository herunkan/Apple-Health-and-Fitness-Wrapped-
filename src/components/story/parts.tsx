import { fmt } from '../../format'
import { CountUp } from './CountUp'

export function Delta({ now, before, paced }: { now: number; before: number | null; paced?: boolean }) {
  if (before === null || before === 0) return null
  const pct = ((now - before) / before) * 100
  if (Math.abs(pct) < 1) return <p className="delta">About the same as last year</p>
  // Tone: celebrate gains, state drops plainly. Never red.
  return (
    <p className={`delta${pct > 0 ? ' up' : ''}`}>
      {pct > 0 ? '▲' : '▼'} {fmt(Math.abs(pct))}% {pct > 0 ? 'more' : 'less'} than last year{paced ? ', at the same daily pace' : ''}
    </p>
  )
}

export function Big({ value, format, unit }: { value: number; format: (n: number) => string; unit?: string }) {
  return (
    <div className="story-big">
      <CountUp value={value} format={format} />
      {unit && <span className="story-unit">{unit}</span>}
    </div>
  )
}

