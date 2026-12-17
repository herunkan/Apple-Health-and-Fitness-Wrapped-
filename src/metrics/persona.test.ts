import { describe, expect, it } from 'vitest'
import { addDays, eachDay } from '../parser/dates'
import type { ActivityDay, HealthModel, WorkoutSummary } from '../parser/types'
import { computeSummary } from './summary'
import { findTurningPoint } from './turningPoint'
import type { DailyValue, SleepNight } from '../parser/types'

const Y = { id: '2026', label: '2026', start: '2026-01-01', end: '2026-12-31' }

function w(date: string, type: string, minutes: number, hour = 7, km: number | null = null): WorkoutSummary {
  return { type: `HKWorkoutActivityType${type}`, date, start: `${date} ${String(hour).padStart(2, '0')}:00`, hour, durationMinutes: minutes, distanceKm: km, energyKcal: null }
}

function day(date: string): ActivityDay {
  return { date, moveKcal: 500, moveKcalGoal: 400, moveMinutes: 0, moveMinutesGoal: 0, exerciseMinutes: 40, exerciseGoal: 30, standHours: 12, standGoal: 12 }
}

function model(workouts: WorkoutSummary[], activity: ActivityDay[] = []): HealthModel {
  return {
    version: 1,
    exportDate: '2026-12-31',
    me: { dateOfBirth: null, sex: null },
    units: { distance: 'km', weight: 'kg' },
    activity,
    workouts,
    steps: [],
    vo2max: [],
    weightKg: [],
    sleep: [],
    routes: [],
    stats: { recordsSeen: 0, workoutsSeen: 0, parseMs: 0 },
  }
}

const every = (start: string, n: number, step: number, f: (d: string) => WorkoutSummary) =>
  Array.from({ length: n }, (_, i) => f(addDays(start, i * step)))

describe('personas', () => {
  it('picks the Iron Regular for frequent strength training', () => {
    const ws = every('2026-01-01', 150, 2, (d) => w(d, 'TraditionalStrengthTraining', 60, 18))
    const p = computeSummary(model(ws), Y).persona
    expect(p.personas.map((x) => x.id)).toEqual(['iron-regular', 'days-end-grinder'])
  })

  it('picks the Streak Keeper when rings close almost every day', () => {
    const activity = eachDay('2026-01-01', '2026-12-31').map(day)
    const ws = every('2026-01-01', 30, 12, (d) => w(d, 'Yoga', 30, d.endsWith('1') ? 7 : 19))
    expect(computeSummary(model(ws, activity), Y).persona.personas[0].id).toBe('streak-keeper')
  })

  it('falls back to the All-Rounder when nothing stands out', () => {
    const types = ['Yoga', 'Swimming', 'Cycling', 'Rowing']
    const ws = every('2026-01-01', 40, 9, (d) => w(d, types[+d.slice(8, 10) % 4], 45, +d.slice(9, 10) % 2 ? 9 : 15))
    expect(computeSummary(model(ws), Y).persona.personas[0].id).toBe('all-rounder')
  })

  it('lists at most 3 personas', () => {
    // Strength 4x a week in the evening, rings closed every day: Iron Regular,
    // Streak Keeper and Day's-End Grinder all apply, plus a mid-year switch.
    const activity = eachDay('2026-01-01', '2026-12-31').map(day)
    const ws = [
      ...every('2026-01-01', 40, 4, (d) => w(d, 'Running', 30, 19, 5)),
      ...every('2026-06-01', 120, 2, (d) => w(d, 'TraditionalStrengthTraining', 60, 19)),
    ]
    const ids = computeSummary(model(ws, activity), Y).persona.personas.map((x) => x.id)
    expect(ids).toHaveLength(3)
    expect(ids).toContain('streak-keeper')
  })
})

describe('turning point', () => {
  const none = { steps: [] as DailyValue[], sleep: [] as SleepNight[] }
  const days = (from: string, to: string, minutes: number) => eachDay(from, to).map((d) => ({ ...day(d), exerciseMinutes: minutes }))

  it('finds the biggest month-to-month change of 60% or more in a monthly average', () => {
    const activity = [...days('2026-05-01', '2026-05-31', 30), ...days('2026-06-01', '2026-06-30', 60), ...days('2026-07-01', '2026-07-31', 50)]
    expect(findTurningPoint({ activity, workouts: [], ...none })).toMatchObject({
      metric: 'exercise',
      month: '2026-06',
      previousMonth: '2026-05',
      before: 30,
      after: 60,
      change: 1,
    })
  })

  it('ignores changes under 60% and months with too few tracked days', () => {
    const steady = [...days('2026-05-01', '2026-05-31', 30), ...days('2026-06-01', '2026-06-30', 45)]
    expect(findTurningPoint({ activity: steady, workouts: [], ...none })).toBeNull()
    const halfMonth = [...days('2026-05-01', '2026-05-31', 30), ...days('2026-06-01', '2026-06-10', 90)]
    expect(findTurningPoint({ activity: halfMonth, workouts: [], ...none })).toBeNull()
  })

  it('does not count growth from a tiny base', () => {
    const activity = [...days('2026-05-01', '2026-05-31', 2), ...days('2026-06-01', '2026-06-30', 8)]
    expect(findTurningPoint({ activity, workouts: [], ...none })).toBeNull()
  })

  it('catches a jump in workouts per week', () => {
    const activity = days('2026-05-01', '2026-06-30', 40)
    const workouts = [...every('2026-05-01', 9, 3, (d) => w(d, 'Running', 40)), ...every('2026-06-01', 28, 1, (d) => w(d, 'Running', 40))]
    expect(findTurningPoint({ activity, workouts, ...none })).toMatchObject({ metric: 'workouts', month: '2026-06' })
  })
})
