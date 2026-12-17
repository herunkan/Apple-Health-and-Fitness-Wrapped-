import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { exportXml, streamOf, WATCH } from '../test/fixtures'
import { bestEffort, parseGpx, summariseTrack } from './gpx'
import { isRouteFile, parseExport } from './parseExport'

/** A straight run north from (37.0, -122.0): `speeds` in m/s, one point a second. */
function track(speeds: number[]) {
  const lat = [37]
  const lon = [-122]
  const t = [0]
  for (const v of speeds) {
    lat.push(lat[lat.length - 1] + v / 111_195)
    lon.push(-122)
    t.push(t[t.length - 1] + 1)
  }
  return { lat, lon, t }
}

function gpx({ lat, lon, t }: ReturnType<typeof track>) {
  const pts = lat
    .map((la, i) => `<trkpt lon="${lon[i]}" lat="${la}"><ele>3</ele><time>${new Date(Date.UTC(2026, 2, 1, 15) + t[i] * 1000).toISOString()}</time><extensions><speed>3</speed></extensions></trkpt>`)
    .join('\n')
  return `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>\n${pts}\n</trkseg></trk></gpx>`
}

describe('best efforts', () => {
  it('finds the fastest 1 km inside a longer run', () => {
    // 2 km at 3 m/s, then 1 km at 5 m/s (200 s), then 2 km at 3 m/s.
    const speeds = [...Array(667).fill(3), ...Array(200).fill(5), ...Array(667).fill(3)]
    const { lat, lon, t } = track(speeds)
    const r = summariseTrack('x.gpx', lat, lon, t)
    expect(r.distanceKm).toBeCloseTo(5, 1)
    expect(r.best1kSeconds).toBeGreaterThanOrEqual(199)
    expect(r.best1kSeconds).toBeLessThanOrEqual(202)
    expect(r.best5kSeconds).toBeGreaterThan(1000)
  })

  it('returns null when the route is too short and ignores GPS jumps', () => {
    expect(bestEffort([0, 100, 200], [0, 1, 2], 1000)).toBeNull()
    // A 2 km "jump" in one second must not count as distance.
    const { lat, lon, t } = track([...Array(300).fill(3), 2000, ...Array(300).fill(3)])
    expect(summariseTrack('x.gpx', lat, lon, t).distanceKm).toBeCloseTo(1.8, 1)
  })
})

describe('route shapes', () => {
  it('keeps no coordinates, only a trimmed shape in a unit box', () => {
    const { lat, lon, t } = track(Array(1000).fill(3))
    const r = summariseTrack('x.gpx', lat, lon, t)
    expect(r.shape.length).toBe(120)
    for (const [x, y] of r.shape) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(1)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(1)
    }
    expect(JSON.stringify(r)).not.toContain('37.0')
  })

  it('has no shape for very short routes', () => {
    const { lat, lon, t } = track(Array(200).fill(3))
    expect(summariseTrack('x.gpx', lat, lon, t).shape).toEqual([])
  })
})

describe('routes in an export zip', () => {
  it('parses GPX files and links them to their workouts', async () => {
    const xml = exportXml(`
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" sourceName="${WATCH}" startDate="2026-03-01 07:00:00 -0800" endDate="2026-03-01 07:30:00 -0800">
  <WorkoutRoute sourceName="${WATCH}" startDate="2026-03-01 07:00:00 -0800" endDate="2026-03-01 07:30:00 -0800">
   <FileReference path="/workout-routes/route_2026-03-01_7.00am.gpx"/>
  </WorkoutRoute>
 </Workout>`)
    const zip = zipSync({
      'apple_health_export/export.xml': strToU8(xml),
      'apple_health_export/workout-routes/route_2026-03-01_7.00am.gpx': strToU8(gpx(track(Array(2000).fill(3)))),
      'apple_health_export/workout-routes/route_orphan.gpx': strToU8(gpx(track(Array(500).fill(3)))),
    })
    const m = await parseExport(streamOf(zip, 512), zip.length)
    expect(m.workouts[0].routeFile).toBe('route_2026-03-01_7.00am.gpx')
    expect(m.routes).toHaveLength(1)
    expect(m.routes[0]).toMatchObject({ date: '2026-03-01', type: 'HKWorkoutActivityTypeRunning' })
    expect(m.routes[0].best5kSeconds).toBeGreaterThan(1600)
  })

  it('recognises route files', () => {
    expect(isRouteFile('apple_health_export/workout-routes/route_1.gpx')).toBe(true)
    expect(isRouteFile('workout-routes/route_1.gpx')).toBe(true)
    expect(isRouteFile('__MACOSX/apple_health_export/workout-routes/._route_1.gpx')).toBe(false)
    expect(isRouteFile('apple_health_export/export.xml')).toBe(false)
  })

  it('parses Apple-style GPX text', () => {
    const r = parseGpx('a.gpx', gpx(track(Array(400).fill(3))))
    expect(r?.distanceKm).toBeCloseTo(1.2, 1)
  })
})
