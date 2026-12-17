import { describe, expect, it } from 'vitest'
import type { ActivityDay, HealthModel, WorkoutSummary } from '../parser/types'
import { vo2Percentile } from './norms'
import { availablePeriods, computeSummary, defaultPeriod, longestStreak, ringsClosed } from './summary'
import { addDays, eachDay } from '../parser/dates'

function day(date: string, exerciseMinutes: number, closed = true): ActivityDay {
  return {
    date,
    moveKcal: closed ? 500 : 100,
    moveKcalGoal: 400,
    moveMinutes: 0,
    moveMinutesGoal: 0,
    exerciseMinutes,
    exerciseGoal: 30,
    standHours: 12,
    standGoal: 12,
  }
}

function workout(date: string, type: string, minutes: number, km: number | null = null): WorkoutSummary {
  return { type: `HKWorkoutActivityType${type}`, date, start: `${date} 07:00`, hour: 7, durationMinutes: minutes, distanceKm: km, energyKcal: null }
}

function model(partial: Partial<HealthModel>): HealthModel {
  return {
    version: 1,
    exportDate: '2026-12-17',
    me: { dateOfBirth: '1996-06-01', sex: 'female' },
    units: { distance: 'km', weight: 'kg' },
    activity: [],
    workouts: [],
    steps: [],
    vo2max: [],
    weightKg: [],
    sleep: [],
    routes: [],
    stats: { recordsSeen: 0, workoutsSeen: 0, parseMs: 0 },
    ...partial,
  }
}

const Y2026 = { id: '2026', label: '2026', start: '2026-01-01', end: '2026-12-31' }

describe('rings', () => {
  it('needs all three goals met and ignores zero goals', () => {
    expect(ringsClosed(day('2026-01-01', 30))).toEqual({ move: true, exercise: true, stand: true })
    expect(ringsClosed({ ...day('2026-01-01', 30), exerciseGoal: 0 }).exercise).toBe(false)
    // Move-time goal replaces calories when set.
    expect(ringsClosed({ ...day('2026-01-01', 30, false), moveMinutes: 40, moveMinutesGoal: 30 }).move).toBe(true)
  })

  it('finds the longest streak across a month boundary', () => {
    expect(longestStreak(['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-03'])).toEqual({ days: 3, start: '2026-01-30', end: '2026-02-01' })
    expect(longestStreak([])).toEqual({ days: 0, start: null, end: null })
  })
})

describe('computeSummary', () => {
  it('counts last-day-of-month and New Year’s Eve workouts (Fitness Wrapped bug)', () => {
    const m = model({
      workouts: [workout('2026-01-31', 'Running', 30, 5), workout('2026-12-31', 'Running', 60, 10), workout('2027-01-01', 'Running', 99, 99)],
    })
    const s = computeSummary(m, Y2026)
    expect(s.sportMix.totalSessions).toBe(2)
    expect(s.distance.totalKm).toBe(15)
  })

  it('totals exercise and only compares with last year when it has 60+ days', () => {
    const thisYear = eachDay('2026-01-01', '2026-03-31').map((d) => day(d, 40))
    const fewDays = eachDay('2025-12-01', '2025-12-31').map((d) => day(d, 10))
    let s = computeSummary(model({ activity: [...fewDays, ...thisYear] }), Y2026)
    expect(s.exercise.totalMinutes).toBe(90 * 40)
    expect(s.previous.available).toBe(false)
    expect(s.exercise.previousTotalMinutes).toBeNull()

    const lastYear = eachDay('2025-01-01', '2025-03-31').map((d) => day(d, 20))
    s = computeSummary(model({ activity: [...lastYear, ...thisYear] }), Y2026)
    expect(s.previous.available).toBe(true)
    expect(s.previous.paceAdjusted).toBe(false)
    expect(s.exercise.previousTotalMinutes).toBe(90 * 20)
  })

  it('compares at the same daily pace when last year was only partly tracked', () => {
    const thisYear = eachDay('2026-01-01', '2026-12-31').map((d) => day(d, 40))
    const lastYear = eachDay('2025-09-20', '2025-12-31').map((d) => day(d, 30)) // watch arrived in September
    const s = computeSummary(model({ activity: [...lastYear, ...thisYear] }), Y2026)
    expect(s.previous.paceAdjusted).toBe(true)
    // 103 days at 30 min, scaled to 365 days at the same pace.
    expect(s.exercise.previousTotalMinutes).toBe(365 * 30)
    expect(s.rings.previous?.allClosedDays).toBe(365)
  })

  it('ranks the sport mix by time and spots a mid-year switch', () => {
    const ws = [
      ...Array.from({ length: 10 }, (_, i) => workout(addDays('2026-01-05', i * 7), 'Running', 30, 5)),
      ...Array.from({ length: 20 }, (_, i) => workout(addDays('2026-08-01', i * 3), 'TraditionalStrengthTraining', 60)),
    ]
    const s = computeSummary(model({ workouts: ws }), Y2026)
    expect(s.sportMix.types.map((t) => t.label)).toEqual(['Strength training', 'Running'])
    expect(s.sportMix.firstHalfTop).toBe('Running')
    expect(s.sportMix.secondHalfTop).toBe('Strength training')
  })

  it('skips health cards with too little data', () => {
    const s = computeSummary(model({ vo2max: [{ date: '2026-02-01', value: 40 }] }), Y2026)
    expect(s.vo2max).toBeNull()
    expect(s.sleep).toBeNull()
    expect(s.weight).toBeNull()
    expect(s.steps).toBeNull()
  })

  it('heatmap has one cell per day of the year', () => {
    const s = computeSummary(model({ activity: [day('2026-02-02', 33)] }), Y2026)
    expect(s.heatmap).toHaveLength(365)
    expect(s.heatmap.find((h) => h.date === '2026-02-02')?.exerciseMinutes).toBe(33)
    expect(s.heatmap[0].exerciseMinutes).toBeNull()
  })
})

describe('periods', () => {
  it('defaults to the current year in December, and to the last 12 months for a new watch', () => {
    const full = eachDay('2026-01-01', '2026-12-17').map((d) => day(d, 30))
    expect(defaultPeriod(model({ activity: full })).id).toBe('2026')
    const newWatch = eachDay('2026-10-01', '2026-12-17').map((d) => day(d, 30))
    expect(defaultPeriod(model({ activity: newWatch })).id).toBe('last-12')
    expect(availablePeriods(model({ activity: newWatch })).map((p) => p.id)).toEqual(['2026', 'last-12'])
  })
})

describe('VO2 max percentile', () => {
  it('puts the median at the 50th percentile and needs age and sex', () => {
    expect(vo2Percentile(37.6, 25, 'female')?.percentile).toBe(50)
    expect(vo2Percentile(44.7, 25, 'female')?.percentile).toBe(75)
    expect(vo2Percentile(48.0, 34, 'male')?.ageBand).toBe('30 to 39')
    expect(vo2Percentile(40, null, 'male')).toBeNull()
    expect(vo2Percentile(40, 30, null)).toBeNull()
  })
})
