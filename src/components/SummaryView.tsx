import type { ReactNode } from 'react'
import { change, clock, distance, fmt, fmtInt, hoursMinutes, monthName, shortDate, weight } from '../format'
import type { YearSummary } from '../metrics/summary'
import type { HealthModel } from '../parser/types'
import { Heatmap } from './Heatmap'

interface Props {
  summary: YearSummary
  units: HealthModel['units']
}

function Card({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`card${wide ? ' wide' : ''}`}>
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function Delta({ now, before }: { now: number; before: number | null }) {
  const c = change(now, before)
  if (!c) return null
  // Celebrate gains; show drops in plain grey, never red.
  return <div className={`delta${c.up ? ' up' : ''}`}>{c.text}</div>
}

/**
 * Stage-1 stats screen: one card per story chapter, so we can check the
 * numbers before designing the real story cards and poster.
 */
export function SummaryView({ summary: s, units }: Props) {
  const prev = s.previous.available
  const dist = distance(s.distance.totalKm, units)
  const top5 = s.sportMix.types.slice(0, 5)
  const maxMin = top5[0]?.minutes ?? 1

  return (
    <div className="grid">
      <Card title="Your year in one number">
        <div className="big">
          {fmtInt(s.exercise.totalMinutes)}
          <small>exercise minutes</small>
        </div>
        <div className="line">That's {fmt(s.exercise.fullDays, 1)} full days of moving, {s.exercise.dailyAverage} min a day on average.</div>
        {prev && <Delta now={s.exercise.totalMinutes} before={s.exercise.previousTotalMinutes} />}
      </Card>

      <Card title="Rings">
        <div className="big">
          {s.rings.allClosedDays}
          <small>days all three closed</small>
        </div>
        <div className="line">
          Longest streak: {s.rings.longestStreak.days} days
          {s.rings.longestStreak.start && ` (${shortDate(s.rings.longestStreak.start)} to ${shortDate(s.rings.longestStreak.end!)})`}
        </div>
        <div className="sub">
          Move {s.rings.moveClosedDays} · Exercise {s.rings.exerciseClosedDays} · Stand {s.rings.standClosedDays} of {s.rings.daysTracked} days
        </div>
        {s.rings.previous && <Delta now={s.rings.allClosedDays} before={s.rings.previous.allClosedDays} />}
      </Card>

      <Card title="365 days" wide>
        <Heatmap days={s.heatmap} />
        <div className="sub">Each square is a day; brighter means more exercise minutes.</div>
      </Card>

      {top5.length > 0 && (
        <Card title="Your sport mix">
          <div className="big">
            {s.sportMix.totalSessions}
            <small>workouts</small>
          </div>
          <div className="bars">
            {top5.map((t) => (
              <div className="row" key={t.label}>
                <span>{t.label}</span>
                <div className="track">
                  <div className="fill" style={{ width: `${(t.minutes / maxMin) * 100}%` }} />
                </div>
                <span className="sub">
                  {t.sessions} · {fmt(t.minutes / 60)} h
                </span>
              </div>
            ))}
          </div>
          {s.sportMix.firstHalfTop && s.sportMix.secondHalfTop && s.sportMix.firstHalfTop !== s.sportMix.secondHalfTop && (
            <div className="line">
              Turning point: {s.sportMix.firstHalfTop} led the first half, {s.sportMix.secondHalfTop} took over the second.
            </div>
          )}
        </Card>
      )}

      {s.distance.totalKm > 0 && (
        <Card title="Out there">
          <div className="big">
            {dist.value}
            <small>{dist.unit} in workouts</small>
          </div>
          {s.distance.longestDistance && (
            <div className="line">
              Farthest: {distance(s.distance.longestDistance.km, units, 1).value} {dist.unit} {s.distance.longestDistance.label.toLowerCase()} on{' '}
              {shortDate(s.distance.longestDistance.date)}
            </div>
          )}
          {s.distance.longestWorkout && (
            <div className="sub">
              Longest session: {hoursMinutes(s.distance.longestWorkout.minutes / 60)} of {s.distance.longestWorkout.label.toLowerCase()} on{' '}
              {shortDate(s.distance.longestWorkout.date)}
            </div>
          )}
          {prev && <Delta now={s.distance.totalKm} before={s.distance.previousTotalKm} />}
        </Card>
      )}

      {s.steps && (
        <Card title="Steps">
          <div className="big">
            {fmtInt(s.steps.dailyAverage)}
            <small>a day</small>
          </div>
          <div className="line">
            Best day: {fmtInt(s.steps.bestDay.steps)} on {shortDate(s.steps.bestDay.date)}
          </div>
          <div className="sub">
            {s.steps.daysOverBenchmark} days over {fmtInt(s.steps.benchmark)}, the level linked with most of the health benefit
          </div>
          {prev && <Delta now={s.steps.dailyAverage} before={s.steps.previousDailyAverage} />}
        </Card>
      )}

      {s.vo2max && (
        <Card title="Your engine (VO2 max)">
          <div className="big">
            {fmt(s.vo2max.end, 1)}
            <small>mL/kg/min</small>
          </div>
          <div className="line">
            Started at {fmt(s.vo2max.start, 1)}, peaked at {fmt(s.vo2max.peak.value, 1)} in {monthName(s.vo2max.peak.month)}
          </div>
          {s.vo2max.percentile && (
            <div className="sub">
              Higher than about {s.vo2max.percentile.percentile}% of {s.vo2max.percentile.sex === 'male' ? 'men' : 'women'} aged{' '}
              {s.vo2max.percentile.ageBand} (FRIEND lab norms; the watch's number is an estimate)
            </div>
          )}
        </Card>
      )}

      {s.sleep && (
        <Card title="Your nights">
          <div className="big">
            {hoursMinutes(s.sleep.averageHours)}
            <small>average sleep</small>
          </div>
          <div className="line">
            {fmt(s.sleep.shareAtLeast7h * 100)}% of nights reached {s.sleep.guidelineHours} hours
          </div>
          <div className="sub">
            Usual bedtime {clock(s.sleep.averageBedtimeMinutes)}, give or take {s.sleep.bedtimeSpreadMinutes} min
            {s.sleep.deepShare !== null && ` · Deep ${fmt(s.sleep.deepShare * 100)}% · REM ${fmt(s.sleep.remShare! * 100)}%`}
          </div>
          {prev && <Delta now={s.sleep.averageHours} before={s.sleep.previousAverageHours} />}
        </Card>
      )}

      {s.weight && (
        <Card title="Your weight">
          <div className="big">
            {weight(s.weight.endKg, units).value}
            <small>{weight(s.weight.endKg, units).unit}</small>
          </div>
          <div className="line">
            From {weight(s.weight.startKg, units).value} at the start of the year (7-day average)
          </div>
          <div className="sub">{s.weight.weighIns} weigh-ins. Turn off “Show my weight” above to hide it everywhere.</div>
        </Card>
      )}
    </div>
  )
}
