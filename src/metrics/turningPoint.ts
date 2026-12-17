import type { ActivityDay, DailyValue, SleepNight, WorkoutSummary } from '../parser/types'

/** A month-over-month change at least this big (60%) counts as a turning point. */
export const TURNING_POINT_THRESHOLD = 0.6

/** Months need this many tracked days to be compared, so a half month can't fake a shift. */
const MIN_DAYS_PER_MONTH = 20

export type TurningMetric = 'exercise' | 'workouts' | 'distance' | 'steps' | 'sleep'

export interface TurningPoint {
  metric: TurningMetric
  /** `YYYY-MM` of the month that changed, and of the month before it. */
  month: string
  previousMonth: string
  /** Monthly averages, in the metric's unit (see `unit`). */
  before: number
  after: number
  /** Relative change, for example 0.85 for +85% or -0.7 for -70%. */
  change: number
  unit: 'min/day' | 'workouts/week' | 'km/week' | 'steps/day' | 'h/night'
}

interface Inputs {
  activity: ActivityDay[]
  workouts: WorkoutSummary[]
  steps: DailyValue[]
  sleep: SleepNight[]
}

interface Month {
  exerciseSum: number
  trackedDays: number
  workouts: number
  km: number
  stepSum: number
  stepDays: number
  sleepSum: number
  nights: number
}

/**
 * The biggest shift of the year: compare each month's average with the
 * month before, across several metrics, and keep the largest change of 60%
 * or more. Averages (per day, per week) are used rather than totals, so a
 * 31-day month doesn't beat a 30-day one just by being longer.
 */
export function findTurningPoint({ activity, workouts, steps, sleep }: Inputs): TurningPoint | null {
  const months = new Map<string, Month>()
  const get = (date: string) => {
    const k = date.slice(0, 7)
    let m = months.get(k)
    if (!m) months.set(k, (m = { exerciseSum: 0, trackedDays: 0, workouts: 0, km: 0, stepSum: 0, stepDays: 0, sleepSum: 0, nights: 0 }))
    return m
  }
  for (const a of activity) {
    const m = get(a.date)
    m.exerciseSum += a.exerciseMinutes
    m.trackedDays++
  }
  for (const w of workouts) {
    const m = get(w.date)
    m.workouts++
    m.km += w.distanceKm ?? 0
  }
  for (const s of steps) {
    if (s.value <= 0) continue
    const m = get(s.date)
    m.stepSum += s.value
    m.stepDays++
  }
  for (const n of sleep) {
    if (n.asleepMinutes < 180) continue
    const m = get(n.date)
    m.sleepSum += n.asleepMinutes / 60
    m.nights++
  }

  // Each metric: how to average a month, and when a month has enough data.
  const metrics: {
    metric: TurningMetric
    unit: TurningPoint['unit']
    value: (m: Month) => number
    ok: (m: Month) => boolean
    /**
     * The smaller of the two monthly averages must reach this, so going from
     * 1 km a week to 3 isn't "+200%". Growth from a tiny base isn't a shift.
     */
    floor: number
  }[] = [
    { metric: 'exercise', unit: 'min/day', value: (m) => m.exerciseSum / m.trackedDays, ok: (m) => m.trackedDays >= MIN_DAYS_PER_MONTH, floor: 10 },
    {
      metric: 'workouts',
      unit: 'workouts/week',
      value: (m) => (m.workouts / m.trackedDays) * 7,
      ok: (m) => m.trackedDays >= MIN_DAYS_PER_MONTH,
      floor: 1,
    },
    {
      metric: 'distance',
      unit: 'km/week',
      value: (m) => (m.km / m.trackedDays) * 7,
      ok: (m) => m.trackedDays >= MIN_DAYS_PER_MONTH,
      floor: 5,
    },
    { metric: 'steps', unit: 'steps/day', value: (m) => m.stepSum / m.stepDays, ok: (m) => m.stepDays >= MIN_DAYS_PER_MONTH, floor: 2000 },
    { metric: 'sleep', unit: 'h/night', value: (m) => m.sleepSum / m.nights, ok: (m) => m.nights >= 15, floor: 3 },
  ]

  const keys = [...months.keys()].sort()
  let best: TurningPoint | null = null
  for (let i = 1; i < keys.length; i++) {
    if (!isNextMonth(keys[i - 1], keys[i])) continue
    const a = months.get(keys[i - 1])!
    const b = months.get(keys[i])!
    for (const m of metrics) {
      if (!m.ok(a) || !m.ok(b)) continue
      const before = m.value(a)
      const after = m.value(b)
      if (Math.min(before, after) < m.floor) continue
      const change = (after - before) / before
      if (Math.abs(change) < TURNING_POINT_THRESHOLD) continue
      if (!best || Math.abs(change) > Math.abs(best.change)) {
        best = { metric: m.metric, unit: m.unit, month: keys[i], previousMonth: keys[i - 1], before: round(before), after: round(after), change: round(change, 3) }
      }
    }
  }
  return best
}

function isNextMonth(a: string, b: string): boolean {
  const [ya, ma] = a.split('-').map(Number)
  const [yb, mb] = b.split('-').map(Number)
  return yb * 12 + mb - (ya * 12 + ma) === 1
}

function round(v: number, digits = 1): number {
  const f = 10 ** digits
  return Math.round(v * f) / f
}
