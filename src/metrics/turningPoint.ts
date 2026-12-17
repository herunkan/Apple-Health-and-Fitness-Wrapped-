import type { WorkoutSummary } from '../parser/types'
import { workoutLabel } from './workoutTypes'

export interface TurningPoint {
  /** `YYYY-MM` when the new type took over. */
  month: string
  from: string
  to: string
  /** The new type's share of workout time that month, 0 to 1. */
  share: number
}

/** Months need at least this many workouts to count. */
const MIN_WORKOUTS_PER_MONTH = 3

/**
 * The biggest shift in the year: a month where a different workout type took
 * the top spot by time and kept it the following month. When several qualify
 * we pick the one with the biggest jump in share.
 */
export function findTurningPoint(workouts: WorkoutSummary[]): TurningPoint | null {
  const months = new Map<string, Map<string, number>>()
  const counts = new Map<string, number>()
  for (const w of workouts) {
    const m = w.date.slice(0, 7)
    counts.set(m, (counts.get(m) ?? 0) + 1)
    let byType = months.get(m)
    if (!byType) months.set(m, (byType = new Map()))
    const label = workoutLabel(w.type)
    byType.set(label, (byType.get(label) ?? 0) + w.durationMinutes)
  }

  const rows = [...months.entries()]
    .filter(([m]) => (counts.get(m) ?? 0) >= MIN_WORKOUTS_PER_MONTH)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, byType]) => {
      const total = [...byType.values()].reduce((s, v) => s + v, 0)
      const shares = new Map([...byType].map(([k, v]) => [k, v / total]))
      const top = [...shares].sort((a, b) => b[1] - a[1])[0][0]
      return { month, shares, top }
    })

  let best: (TurningPoint & { gain: number }) | null = null
  for (let i = 1; i < rows.length - 1; i++) {
    const prev = rows[i - 1]
    const cur = rows[i]
    const next = rows[i + 1]
    if (cur.top === prev.top || next.top !== cur.top) continue
    // Returning to what you usually did after a one-month detour isn't a shift.
    if (cur.top === dominantTop(rows.slice(0, i))) continue
    const share = cur.shares.get(cur.top) ?? 0
    const gain = share - (prev.shares.get(cur.top) ?? 0)
    if (!best || gain > best.gain) best = { month: cur.month, from: prev.top, to: cur.top, share, gain }
  }
  if (!best) return null
  const { gain: _gain, ...tp } = best
  void _gain
  return { ...tp, share: Math.round(tp.share * 100) / 100 }
}

function dominantTop(rows: { top: string }[]): string | null {
  const counts = new Map<string, number>()
  for (const r of rows) counts.set(r.top, (counts.get(r.top) ?? 0) + 1)
  let best: string | null = null
  let n = 0
  for (const [k, v] of counts) if (v > n) [best, n] = [k, v]
  return best
}
