import { describe, expect, it } from 'vitest'
import { addDays, eachDay } from '../parser/dates'
import type { ActivityDay, HealthModel, WorkoutSummary } from '../parser/types'
import { computeSummary } from './summary'
import { findTurningPoint } from './turningPoint'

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
    stats: { recordsSeen: 0, workoutsSeen: 0, parseMs: 0 },
  }
}

const every = (start: string, n: number, step: number, f: (d: string) => WorkoutSummary) =>
  Array.from({ length: n }, (_, i) => f(addDays(start, i * step)))

describe('personas', () => {
  it('picks the Iron Regular for frequent strength training', () => {
    const ws = every('2026-01-01', 150, 2, (d) => w(d, 'TraditionalStrengthTraining', 60, 18))
    const p = computeSummary(model(ws), Y).persona
    expect(p.main.id).toBe('iron-regular')
    expect(p.runnerUp?.id).toBe('days-end-grinder')
  })

  it('picks the Streak Keeper when rings close almost every day', () => {
    const activity = eachDay('2026-01-01', '2026-12-31').map(day)
    const ws = every('2026-01-01', 30, 12, (d) => w(d, 'Yoga', 30, d.endsWith('1') ? 7 : 19))
    expect(computeSummary(model(ws, activity), Y).persona.main.id).toBe('streak-keeper')
  })

  it('falls back to the All-Rounder when nothing stands out', () => {
    const types = ['Yoga', 'Swimming', 'Cycling', 'Rowing']
    const ws = every('2026-01-01', 40, 9, (d) => w(d, types[+d.slice(8, 10) % 4], 45, +d.slice(9, 10) % 2 ? 9 : 15))
    expect(computeSummary(model(ws), Y).persona.main.id).toBe('all-rounder')
  })
})

describe('turning point', () => {
  it('finds the month a new type takes over and keeps it', () => {
    const ws = [
      ...every('2026-01-03', 20, 7, (d) => w(d, 'Running', 40)), // Jan to May
      ...every('2026-06-02', 30, 5, (d) => w(d, 'TraditionalStrengthTraining', 60)), // Jun on
    ]
    expect(findTurningPoint(ws)).toMatchObject({ month: '2026-06', from: 'Running', to: 'Strength training' })
  })

  it('ignores a one-month blip', () => {
    const ws = [...every('2026-01-03', 40, 7, (d) => w(d, 'Running', 40)), ...every('2026-04-01', 5, 2, (d) => w(d, 'Hiking', 200))]
    expect(findTurningPoint(ws)).toBeNull()
  })
})
