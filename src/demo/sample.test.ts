import { describe, expect, it } from 'vitest'
import { computeSummary, defaultPeriod } from '../metrics/summary'
import type { HealthModel } from '../parser/types'
import sampleText from '../../public/sample/sample-wrap.json?raw'

const model = JSON.parse(sampleText) as HealthModel

describe('the published sample', () => {
  it('keeps only what was agreed to share', () => {
    expect(model.me.dateOfBirth).toMatch(/^\d{4}-01-01$/) // birth year only
    expect(model.weightKg.length).toBeGreaterThan(0) // shared on purpose
    expect(model.routes.every((r) => r.shape.length === 0)).toBe(true)
    expect(model.workouts.every((w) => !('routeFile' in w))).toBe(true)
  })

  it('summarises without errors', () => {
    const s = computeSummary(model, defaultPeriod(model))
    expect(s.exercise.totalMinutes).toBeGreaterThan(0)
  })
})
