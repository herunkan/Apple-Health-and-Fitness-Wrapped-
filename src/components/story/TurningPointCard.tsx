import { distance, fmt, fmtInt, monthName } from '../../format'
import type { TurningPoint } from '../../metrics/turningPoint'
import type { HealthModel } from '../../parser/types'

const WHAT: Record<TurningPoint['metric'], string> = {
  exercise: 'Your daily exercise',
  workouts: 'Your workouts',
  distance: 'Your workout distance',
  steps: 'Your daily steps',
  sleep: 'Your sleep',
}

function amount(tp: TurningPoint, v: number, units: HealthModel['units']): string {
  switch (tp.unit) {
    case 'min/day':
      return `${fmtInt(v)} minutes a day`
    case 'workouts/week':
      return `${fmt(v, 1)} a week`
    case 'km/week': {
      const d = distance(v, units, 1)
      return `${d.value} ${d.unit} a week`
    }
    case 'steps/day':
      return `${fmtInt(v)} a day`
    case 'h/night':
      return `${fmt(v, 1)} hours a night`
  }
}

export function TurningPointCard({ tp, units }: { tp: TurningPoint; units: HealthModel['units'] }) {
  const up = tp.change > 0
  return (
    <>
      <p className="story-eyebrow">The turning point</p>
      <p className="story-headline">
        In {monthName(tp.month)}, {up ? 'you stepped it up.' : 'you eased off.'}
      </p>
      <div className="story-big">
        {up ? '+' : '−'}
        {fmtInt(Math.abs(tp.change) * 100)}%
      </div>
      <p className="story-line">
        {WHAT[tp.metric]} went from <strong>{amount(tp, tp.before, units)}</strong> in {monthName(tp.previousMonth)} to{' '}
        <strong>{amount(tp, tp.after, units)}</strong>.
      </p>
      <p className="story-fine">The biggest month-to-month change of your year, comparing monthly averages.</p>
    </>
  )
}
