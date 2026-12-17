/**
 * Workout routes (`workout-routes/*.gpx` in the export).
 *
 * From each route we keep only:
 *  - its distance and fastest 1 km / 5 km (from the 1-second GPS points), and
 *  - a small, simplified *shape* for route art, in relative 0..1 coordinates.
 *
 * No latitude or longitude survives this step, and the first and last 300 m
 * are trimmed off the shape, so a route can't reveal where someone lives.
 */

export interface RouteSummary {
  /** File name, for example `route_2025-07-22_7.18am.gpx`. */
  file: string
  distanceKm: number
  /** Fastest time over 1 km and 5 km, in seconds; null when the route is shorter. */
  best1kSeconds: number | null
  best5kSeconds: number | null
  /** Up to ~120 points in a unit box, aspect ratio kept. Empty if the route is too short. */
  shape: [number, number][]
}

/** Trimmed off both ends of the shape for privacy. */
export const PRIVACY_TRIM_M = 300
/** Faster than this between two points is a GPS jump, not movement (about 43 km/h). */
const MAX_SPEED_MS = 12
const SHAPE_POINTS = 120

export function parseGpx(file: string, xml: string): RouteSummary | null {
  const lat: number[] = []
  const lon: number[] = []
  const t: number[] = []
  // Plain indexOf scanning: several times faster than a regex on 5 MB files.
  let i = 0
  for (;;) {
    const p = xml.indexOf('<trkpt', i)
    if (p === -1) break
    const end = xml.indexOf('>', p)
    const close = xml.indexOf('</trkpt>', end)
    if (end === -1 || close === -1) break
    const tag = xml.slice(p, end)
    const la = attr(tag, 'lat')
    const lo = attr(tag, 'lon')
    const ts = xml.indexOf('<time>', end)
    const time = ts !== -1 && ts < close ? Date.parse(xml.slice(ts + 6, xml.indexOf('<', ts + 6))) : NaN
    if (la !== null && lo !== null && !Number.isNaN(time)) {
      lat.push(la)
      lon.push(lo)
      t.push(time / 1000)
    }
    i = close + 8
  }
  if (lat.length < 2) return null
  return summariseTrack(file, lat, lon, t)
}

function attr(tag: string, name: string): number | null {
  const k = tag.indexOf(` ${name}="`)
  if (k === -1) return null
  const start = k + name.length + 3
  const v = Number(tag.slice(start, tag.indexOf('"', start)))
  return Number.isFinite(v) ? v : null
}

export function summariseTrack(file: string, lat: number[], lon: number[], t: number[]): RouteSummary {
  // Cumulative distance in metres, skipping GPS jumps.
  const n = lat.length
  const cum = new Float64Array(n)
  for (let i = 1; i < n; i++) {
    const d = haversine(lat[i - 1], lon[i - 1], lat[i], lon[i])
    const dt = t[i] - t[i - 1]
    cum[i] = cum[i - 1] + (dt > 0 && d / dt > MAX_SPEED_MS ? 0 : d)
  }
  const total = cum[n - 1]

  return {
    file,
    distanceKm: Math.round(total) / 1000,
    best1kSeconds: bestEffort(cum, t, 1000),
    best5kSeconds: bestEffort(cum, t, 5000),
    shape: makeShape(lat, lon, cum),
  }
}

/**
 * Fastest time to cover `meters`, using a sliding window over the points.
 * The window's time is scaled to exactly `meters` (windows overshoot by a
 * few metres at 1-second sampling).
 */
export function bestEffort(cum: ArrayLike<number>, t: number[], meters: number): number | null {
  const n = cum.length
  if (n < 2 || cum[n - 1] < meters) return null
  let best = Infinity
  let i = 0
  for (let j = 1; j < n; j++) {
    if (cum[j] - cum[i] < meters) continue
    while (i + 1 < j && cum[j] - cum[i + 1] >= meters) i++
    const dist = cum[j] - cum[i]
    const secs = ((t[j] - t[i]) * meters) / dist
    if (secs > 0 && secs < best) best = secs
  }
  return Number.isFinite(best) ? Math.round(best) : null
}

function makeShape(lat: number[], lon: number[], cum: Float64Array): [number, number][] {
  const total = cum[cum.length - 1]
  if (total < PRIVACY_TRIM_M * 2 + 500) return []
  // Local flat projection (fine at city scale), relative to the first point.
  const lat0 = (lat[0] * Math.PI) / 180
  const xs: number[] = []
  const ys: number[] = []
  // Resample evenly by distance between the trimmed ends.
  const from = PRIVACY_TRIM_M
  const to = total - PRIVACY_TRIM_M
  let k = 0
  for (let s = 0; s < SHAPE_POINTS; s++) {
    const target = from + ((to - from) * s) / (SHAPE_POINTS - 1)
    while (k < cum.length - 2 && cum[k + 1] < target) k++
    const span = cum[k + 1] - cum[k] || 1
    const f = Math.min(1, Math.max(0, (target - cum[k]) / span))
    const la = lat[k] + (lat[k + 1] - lat[k]) * f
    const lo = lon[k] + (lon[k + 1] - lon[k]) * f
    xs.push((lo - lon[0]) * Math.cos(lat0) * 111_320)
    ys.push(-(la - lat[0]) * 110_540)
  }
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const size = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1
  const r3 = (v: number) => Math.round(v * 1000) / 1000
  return xs.map((x, i) => [r3((x - minX) / size), r3((ys[i] - minY) / size)])
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000
  const toRad = Math.PI / 180
  const dLat = (lat2 - lat1) * toRad
  const dLon = (lon2 - lon1) * toRad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}
