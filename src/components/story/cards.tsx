import type { ReactNode } from 'react'
import { clock, distance, fmt, fmtInt, hoursMinutes, monthName, shortDate, weight } from '../../format'
import type { YearSummary } from '../../metrics/summary'
import { vsLastYear } from './compare'
import { TurningPointCard } from './TurningPointCard'
import type { HealthModel } from '../../parser/types'
import { Bars, Rings, Sparkline, SplitBar, YearGrid } from './charts'
import { BestEffortsRow, Big, Delta } from './parts'

export interface StoryCard {
  id: string
  /** Lime cards flip the palette for the big moments. */
  theme: 'dark' | 'lime'
  label: string
  content: ReactNode
  /** False for private cards (weight), which can't be saved as an image. */
  shareable?: boolean
}

type Units = HealthModel['units']

/**
 * Builds the story chapters from the spec (plus "You vs last year"). Cards whose data is missing or too
 * thin are left out, so nobody ever sees an empty card.
 */
export function buildStoryCards(s: YearSummary, units: Units): StoryCard[] {
  const cards: (StoryCard | null)[] = []
  const year = s.period.label
  const paced = s.previous.paceAdjusted
  const ongoing = s.dataThrough !== null && s.dataThrough < s.period.end

  // 1. Your year in one number
  cards.push(
    s.exercise.totalMinutes > 0
      ? {
          id: 'one-number',
          theme: 'lime',
          label: 'Your year in one number',
          content: (
            <>
              <p className="story-eyebrow">{year} on your wrist{ongoing ? ', so far' : ''}</p>
              <p className="story-lead">You moved with purpose for</p>
              <Big value={s.exercise.totalMinutes} format={fmtInt} unit="exercise minutes" />
              <p className="story-line">
                That’s <strong>{fmt(s.exercise.fullDays, 1)} full days</strong> of exercise, {s.exercise.dailyAverage} minutes a day.
              </p>
              <Delta now={s.exercise.totalMinutes} before={s.exercise.previousTotalMinutes} paced={paced} />
            </>
          ),
        }
      : null,
  )

  // 2. Rings
  const r = s.rings
  cards.push(
    r.daysTracked >= 14
      ? {
          id: 'rings',
          theme: 'dark',
          label: 'Rings',
          content: (
            <>
              <p className="story-eyebrow">Your rings</p>
              <Rings move={r.moveClosedDays / r.daysTracked} exercise={r.exerciseClosedDays / r.daysTracked} stand={r.standClosedDays / r.daysTracked} />
              <Big value={r.allClosedDays} format={fmtInt} unit="days with all three closed" />
              {r.longestStreak.days > 1 && (
                <p className="story-line">
                  Your longest streak: <strong>{r.longestStreak.days} days</strong>, {shortDate(r.longestStreak.start!)} to {shortDate(r.longestStreak.end!)}.
                </p>
              )}
              <Delta now={r.allClosedDays} before={r.previous?.allClosedDays ?? null} paced={paced} />
            </>
          ),
        }
      : null,
  )

  // 3. 365 days
  const active = s.heatmap.filter((d) => (d.exerciseMinutes ?? 0) >= 1).length
  cards.push(
    active > 0
      ? {
          id: 'days',
          theme: 'dark',
          label: '365 days',
          content: (
            <div className="story-split">
              <div>
                <p className="story-eyebrow">Every day of {year}</p>
                <Big value={active} format={fmtInt} unit={`active days of ${s.heatmap.length}`} />
                <p className="story-line dim">Each square is a day. Brighter means more exercise.</p>
              </div>
              <YearGrid days={s.heatmap} />
            </div>
          ),
        }
      : null,
  )

  // 4. Sport mix
  const top5 = s.sportMix.types.slice(0, 5)
  cards.push(
    top5.length > 0
      ? {
          id: 'sport-mix',
          theme: 'dark',
          label: 'Your sport mix',
          content: (
            <>
              <p className="story-eyebrow">Your sport mix</p>
              <Big value={s.sportMix.totalSessions} format={fmtInt} unit="workouts" />
              <p className="story-line">
                <strong>{top5[0].label}</strong> led the way with {fmt(top5[0].minutes / 60)} hours.
              </p>
              <Bars rows={top5.map((t) => ({ label: t.label, value: t.minutes, note: `${fmt(t.minutes / 60)} h · ${t.sessions}×` }))} />
            </>
          ),
        }
      : null,
  )

  // 5. The turning point: the biggest month-to-month shift (60%+) in any metric
  const tp = s.turningPoint
  cards.push(
    tp
      ? {
          id: 'turning-point',
          theme: 'lime',
          label: 'The turning point',
          content: <TurningPointCard tp={tp} units={units} />,
        }
      : null,
  )

  // 6. Out there
  const d = s.distance
  const dist = distance(d.totalKm, units)
  cards.push(
    d.totalKm >= 1
      ? {
          id: 'out-there',
          theme: 'dark',
          label: 'Out there',
          content: (
            <>
              <p className="story-eyebrow">Out there</p>
              <Big value={units.distance === 'mi' ? d.totalKm / 1.609344 : d.totalKm} format={fmtInt} unit={`${dist.unit} covered in workouts`} />
              {d.longestDistance && (
                <p className="story-line">
                  Farthest: <strong>{distance(d.longestDistance.km, units, 1).value} {dist.unit}</strong> of {d.longestDistance.label.toLowerCase()} on{' '}
                  {shortDate(d.longestDistance.date)}.
                </p>
              )}
              {d.longestWorkout && (
                <p className="story-line">
                  Longest session: <strong>{hoursMinutes(d.longestWorkout.minutes / 60)}</strong> of {d.longestWorkout.label.toLowerCase()} on{' '}
                  {shortDate(d.longestWorkout.date)}.
                </p>
              )}
              {s.bestEfforts && <BestEffortsRow b={s.bestEfforts} />}
              <Delta now={d.totalKm} before={d.previousTotalKm} paced={paced} />
            </>
          ),
        }
      : null,
  )

  // 7. Steps
  const st = s.steps
  cards.push(
    st
      ? {
          id: 'steps',
          theme: 'dark',
          label: 'Steps',
          content: (
            <>
              <p className="story-eyebrow">Step by step</p>
              <Big value={st.dailyAverage} format={fmtInt} unit="steps a day" />
              <p className="story-line">
                Your biggest day: <strong>{fmtInt(st.bestDay.steps)}</strong> steps on {shortDate(st.bestDay.date)}.
              </p>
              <p className="story-line">
                You passed <strong>{fmtInt(st.benchmark)}</strong>, the level research links with most of the health benefit, on{' '}
                {st.daysOverBenchmark} days.
              </p>
              <Delta now={st.dailyAverage} before={st.previousDailyAverage} />
            </>
          ),
        }
      : null,
  )

  // 8. VO2 max
  const v = s.vo2max
  cards.push(
    v
      ? {
          id: 'vo2max',
          theme: 'dark',
          label: 'Your engine',
          content: (
            <>
              <p className="story-eyebrow">Your engine (VO2 max)</p>
              <Big value={v.end} format={(n) => fmt(n, 1)} unit="mL/kg/min" />
              <Sparkline
                values={v.monthly.map((m) => m.median)}
                labels={[monthName(v.monthly[0].month).slice(0, 3), monthName(v.monthly[v.monthly.length - 1].month).slice(0, 3)]}
              />
              <p className="story-line">
                {v.end >= v.peak.value
                  ? `Your highest of the year, up from ${fmt(v.start, 1)}.`
                  : `Peaked at ${fmt(v.peak.value, 1)} in ${monthName(v.peak.month)}.`}
              </p>
              {v.percentile && (
                <p className="story-line">
                  Higher than about <strong>{v.percentile.percentile}%</strong> of {v.percentile.sex === 'male' ? 'men' : 'women'} aged {v.percentile.ageBand}.
                </p>
              )}
              <p className="story-fine">Apple Watch estimates VO2 max; norms are from lab tests (FRIEND registry). Not medical advice.</p>
            </>
          ),
        }
      : null,
  )

  // 9. Your nights
  const sl = s.sleep
  cards.push(
    sl
      ? {
          id: 'nights',
          theme: 'dark',
          label: 'Your nights',
          content: (
            <>
              <p className="story-eyebrow">Your nights</p>
              <div className="story-big">{hoursMinutes(sl.averageHours)}</div>
              <p className="story-unit block">of sleep on an average night</p>
              <p className="story-line">
                <strong>{Math.round(sl.shareAtLeast7h * 100)}%</strong> of your nights reached the 7 hours adults are advised to get.
              </p>
              <p className="story-line">
                Usual bedtime <strong>{clock(sl.averageBedtimeMinutes)}</strong>, give or take {sl.bedtimeSpreadMinutes} minutes.
              </p>
              {sl.deepShare !== null && sl.remShare !== null && (
                <SplitBar
                  parts={[
                    { label: 'Deep', share: sl.deepShare, color: '#a6ff00' },
                    { label: 'REM', share: sl.remShare, color: '#d9ff8f' },
                    { label: 'Core', share: Math.max(0, 1 - sl.deepShare - sl.remShare), color: '#3a3a3f' },
                  ]}
                />
              )}
              <Delta now={sl.averageHours} before={sl.previousAverageHours} />
            </>
          ),
        }
      : null,
  )

  // 10. Weight (private view only; off by default on share cards)
  const w = s.weight
  cards.push(
    w
      ? {
          id: 'weight',
          theme: 'dark',
          shareable: false,
          label: 'Your weight',
          content: (
            <>
              <p className="story-eyebrow">Your weight · only you see this</p>
              <div className="story-big">
                {weight(w.endKg, units).value}
                <span className="story-unit">{weight(w.endKg, units).unit}</span>
              </div>
              <Sparkline values={w.trend.map((t) => t.kg)} labels={[shortDate(w.trend[0].date), shortDate(w.trend[w.trend.length - 1].date)]} />
              <p className="story-line">
                {Math.abs(w.endKg - w.startKg) < 0.5
                  ? 'Steady all year.'
                  : `${w.endKg > w.startKg ? 'Up' : 'Down'} ${weight(Math.abs(w.endKg - w.startKg), units).value} ${weight(0, units).unit} since your first weigh-in of the year (7-day average).`}
              </p>
              <p className="story-fine">{w.weighIns} weigh-ins. Never on a share card unless you turn it on.</p>
            </>
          ),
        }
      : null,
  )

  // 11. You vs last year
  const rows = vsLastYear(s, units)
  cards.push(
    rows.length >= 2
      ? {
          id: 'vs-last-year',
          theme: 'dark',
          label: 'You vs last year',
          content: (
            <>
              <p className="story-eyebrow">
                {year} vs {s.previous.period.label}
              </p>
              <p className="story-headline">You vs last year</p>
              <table className="story-compare">
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="sr-only">Metric</span>
                    </th>
                    <th scope="col">{year}</th>
                    <th scope="col">{s.previous.period.label}</th>
                    <th scope="col">
                      <span className="sr-only">Change</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label}>
                      <th scope="row">{r.label}</th>
                      <td>{r.now}</td>
                      <td className="dim">{r.before}</td>
                      <td className={r.change >= 0.01 ? 'up' : 'dim'}>
                        {Math.abs(r.change) < 0.01 ? '=' : `${r.change > 0 ? '▲' : '▼'} ${fmt(Math.abs(r.change) * 100)}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {paced && (
                <p className="story-fine">
                  {s.previous.period.label} had {s.previous.daysTracked} tracked days, so its totals are scaled to the same daily pace.
                </p>
              )}
            </>
          ),
        }
      : null,
  )

  // 12. Personas: every one you qualify for, strongest first, up to 3
  const [main, ...others] = s.persona.personas
  cards.push(
    s.sportMix.totalSessions > 0 || r.daysTracked > 0
      ? {
          id: 'persona',
          theme: 'lime',
          label: 'Your persona',
          content: (
            <>
              <p className="story-eyebrow">This year, you were</p>
              <p className="story-persona">{main.name}</p>
              <p className="story-line">{main.line}</p>
              <ul className="story-facts">
                {main.facts.slice(0, 2).map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {others.length > 0 && (
                <div className="story-also">
                  <p className="story-eyebrow">And also</p>
                  {others.map((o) => (
                    <div key={o.id}>
                      <p className="story-persona-alt">{o.name}</p>
                      <p className="story-line">{o.line}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ),
        }
      : null,
  )

  // 13. Summary
  // Leave out anything that is zero (an iPhone-only year has no rings or workouts).
  const stats: [string, string][] = []
  if (s.exercise.totalMinutes > 0) stats.push([fmtInt(s.exercise.totalMinutes), 'exercise minutes'])
  if (s.sportMix.totalSessions > 0) stats.push([fmtInt(s.sportMix.totalSessions), 'workouts'])
  if (r.allClosedDays > 0) stats.push([fmtInt(r.allClosedDays), 'ring-closed days'])
  if (d.totalKm >= 1) stats.push([`${dist.value} ${dist.unit}`, 'in workouts'])
  if (st) stats.push([fmtInt(st.dailyAverage), 'steps a day'])
  if (sl) stats.push([hoursMinutes(sl.averageHours), 'sleep a night'])
  cards.push({
    id: 'summary',
    theme: 'dark',
    label: 'Your year',
    content: (
      <>
        <p className="story-eyebrow">{year} on my wrist</p>
        <p className="story-persona small">{main.name}</p>
        <dl className="story-stats">
          {stats.slice(0, 6).map(([value, label]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </>
    ),
  })

  return cards.filter((c): c is StoryCard => c !== null)
}
