import { distance, fmt, fmtInt, hoursMinutes, shortDate, weight } from '../../format'
import { formatDuration, type RouteArt } from '../../metrics/routes'
import type { MonthRow, YearSummary } from '../../metrics/summary'
import type { HealthModel } from '../../parser/types'
import { Heatmap } from '../Heatmap'
import './poster.css'

interface Props {
  summary: YearSummary
  units: HealthModel['units']
  /** Weight is private: off unless the person turns it on. */
  showWeight: boolean
}

/** Top-5 colours: lime family, told apart by lightness as well as hue. */
const TYPE_COLORS = ['#a6ff00', '#5f9400', '#d9ff8f', '#f5f5f7', '#8a8a8f']
const OTHER = '#2e2e33'

/**
 * One tall page (1080 x 1920 when saved) that shows the whole year at a glance.
 * Laid out in container units so it looks the same on screen and in the PNG.
 */
export function Poster({ summary: s, units, showWeight }: Props) {
  const dist = distance(s.distance.totalKm, units)
  const personas = s.persona.personas
  const top = s.sportMix.types.slice(0, 5).map((t) => t.label)

  const hero: [string, string][] = [
    [fmtInt(s.exercise.totalMinutes / 60), 'exercise hours'],
    [fmtInt(s.sportMix.totalSessions), 'workouts'],
    [dist.value, `${dist.unit} covered`],
    [fmtInt(s.rings.allClosedDays), 'ring-closed days'],
  ]

  const records: [string, string][] = []
  if (s.bestEfforts?.fiveK) records.push([formatDuration(s.bestEfforts.fiveK.seconds), 'fastest 5 km'])
  if (s.rings.longestStreak.days > 1) records.push([`${s.rings.longestStreak.days} days`, 'longest ring streak'])
  if (s.distance.longestWorkout)
    records.push([hoursMinutes(s.distance.longestWorkout.minutes / 60), `longest session · ${s.distance.longestWorkout.label.toLowerCase()}`])
  if (s.distance.longestDistance)
    records.push([
      `${distance(s.distance.longestDistance.km, units, 1).value} ${dist.unit}`,
      `farthest · ${s.distance.longestDistance.label.toLowerCase()}`,
    ])
  if (s.steps) records.push([fmtInt(s.steps.bestDay.steps), `steps on ${shortDate(s.steps.bestDay.date)}`])
  records.splice(4)

  const body: { title: string; value: string; values: (number | null)[]; guide?: number; note: string }[] = []
  if (s.vo2max)
    body.push({
      title: 'VO2 max',
      value: fmt(s.vo2max.end, 1),
      values: s.monthly.map((m) => m.vo2max),
      note: `from ${fmt(s.vo2max.start, 1)}${s.vo2max.percentile ? ` · beats ${s.vo2max.percentile.percentile}% of peers` : ''}`,
    })
  if (s.sleep)
    body.push({
      title: 'Sleep',
      value: hoursMinutes(s.sleep.averageHours),
      values: s.monthly.map((m) => m.sleepHours),
      guide: 7,
      note: `${Math.round(s.sleep.shareAtLeast7h * 100)}% of nights 7 h+`,
    })
  if (showWeight && s.weight) {
    const w = weight(s.weight.endKg, units)
    body.push({
      title: 'Weight',
      value: `${w.value} ${w.unit}`,
      values: s.monthly.map((m) => m.weightKg),
      note: `from ${weight(s.weight.startKg, units).value}`,
    })
  } else if (s.steps) {
    body.push({
      title: 'Steps',
      value: fmtInt(s.steps.dailyAverage),
      values: s.monthly.map((m) => m.stepsPerDay),
      guide: s.steps.benchmark,
      note: 'a day on average',
    })
  }

  return (
    <div className="poster-wrap">
    <div className="poster">
      <header className="poster-header">
        <p className="poster-eyebrow">Apple Watch Year Wrap</p>
        <h1>
          {s.period.label} <span>on my wrist</span>
        </h1>
        <p className="poster-personas">{personas.map((p) => p.name).join(' · ')}</p>
      </header>

      <dl className="poster-hero">
        {hero.map(([v, l]) => (
          <div key={l}>
            <dd>{v}</dd>
            <dt>{l}</dt>
          </div>
        ))}
      </dl>

      <section className="poster-block">
        <h2>Every day</h2>
        <Heatmap days={s.heatmap} />
      </section>

      {top.length > 0 && (
        <section className="poster-block">
          <h2>Sport mix by month</h2>
          <MonthlyMix rows={s.monthly} top={top} />
          <ul className="poster-legend">
            {top.map((t, i) => (
              <li key={t}>
                <i style={{ background: TYPE_COLORS[i] }} />
                {t}
              </li>
            ))}
            <li>
              <i style={{ background: OTHER }} />
              Other
            </li>
          </ul>
        </section>
      )}

      {s.routeArt.length >= 3 && (
        <section className="poster-block">
          <h2>Where you went</h2>
          <div className="poster-routes">
            {s.routeArt.slice(0, 8).map((r) => (
              <RouteShape key={r.date + r.distanceKm} route={r} units={units} />
            ))}
          </div>
        </section>
      )}

      {body.length > 0 && (
        <section className="poster-body">
          {body.map((b) => (
            <div key={b.title} className="poster-multiple">
              <h2>{b.title}</h2>
              <p className="poster-mval">{b.value}</p>
              <MiniLine values={b.values} guide={b.guide} />
              <p className="poster-note">{b.note}</p>
            </div>
          ))}
        </section>
      )}

      {records.length > 0 && (
        <dl className="poster-records">
          {records.map(([v, l]) => (
            <div key={l}>
              <dd>{v}</dd>
              <dt>{l}</dt>
            </div>
          ))}
        </dl>
      )}

      <footer className="poster-footer">
        <span>{personas[0].line}</span>
        <span>Not medical advice</span>
      </footer>
    </div>
    </div>
  )
}

function MonthlyMix({ rows, top }: { rows: MonthRow[]; top: string[] }) {
  const totals = rows.map((r) => Object.values(r.workoutMinutes).reduce((a, b) => a + b, 0))
  const max = Math.max(...totals, 1)
  const W = 300
  const H = 52
  const bw = W / rows.length
  return (
    <svg className="poster-mix" viewBox={`0 0 ${W} ${H + 16}`} aria-hidden="true">
      {rows.map((r, i) => {
        let y = H
        const parts = [...top.map((t, k) => ({ v: r.workoutMinutes[t] ?? 0, c: TYPE_COLORS[k] })), {
          v: totals[i] - top.reduce((a, t) => a + (r.workoutMinutes[t] ?? 0), 0),
          c: OTHER,
        }]
        return (
          <g key={r.month}>
            {parts.map((p, k) => {
              const h = (p.v / max) * H
              y -= h
              return h > 0 ? <rect key={k} x={i * bw + 2} y={y} width={bw - 4} height={h} fill={p.c} /> : null
            })}
            <text x={i * bw + bw / 2} y={H + 13} textAnchor="middle" fontSize={7} fill="#f5f5f7" fillOpacity={0.55}>
              {'JFMAMJJASOND'[+r.month.slice(5) - 1]}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function MiniLine({ values, guide }: { values: (number | null)[]; guide?: number }) {
  const pts = values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null)
  if (pts.length < 2) return <div className="poster-mini empty" />
  const W = 100
  const H = 40
  const all = guide !== undefined ? [...pts.map((p) => p.v), guide] : pts.map((p) => p.v)
  const min = Math.min(...all)
  const max = Math.max(...all)
  const span = max - min || 1
  const x = (i: number) => (i / (values.length - 1)) * W
  const y = (v: number) => 4 + (1 - (v - min) / span) * (H - 8)
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  return (
    <svg className="poster-mini" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      {guide !== undefined && <line x1={0} x2={W} y1={y(guide)} y2={y(guide)} className="guide" />}
      <path d={d} fill="none" stroke="#a6ff00" strokeWidth={2.2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

/** One route as an abstract line: no map, no coordinates, ends trimmed. */
function RouteShape({ route, units }: { route: RouteArt; units: HealthModel['units'] }) {
  const d = route.shape.map(([x, y], i) => `${i ? 'L' : 'M'}${(4 + x * 92).toFixed(1)},${(4 + y * 92).toFixed(1)}`).join(' ')
  const dist = distance(route.distanceKm, units, 1)
  return (
    <figure className="poster-route">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path d={d} fill="none" stroke="#a6ff00" strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <figcaption>
        {dist.value} {dist.unit}
      </figcaption>
    </figure>
  )
}
