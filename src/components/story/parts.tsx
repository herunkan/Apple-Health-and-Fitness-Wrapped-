import { fmt } from '../../format'
import { formatDuration, type BestEfforts } from '../../metrics/routes'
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


/** Fastest 1 km and 5 km, with a PR badge when they beat last year's. */
export function BestEffortsRow({ b }: { b: BestEfforts }) {
  const items = [
    { label: 'Fastest 1 km', now: b.oneK, before: b.previousOneK },
    { label: 'Fastest 5 km', now: b.fiveK, before: b.previousFiveK },
  ].filter((x) => x.now !== null)
  return (
    <div className="story-efforts">
      {items.map((x) => (
        <div key={x.label}>
          <span className="dim">{x.label}</span>
          <strong>{formatDuration(x.now!.seconds)}</strong>
          {x.before !== null && x.now!.seconds < x.before && <em>PR, {formatDuration(x.before - x.now!.seconds)} faster</em>}
        </div>
      ))}
    </div>
  )
}
