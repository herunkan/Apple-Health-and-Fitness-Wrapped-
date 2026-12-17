/**
 * Public benchmarks used for "compared with others" lines.
 * Sources are listed in the product spec.
 */
import type { BiologicalSex } from '../parser/types'

/** CDC: 7+ hours is the adult guideline; 30.5% of US adults slept less in 2024 (NCHS Data Brief 559). */
export const SLEEP_GUIDELINE_HOURS = 7
export const US_SHORT_SLEEP_SHARE = 0.305

/** Ding et al., Lancet Public Health 2025: ~7,000 steps/day captures most of the benefit. */
export const STEPS_BENCHMARK = 7000

/**
 * FRIEND registry treadmill VO2 max (mL/kg/min) by age decade and sex:
 * [25th, 50th, 75th] percentiles. Kaminsky et al., Mayo Clin Proc 2015.
 */
const FRIEND: Record<'male' | 'female', [number, number, number][]> = {
  male: [
    [40.1, 48.0, 55.2], // 20-29
    [35.9, 42.4, 49.2], // 30-39
    [31.9, 37.8, 45.0], // 40-49
    [27.1, 32.6, 39.7], // 50-59
    [23.7, 28.2, 34.5], // 60-69
    [20.4, 24.4, 30.4], // 70-79
  ],
  female: [
    [30.5, 37.6, 44.7],
    [25.3, 30.2, 36.1],
    [22.1, 26.7, 32.4],
    [19.9, 23.4, 27.6],
    [17.2, 20.0, 23.8],
    [15.6, 18.3, 20.8],
  ],
}

export interface Vo2Percentile {
  percentile: number
  ageBand: string
  sex: 'male' | 'female'
}

/**
 * Estimate the percentile of a VO2 max value for an age and sex.
 * We only have the 25th/50th/75th points, so we fit a normal curve through
 * them (sd = IQR / 1.349). Clamped to 1..99 because the tails are guesswork.
 */
export function vo2Percentile(value: number, age: number | null, sex: BiologicalSex): Vo2Percentile | null {
  if (age === null || (sex !== 'male' && sex !== 'female')) return null
  const band = Math.min(5, Math.max(0, Math.floor(age / 10) - 2))
  const [p25, p50, p75] = FRIEND[sex][band]
  const sd = (p75 - p25) / 1.349
  const pct = normalCdf((value - p50) / sd) * 100
  const lo = 20 + band * 10
  return { percentile: Math.min(99, Math.max(1, Math.round(pct))), ageBand: `${lo} to ${lo + 9}`, sex }
}

/** Standard normal CDF (Abramowitz and Stegun 7.1.26). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2)
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(z * z) / 2)
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2
}
