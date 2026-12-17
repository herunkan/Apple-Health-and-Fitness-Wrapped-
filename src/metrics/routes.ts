import type { WorkoutRoute } from '../parser/types'

const RUN = 'HKWorkoutActivityTypeRunning'

/** Anything faster than these is a GPS glitch or the wrong sport (world records are ~2:11/km and 12:35 for 5 km). */
const MIN_1K_SECONDS = 150
const MIN_5K_SECONDS = 720

export interface BestEffort {
  seconds: number
  date: string
}

export interface BestEfforts {
  oneK: BestEffort | null
  fiveK: BestEffort | null
  previousOneK: number | null
  previousFiveK: number | null
}

/** Fastest 1 km and 5 km on runs (GPS routes only). */
export function bestEfforts(routes: WorkoutRoute[], previous: WorkoutRoute[] | null): BestEfforts | null {
  const best = (rs: WorkoutRoute[], key: 'best1kSeconds' | 'best5kSeconds', min: number): BestEffort | null => {
    let out: BestEffort | null = null
    for (const r of rs) {
      const s = r[key]
      if (r.type !== RUN || s === null || s < min) continue
      if (!out || s < out.seconds) out = { seconds: s, date: r.date }
    }
    return out
  }
  const oneK = best(routes, 'best1kSeconds', MIN_1K_SECONDS)
  const fiveK = best(routes, 'best5kSeconds', MIN_5K_SECONDS)
  if (!oneK && !fiveK) return null
  return {
    oneK,
    fiveK,
    previousOneK: previous ? (best(previous, 'best1kSeconds', MIN_1K_SECONDS)?.seconds ?? null) : null,
    previousFiveK: previous ? (best(previous, 'best5kSeconds', MIN_5K_SECONDS)?.seconds ?? null) : null,
  }
}

/** 1,234 seconds -> "20:34"; an hour or more -> "1:02:03". */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
