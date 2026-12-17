/**
 * Health export timestamps look like `2024-09-23 09:19:22 -0800`.
 *
 * Each one carries the UTC offset of where it was recorded, so we bucket by
 * the *local* date in that string (what the person saw on their watch),
 * never by the browser's own time zone.
 */

/** `YYYY-MM-DD` part of a Health timestamp. */
export function localDate(ts: string): string {
  return ts.slice(0, 10)
}

/** Local hour (0 to 23). */
export function localHour(ts: string): number {
  return (ts.charCodeAt(11) - 48) * 10 + (ts.charCodeAt(12) - 48)
}

/** Local minutes since midnight. */
export function localMinuteOfDay(ts: string): number {
  return localHour(ts) * 60 + (ts.charCodeAt(14) - 48) * 10 + (ts.charCodeAt(15) - 48)
}

/** Absolute time in ms since epoch, honouring the offset. */
export function toEpochMs(ts: string): number {
  const y = +ts.slice(0, 4)
  const mo = +ts.slice(5, 7)
  const d = +ts.slice(8, 10)
  const h = +ts.slice(11, 13)
  const mi = +ts.slice(14, 16)
  const s = +ts.slice(17, 19)
  let offsetMin = 0
  const off = ts.slice(20).trim()
  if (off.length >= 5) {
    const sign = off[0] === '-' ? -1 : 1
    offsetMin = sign * (+off.slice(1, 3) * 60 + +off.slice(3, 5))
  }
  return Date.UTC(y, mo - 1, d, h, mi, s) - offsetMin * 60_000
}

/** Add whole days to a `YYYY-MM-DD` date. */
export function addDays(date: string, days: number): string {
  const t = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) + days * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}

/** Whole days from a to b (b minus a). */
export function daysBetween(a: string, b: string): number {
  const ta = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))
  const tb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10))
  return Math.round((tb - ta) / 86_400_000)
}

/** Every date from start to end inclusive. */
export function eachDay(start: string, end: string): string[] {
  const out: string[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d)
  return out
}
