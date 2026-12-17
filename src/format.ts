/** Display helpers. Kept separate so the metric code stays unit-free. */
import type { HealthModel } from './parser/types'

const nf = new Intl.NumberFormat('en-US')

export const fmt = (n: number, digits = 0) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n)
export const fmtInt = (n: number) => nf.format(Math.round(n))

export function distance(km: number, units: HealthModel['units'], digits = 0): { value: string; unit: string } {
  return units.distance === 'mi' ? { value: fmt(km / 1.609344, digits), unit: 'mi' } : { value: fmt(km, digits), unit: 'km' }
}

export function weight(kg: number, units: HealthModel['units'], digits = 1): { value: string; unit: string } {
  return units.weight === 'lb' ? { value: fmt(kg / 0.45359237, digits), unit: 'lb' } : { value: fmt(kg, digits), unit: 'kg' }
}

/** "Mar 18" style date. */
export function shortDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function monthName(month: string): string {
  const d = new Date(`${month}-15T12:00:00Z`)
  return d.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })
}

/** Minutes from midnight (may be negative) to "11:30 PM". */
export function clock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  const mm = String(m % 60).padStart(2, '0')
  return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`
}

export function hoursMinutes(hours: number): string {
  const h = Math.floor(hours)
  const m = Math.round((hours - h) * 60)
  if (m === 60) return `${h + 1}h 0m`
  return h === 0 ? `${m}m` : `${h}h ${m}m`
}

/** Percent change with a sign, or null if there's nothing to compare. */
export function change(now: number, before: number | null): { text: string; up: boolean } | null {
  if (before === null || before === 0) return null
  const pct = ((now - before) / before) * 100
  if (Math.abs(pct) < 0.5) return { text: 'same as last year', up: false }
  return { text: `${pct > 0 ? '+' : '−'}${fmt(Math.abs(pct))}% vs last year`, up: pct > 0 }
}
