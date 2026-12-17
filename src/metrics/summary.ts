/**
 * Pure functions that turn the daily model into the numbers for one period.
 * No I/O and no dates from the system clock, so everything is unit-testable.
 */
import { addDays, daysBetween, eachDay } from '../parser/dates'
import type { ActivityDay, HealthModel, SleepNight, WorkoutSummary } from '../parser/types'
import { STEPS_BENCHMARK, SLEEP_GUIDELINE_HOURS, vo2Percentile, type Vo2Percentile } from './norms'
import { choosePersona, type PersonaResult } from './persona'
import { bestEfforts, type BestEfforts } from './routes'
import { findTurningPoint, type TurningPoint } from './turningPoint'
import { workoutLabel } from './workoutTypes'

export interface Period {
  id: string
  label: string
  /** Inclusive `YYYY-MM-DD` bounds. */
  start: string
  end: string
}

/** Minimum days of activity data in the prior period before we show "vs last year". */
export const MIN_PREVIOUS_DAYS = 60

/**
 * When this year and last year cover a different number of tracked days by
 * more than this share (for example the watch arrived in September), totals
 * are compared at the same daily pace instead of raw.
 */
export const PACE_COMPARISON_THRESHOLD = 0.2

// -------------------------------------------------------------------- periods

function dataDates(model: HealthModel): string[] {
  const dates: string[] = []
  for (const a of model.activity) if (hasActivity(a)) dates.push(a.date)
  for (const w of model.workouts) dates.push(w.date)
  // iPhone-only people have no rings or workouts, but still steps and sleep.
  for (const d of model.steps) dates.push(d.date)
  for (const n of model.sleep) dates.push(n.date)
  return dates
}

/** Calendar years that have data, newest first, plus "Last 12 months". */
export function availablePeriods(model: HealthModel): Period[] {
  const years = new Set(dataDates(model).map((d) => d.slice(0, 4)))
  const periods: Period[] = [...years]
    .sort()
    .reverse()
    .map((y) => ({ id: y, label: y, start: `${y}-01-01`, end: `${y}-12-31` }))
  const end = model.exportDate ?? lastDataDate(model)
  if (end) periods.push({ id: 'last-12', label: 'Last 12 months', start: addDays(end, -364), end })
  return periods
}

/**
 * Which period to open with.
 *  - In November or December (wrap season) show the current year.
 *  - Otherwise show the last complete year.
 *  - If that year has under ~6 months of data (new watch), use the last 12 months.
 */
export function defaultPeriod(model: HealthModel): Period {
  const periods = availablePeriods(model)
  const end = model.exportDate ?? lastDataDate(model) ?? '1970-01-01'
  const year = +end.slice(0, 4)
  const month = +end.slice(5, 7)
  const wanted = String(month >= 11 ? year : year - 1)
  const p = periods.find((x) => x.id === wanted)
  const rolling = periods.find((x) => x.id === 'last-12')!
  const days = p ? model.activity.filter((a) => a.date >= p.start && a.date <= p.end && hasActivity(a)).length : 0
  const pick = p && days >= 180 ? p : (rolling ?? periods[0])
  // Someone who stopped wearing the watch a while ago would get an empty
  // "last 12 months"; show their most recent year that has real data instead.
  const dates = [...new Set(dataDates(model))]
  const count = (x: Period) => dates.filter((d) => d >= x.start && d <= x.end).length
  if (count(pick) >= MIN_DAYS_TO_SHOW) return pick
  const years = periods.filter((x) => x.id !== 'last-12')
  return years.find((x) => count(x) >= MIN_DAYS_TO_SHOW) ?? [...periods].sort((a, b) => count(b) - count(a))[0]
}

/** A period with fewer days of data than this isn't worth opening on. */
const MIN_DAYS_TO_SHOW = 14

function lastDataDate(model: HealthModel): string | null {
  const d = dataDates(model)
  return d.length ? d.reduce((a, b) => (a > b ? a : b)) : null
}

/** Same length period, one year earlier. */
export function previousPeriod(p: Period): Period {
  const shift = (d: string) => `${+d.slice(0, 4) - 1}${d.slice(4)}`.replace('-02-29', '-02-28')
  return { id: `${p.id}-prev`, label: /^\d{4}$/.test(p.id) ? String(+p.id - 1) : 'Year before', start: shift(p.start), end: shift(p.end) }
}

// -------------------------------------------------------------------- summary

export interface YearSummary {
  period: Period
  /** The period's last day that actually has data (the year may still be running). */
  dataThrough: string | null
  previous: {
    period: Period
    available: boolean
    daysTracked: number
    /** True when last year's totals were scaled to this year's tracked days. */
    paceAdjusted: boolean
  }
  exercise: { totalMinutes: number; fullDays: number; dailyAverage: number; previousTotalMinutes: number | null }
  rings: RingsSummary
  heatmap: { date: string; exerciseMinutes: number | null }[]
  sportMix: SportMix
  distance: DistanceSummary
  steps: StepsSummary | null
  vo2max: Vo2Summary | null
  sleep: SleepSummary | null
  weight: WeightSummary | null
  turningPoint: TurningPoint | null
  /** Fastest 1 km / 5 km on GPS runs; null without route files. */
  bestEfforts: BestEfforts | null
  /** One row per month of the period, for the poster's charts. */
  monthly: MonthRow[]
  persona: PersonaResult
}

export interface MonthRow {
  month: string
  exerciseMinutes: number
  /** Workout minutes by activity label. */
  workoutMinutes: Record<string, number>
  sleepHours: number | null
  vo2max: number | null
  stepsPerDay: number | null
  weightKg: number | null
}

export interface RingsSummary {
  daysTracked: number
  allClosedDays: number
  moveClosedDays: number
  exerciseClosedDays: number
  standClosedDays: number
  longestStreak: { days: number; start: string | null; end: string | null }
  previous: { allClosedDays: number; longestStreak: number } | null
}

export interface SportType {
  type: string
  label: string
  sessions: number
  minutes: number
  distanceKm: number
}

export interface SportMix {
  totalSessions: number
  /** Before pace adjustment; see YearSummary.previous. */
  previousTotalSessions: number | null
  totalMinutes: number
  /** All types, sorted by minutes. Show the top 5. */
  types: SportType[]
  previousTop: SportType[] | null
  /** Top type in the first and second half of the period. */
  firstHalfTop: string | null
  secondHalfTop: string | null
}

export interface DistanceSummary {
  totalKm: number
  previousTotalKm: number | null
  longestWorkout: { label: string; date: string; minutes: number } | null
  longestDistance: { label: string; date: string; km: number } | null
}

export interface StepsSummary {
  dailyAverage: number
  daysTracked: number
  daysOverBenchmark: number
  benchmark: number
  bestDay: { date: string; steps: number }
  previousDailyAverage: number | null
}

export interface Vo2Summary {
  readings: number
  start: number
  end: number
  peak: { value: number; month: string }
  monthly: { month: string; median: number }[]
  percentile: Vo2Percentile | null
}

export interface SleepSummary {
  nights: number
  averageHours: number
  shareAtLeast7h: number
  guidelineHours: number
  stagedNights: number
  deepShare: number | null
  remShare: number | null
  /** Average bedtime, minutes from midnight (negative = evening before). */
  averageBedtimeMinutes: number
  /** Standard deviation of bedtime, minutes. */
  bedtimeSpreadMinutes: number
  previousAverageHours: number | null
}

export interface WeightSummary {
  weighIns: number
  startKg: number
  endKg: number
  minKg: number
  maxKg: number
  /** 7-day moving average, one point per weigh-in day. */
  trend: { date: string; kg: number }[]
}

export function computeSummary(model: HealthModel, period: Period): YearSummary {
  const prevPeriod = previousPeriod(period)
  const inP = <T extends { date: string }>(xs: T[], p: Period) => xs.filter((x) => x.date >= p.start && x.date <= p.end)

  const activity = inP(model.activity, period).filter(hasActivity)
  const prevActivity = inP(model.activity, prevPeriod).filter(hasActivity)
  const hasPrev = prevActivity.length >= MIN_PREVIOUS_DAYS

  const workouts = inP(model.workouts, period)
  const prevWorkouts = inP(model.workouts, prevPeriod)

  const allDates = [...activity.map((a) => a.date), ...workouts.map((w) => w.date)]
  const dataThrough = allDates.length ? allDates.reduce((a, b) => (a > b ? a : b)) : null

  const exerciseTotal = sum(activity.map((a) => a.exerciseMinutes))

  // Scale last year's totals when the two periods cover very different spans.
  const curDays = activity.length
  const prevDays = prevActivity.length
  const paceAdjusted = hasPrev && curDays > 0 && Math.abs(curDays - prevDays) / Math.max(curDays, prevDays) > PACE_COMPARISON_THRESHOLD
  const scale = paceAdjusted ? curDays / prevDays : 1
  const scaled = (v: number, digits = 0) => round(v * scale, digits)

  const rings = ringsSummary(activity, hasPrev ? prevActivity : null)
  if (rings.previous) rings.previous.allClosedDays = scaled(rings.previous.allClosedDays)
  const distance = distanceSummary(workouts, hasPrev ? prevWorkouts : null)
  if (distance.previousTotalKm !== null) distance.previousTotalKm = scaled(distance.previousTotalKm, 1)

  const summary: Omit<YearSummary, 'persona'> = {
    period,
    dataThrough,
    previous: { period: prevPeriod, available: hasPrev, daysTracked: prevDays, paceAdjusted },
    exercise: {
      totalMinutes: Math.round(exerciseTotal),
      fullDays: round(exerciseTotal / 1440, 1),
      dailyAverage: activity.length ? Math.round(exerciseTotal / activity.length) : 0,
      previousTotalMinutes: hasPrev ? scaled(sum(prevActivity.map((a) => a.exerciseMinutes))) : null,
    },
    rings,
    heatmap: heatmap(activity, period),
    sportMix: (() => {
      const m = sportMix(workouts, hasPrev ? prevWorkouts : null, period)
      if (m.previousTotalSessions !== null) m.previousTotalSessions = scaled(m.previousTotalSessions)
      return m
    })(),
    distance,
    steps: stepsSummary(inP(model.steps, period), hasPrev ? inP(model.steps, prevPeriod) : null),
    vo2max: vo2Summary(model, inP(model.vo2max, period), period),
    sleep: sleepSummary(inP(model.sleep, period), hasPrev ? inP(model.sleep, prevPeriod) : null),
    weight: weightSummary(inP(model.weightKg, period)),
    turningPoint: findTurningPoint({ activity, workouts, steps: inP(model.steps, period), sleep: inP(model.sleep, period) }),
    bestEfforts: bestEfforts(inP(model.routes ?? [], period), hasPrev ? inP(model.routes ?? [], prevPeriod) : null),
    monthly: monthlyRows(period, activity, workouts, inP(model.sleep, period), inP(model.vo2max, period), inP(model.steps, period), inP(model.weightKg, period)),
  }
  return { ...summary, persona: choosePersona(summary, workouts) }
}

// ---------------------------------------------------------------------- rings

/**
 * A day counts as tracked when a watch was worn. iPhone-only days (before
 * someone got a watch) have Move calories but no Stand hours or Exercise.
 */
export function hasActivity(a: ActivityDay): boolean {
  return a.exerciseMinutes > 0 || a.standHours > 0
}

export function ringsClosed(a: ActivityDay): { move: boolean; exercise: boolean; stand: boolean } {
  // Some people (for example kids) have a Move *time* goal instead of calories.
  const move = a.moveMinutesGoal > 0 ? a.moveMinutes >= a.moveMinutesGoal : a.moveKcalGoal > 0 && a.moveKcal >= a.moveKcalGoal
  const exercise = a.exerciseGoal > 0 && a.exerciseMinutes >= a.exerciseGoal
  const stand = a.standGoal > 0 && a.standHours >= a.standGoal
  return { move, exercise, stand }
}

function ringsSummary(days: ActivityDay[], prev: ActivityDay[] | null): RingsSummary {
  let move = 0
  let exercise = 0
  let stand = 0
  const closedDates: string[] = []
  for (const d of days) {
    const r = ringsClosed(d)
    if (r.move) move++
    if (r.exercise) exercise++
    if (r.stand) stand++
    if (r.move && r.exercise && r.stand) closedDates.push(d.date)
  }
  const prevClosed = prev?.filter((d) => {
    const r = ringsClosed(d)
    return r.move && r.exercise && r.stand
  })
  return {
    daysTracked: days.length,
    allClosedDays: closedDates.length,
    moveClosedDays: move,
    exerciseClosedDays: exercise,
    standClosedDays: stand,
    longestStreak: longestStreak(closedDates),
    previous: prev && prevClosed ? { allClosedDays: prevClosed.length, longestStreak: longestStreak(prevClosed.map((d) => d.date)).days } : null,
  }
}

/** Longest run of consecutive calendar dates in a sorted list. */
export function longestStreak(sortedDates: string[]): { days: number; start: string | null; end: string | null } {
  let best = { days: 0, start: null as string | null, end: null as string | null }
  let runStart = ''
  let runLen = 0
  let prev = ''
  for (const d of sortedDates) {
    if (prev && daysBetween(prev, d) === 1) runLen++
    else {
      runStart = d
      runLen = 1
    }
    if (runLen > best.days) best = { days: runLen, start: runStart, end: d }
    prev = d
  }
  return best
}

function heatmap(days: ActivityDay[], period: Period): YearSummary['heatmap'] {
  const byDate = new Map(days.map((d) => [d.date, d.exerciseMinutes]))
  return eachDay(period.start, period.end).map((date) => ({ date, exerciseMinutes: byDate.get(date) ?? null }))
}

// ------------------------------------------------------------------ workouts

function groupTypes(workouts: WorkoutSummary[]): SportType[] {
  const map = new Map<string, SportType>()
  for (const w of workouts) {
    const label = workoutLabel(w.type)
    let t = map.get(label)
    if (!t) {
      t = { type: w.type, label, sessions: 0, minutes: 0, distanceKm: 0 }
      map.set(label, t)
    }
    t.sessions++
    t.minutes += w.durationMinutes
    t.distanceKm += w.distanceKm ?? 0
  }
  return [...map.values()]
    .map((t) => ({ ...t, minutes: Math.round(t.minutes), distanceKm: round(t.distanceKm, 1) }))
    .sort((a, b) => b.minutes - a.minutes)
}

function sportMix(workouts: WorkoutSummary[], prev: WorkoutSummary[] | null, period: Period): SportMix {
  const mid = addDays(period.start, Math.floor(daysBetween(period.start, period.end) / 2))
  const top = (ws: WorkoutSummary[]) => groupTypes(ws)[0]?.label ?? null
  return {
    totalSessions: workouts.length,
    previousTotalSessions: prev ? prev.length : null,
    totalMinutes: Math.round(sum(workouts.map((w) => w.durationMinutes))),
    types: groupTypes(workouts),
    previousTop: prev ? groupTypes(prev).slice(0, 5) : null,
    firstHalfTop: top(workouts.filter((w) => w.date <= mid)),
    secondHalfTop: top(workouts.filter((w) => w.date > mid)),
  }
}

function distanceSummary(workouts: WorkoutSummary[], prev: WorkoutSummary[] | null): DistanceSummary {
  let longest: WorkoutSummary | null = null
  let farthest: WorkoutSummary | null = null
  for (const w of workouts) {
    if (!longest || w.durationMinutes > longest.durationMinutes) longest = w
    if (w.distanceKm && (!farthest || w.distanceKm > (farthest.distanceKm ?? 0))) farthest = w
  }
  return {
    totalKm: round(sum(workouts.map((w) => w.distanceKm ?? 0)), 1),
    previousTotalKm: prev ? round(sum(prev.map((w) => w.distanceKm ?? 0)), 1) : null,
    longestWorkout: longest ? { label: workoutLabel(longest.type), date: longest.date, minutes: Math.round(longest.durationMinutes) } : null,
    longestDistance: farthest ? { label: workoutLabel(farthest.type), date: farthest.date, km: round(farthest.distanceKm!, 2) } : null,
  }
}

// --------------------------------------------------------------------- steps

function stepsSummary(days: { date: string; value: number }[], prev: { date: string; value: number }[] | null): StepsSummary | null {
  const tracked = days.filter((d) => d.value > 0)
  if (tracked.length < 30) return null
  const best = tracked.reduce((a, b) => (b.value > a.value ? b : a))
  const prevTracked = prev?.filter((d) => d.value > 0) ?? []
  return {
    dailyAverage: Math.round(sum(tracked.map((d) => d.value)) / tracked.length),
    daysTracked: tracked.length,
    daysOverBenchmark: tracked.filter((d) => d.value >= STEPS_BENCHMARK).length,
    benchmark: STEPS_BENCHMARK,
    bestDay: { date: best.date, steps: best.value },
    previousDailyAverage: prevTracked.length >= 30 ? Math.round(sum(prevTracked.map((d) => d.value)) / prevTracked.length) : null,
  }
}

// ------------------------------------------------------------------- VO2 max

function vo2Summary(model: HealthModel, readings: { date: string; value: number }[], period: Period): Vo2Summary | null {
  if (readings.length < 3) return null
  const byMonth = new Map<string, number[]>()
  for (const r of readings) {
    const m = r.date.slice(0, 7)
    const list = byMonth.get(m)
    if (list) list.push(r.value)
    else byMonth.set(m, [r.value])
  }
  const monthly = [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, vs]) => ({ month, median: round(median(vs), 1) }))
  const peak = monthly.reduce((a, b) => (b.median > a.median ? b : a))
  const end = monthly[monthly.length - 1].median
  const age = ageAt(model.me.dateOfBirth, period.end)
  return {
    readings: readings.length,
    start: monthly[0].median,
    end,
    peak: { value: peak.median, month: peak.month },
    monthly,
    percentile: vo2Percentile(end, age, model.me.sex),
  }
}

export function ageAt(dob: string | null, date: string): number | null {
  if (!dob) return null
  let age = +date.slice(0, 4) - +dob.slice(0, 4)
  if (date.slice(5) < dob.slice(5)) age--
  return age >= 0 && age < 120 ? age : null
}

// --------------------------------------------------------------------- sleep

function sleepSummary(nights: SleepNight[], prev: SleepNight[] | null): SleepSummary | null {
  // Ignore naps and partial nights when they ended up as the only record of a date.
  const real = nights.filter((n) => n.asleepMinutes >= 180)
  if (real.length < 14) return null
  const hours = real.map((n) => n.asleepMinutes / 60)
  const staged = real.filter((n) => n.staged)
  const stagedAsleep = sum(staged.map((n) => n.coreMinutes + n.deepMinutes + n.remMinutes))
  const bedtimes = real.map((n) => n.bedtimeMinutes)
  const prevReal = prev?.filter((n) => n.asleepMinutes >= 180) ?? []
  return {
    nights: real.length,
    averageHours: round(mean(hours), 2),
    shareAtLeast7h: round(hours.filter((h) => h >= SLEEP_GUIDELINE_HOURS).length / real.length, 3),
    guidelineHours: SLEEP_GUIDELINE_HOURS,
    stagedNights: staged.length,
    deepShare: stagedAsleep > 0 ? round(sum(staged.map((n) => n.deepMinutes)) / stagedAsleep, 3) : null,
    remShare: stagedAsleep > 0 ? round(sum(staged.map((n) => n.remMinutes)) / stagedAsleep, 3) : null,
    averageBedtimeMinutes: Math.round(mean(bedtimes)),
    bedtimeSpreadMinutes: Math.round(stdDev(bedtimes)),
    previousAverageHours: prevReal.length >= 14 ? round(mean(prevReal.map((n) => n.asleepMinutes / 60)), 2) : null,
  }
}

// -------------------------------------------------------------------- weight

function weightSummary(days: { date: string; value: number }[]): WeightSummary | null {
  if (days.length < 4) return null
  const trend = days.map((d, i) => {
    const from = addDays(d.date, -6)
    const window: number[] = []
    for (let j = i; j >= 0 && days[j].date >= from; j--) window.push(days[j].value)
    return { date: d.date, kg: round(mean(window), 2) }
  })
  const values = days.map((d) => d.value)
  return {
    weighIns: days.length,
    startKg: trend[0].kg,
    endKg: trend[trend.length - 1].kg,
    minKg: round(Math.min(...values), 2),
    maxKg: round(Math.max(...values), 2),
    trend,
  }
}

// ------------------------------------------------------------------- monthly

function monthlyRows(
  period: Period,
  activity: ActivityDay[],
  workouts: WorkoutSummary[],
  sleep: SleepNight[],
  vo2: { date: string; value: number }[],
  steps: { date: string; value: number }[],
  weights: { date: string; value: number }[],
): MonthRow[] {
  const rows = new Map<string, MonthRow & { sleepSum: number; nights: number; vo2s: number[]; stepList: number[]; kgs: number[] }>()
  for (let d = period.start.slice(0, 7); d <= period.end.slice(0, 7); d = addDays(`${d}-28`, 7).slice(0, 7)) {
    rows.set(d, { month: d, exerciseMinutes: 0, workoutMinutes: {}, sleepHours: null, vo2max: null, stepsPerDay: null, weightKg: null, sleepSum: 0, nights: 0, vo2s: [], stepList: [], kgs: [] })
  }
  for (const a of activity) {
    const r = rows.get(a.date.slice(0, 7))
    if (r) r.exerciseMinutes += a.exerciseMinutes
  }
  for (const w of workouts) {
    const r = rows.get(w.date.slice(0, 7))
    if (!r) continue
    const label = workoutLabel(w.type)
    r.workoutMinutes[label] = (r.workoutMinutes[label] ?? 0) + w.durationMinutes
  }
  for (const n of sleep) {
    const r = rows.get(n.date.slice(0, 7))
    if (r && n.asleepMinutes >= 180) {
      r.sleepSum += n.asleepMinutes / 60
      r.nights++
    }
  }
  for (const v of vo2) rows.get(v.date.slice(0, 7))?.vo2s.push(v.value)
  for (const v of steps) if (v.value > 0) rows.get(v.date.slice(0, 7))?.stepList.push(v.value)
  for (const v of weights) rows.get(v.date.slice(0, 7))?.kgs.push(v.value)
  return [...rows.values()].map(({ sleepSum, nights, vo2s, stepList, kgs, ...r }) => ({
    ...r,
    exerciseMinutes: Math.round(r.exerciseMinutes),
    workoutMinutes: Object.fromEntries(Object.entries(r.workoutMinutes).map(([k, v]) => [k, Math.round(v)])),
    stepsPerDay: stepList.length >= 15 ? Math.round(mean(stepList)) : null,
    weightKg: kgs.length ? round(mean(kgs), 2) : null,
    sleepHours: nights >= 7 ? round(sleepSum / nights, 2) : null,
    vo2max: vo2s.length ? round(median(vo2s), 1) : null,
  }))
}

// ------------------------------------------------------------------- helpers

function sum(xs: number[]): number {
  let s = 0
  for (const x of xs) s += x
  return s
}
function mean(xs: number[]): number {
  return xs.length ? sum(xs) / xs.length : 0
}
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
function stdDev(xs: number[]): number {
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)))
}
function round(v: number, digits: number): number {
  const f = 10 ** digits
  return Math.round(v * f) / f
}
