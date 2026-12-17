import { distance, fmtInt, hoursMinutes } from '../../format'
import type { YearSummary } from '../../metrics/summary'
import type { HealthModel } from '../../parser/types'

export interface CompareRow {
  label: string
  now: string
  before: string
  /** Relative change, 0.36 = +36%. */
  change: number
}

/** Rows for the "You vs last year" card; only metrics that exist in both years. */
export function vsLastYear(s: YearSummary, units: HealthModel['units']): CompareRow[] {
  if (!s.previous.available) return []
  const rows: CompareRow[] = []
  const add = (label: string, now: number, before: number | null, show: (n: number) => string) => {
    if (before === null || before <= 0) return
    rows.push({ label, now: show(now), before: show(before), change: (now - before) / before })
  }
  add('Exercise minutes', s.exercise.totalMinutes, s.exercise.previousTotalMinutes, fmtInt)
  add('Ring-closed days', s.rings.allClosedDays, s.rings.previous?.allClosedDays ?? null, fmtInt)
  add('Workouts', s.sportMix.totalSessions, s.sportMix.previousTotalSessions, fmtInt)
  add('Distance', s.distance.totalKm, s.distance.previousTotalKm, (km) => {
    const d = distance(km, units)
    return `${d.value} ${d.unit}`
  })
  if (s.steps) add('Steps a day', s.steps.dailyAverage, s.steps.previousDailyAverage, fmtInt)
  if (s.sleep) add('Sleep a night', s.sleep.averageHours, s.sleep.previousAverageHours, hoursMinutes)
  return rows
}
