import { describe, expect, it } from 'vitest'
import { computeSummary, defaultPeriod } from '../metrics/summary'
import { generateDemoModel } from './generateDemo'

describe('demo data', () => {
  const model = generateDemoModel('2026-12-17')
  const s = computeSummary(model, defaultPeriod(model))

  it('is the same every time', () => {
    expect(generateDemoModel('2026-12-17')).toEqual(model)
  })

  it('fills every story chapter', () => {
    expect(s.period.id).toBe('2026')
    expect(s.previous.available).toBe(true)
    expect(s.steps).not.toBeNull()
    expect(s.vo2max?.percentile).not.toBeNull()
    expect(s.sleep).not.toBeNull()
    expect(s.weight).not.toBeNull()
    expect(s.turningPoint).not.toBeNull()
    expect(s.sportMix.types[0].label).toBeDefined()
    expect(s.persona.personas.length).toBeGreaterThanOrEqual(2)
  })
})
