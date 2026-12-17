import { describe, expect, it } from 'vitest'
import type { WorkoutRoute } from '../parser/types'
import { bestEfforts, formatDuration, pickRouteArt } from './routes'

const route = (p: Partial<WorkoutRoute>): WorkoutRoute => ({
  date: '2026-03-01',
  type: 'HKWorkoutActivityTypeRunning',
  distanceKm: 6,
  best1kSeconds: 300,
  best5kSeconds: 1600,
  shape: [],
  ...p,
})

describe('best efforts', () => {
  it('only counts runs, and skips impossible times', () => {
    const b = bestEfforts(
      [
        route({ best1kSeconds: 280, date: '2026-04-02' }),
        route({ type: 'HKWorkoutActivityTypeCycling', best1kSeconds: 90, best5kSeconds: 500 }),
        route({ best1kSeconds: 100 }), // GPS glitch
      ],
      [route({ best1kSeconds: 290, best5kSeconds: 1500 })],
    )
    expect(b?.oneK).toEqual({ seconds: 280, date: '2026-04-02' })
    expect(b?.fiveK?.seconds).toBe(1600)
    expect(b?.previousOneK).toBe(290)
    expect(b?.previousFiveK).toBe(1500)
  })

  it('formats durations', () => {
    expect(formatDuration(1501)).toBe('25:01')
    expect(formatDuration(3723)).toBe('1:02:03')
  })
})

describe('route art', () => {
  const line = (k: number): [number, number][] => Array.from({ length: 20 }, (_, i) => [i / 19, (k * i) / 19])
  it('picks longest first and skips near-duplicate shapes', () => {
    const art = pickRouteArt([
      route({ distanceKm: 5, shape: line(0) }),
      route({ distanceKm: 9, shape: line(1) }),
      route({ distanceKm: 8, shape: line(0.01) }),
      route({ distanceKm: 7, shape: line(0.98) }), // same as the 9 km one
    ])
    expect(art.map((a) => a.distanceKm)).toEqual([9, 8])
  })
})
