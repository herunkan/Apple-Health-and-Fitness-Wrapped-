import type { WorkoutRoute } from '../parser/types'
import { workoutLabel } from './workoutTypes'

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

export interface RouteArt {
  shape: [number, number][]
  label: string
  distanceKm: number
  date: string
}

/**
 * Up to `count` route shapes for the poster: longest first, skipping routes
 * that look almost the same as one already picked (the same loop run often).
 */
export function pickRouteArt(routes: WorkoutRoute[], count = 12): RouteArt[] {
  const picked: RouteArt[] = []
  const sorted = routes.filter((r) => r.shape.length >= 10).sort((a, b) => b.distanceKm - a.distanceKm)
  for (const r of sorted) {
    if (picked.some((p) => shapeDistance(p.shape, r.shape) < 0.06)) continue
    picked.push({ shape: r.shape, label: workoutLabel(r.type), distanceKm: r.distanceKm, date: r.date })
    if (picked.length === count) break
  }
  return picked
}

/** Mean distance between two shapes, sampled at the same fractions (also tries one reversed). */
function shapeDistance(a: [number, number][], b: [number, number][]): number {
  const n = 30
  let fwd = 0
  let rev = 0
  for (let i = 0; i < n; i++) {
    const pa = a[Math.floor((i / (n - 1)) * (a.length - 1))]
    const pb = b[Math.floor((i / (n - 1)) * (b.length - 1))]
    const pr = b[Math.floor(((n - 1 - i) / (n - 1)) * (b.length - 1))]
    fwd += Math.hypot(pa[0] - pb[0], pa[1] - pb[1])
    rev += Math.hypot(pa[0] - pr[0], pa[1] - pr[1])
  }
  return Math.min(fwd, rev) / n
}

/** 1,234 seconds -> "20:34"; an hour or more -> "1:02:03". */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
