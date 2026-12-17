import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { activity, exportXml, PHONE, sleep, steps, streamOf, WATCH } from '../test/fixtures'
import { isExportXml, parseExport } from './parseExport'

const workout = `
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" sourceName="${WATCH}" startDate="2026-03-31 23:40:00 -0700" endDate="2026-04-01 00:10:00 -0700">
  <MetadataEntry key="HKIndoorWorkout" value="0"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="2026-03-31 23:40:00 -0700" endDate="2026-04-01 00:10:00 -0700" sum="3.10686" unit="mi"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-03-31 23:40:00 -0700" endDate="2026-04-01 00:10:00 -0700" sum="300" unit="Cal"/>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="${WATCH}" startDate="2026-03-31 23:40:00 -0700" endDate="2026-03-31 23:50:00 -0700" value="99999"/>
 </Workout>`

const body = [
  activity('2026-03-30', 45),
  activity('2026-03-31', 10),
  workout,
  // Same hour counted by both phone and watch: we keep the larger, not the sum.
  steps(PHONE, '2026-03-31 09:05:00 -0700', 1000),
  steps(WATCH, '2026-03-31 09:10:00 -0700', 1200),
  steps(PHONE, '2026-03-31 10:00:00 -0700', 300),
  // A night crossing midnight, recorded by the watch with stages...
  sleep('InBed', '2026-03-30 23:00:00 -0700', '2026-03-31 07:00:00 -0700', PHONE),
  sleep('AsleepCore', '2026-03-30 23:30:00 -0700', '2026-03-31 03:00:00 -0700'),
  sleep('AsleepDeep', '2026-03-31 03:00:00 -0700', '2026-03-31 04:00:00 -0700'),
  sleep('Awake', '2026-03-31 04:00:00 -0700', '2026-03-31 04:10:00 -0700'),
  sleep('AsleepREM', '2026-03-31 04:10:00 -0700', '2026-03-31 06:40:00 -0700'),
  `<Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Health" unit="lb" startDate="2026-03-31 08:00:00 -0700" endDate="2026-03-31 08:00:00 -0700" value="150"/>`,
  `<Record type="HKQuantityTypeIdentifierVO2Max" sourceName="${WATCH}" unit="mL/min·kg" startDate="2026-03-31 08:00:00 -0700" endDate="2026-03-31 08:00:00 -0700" value="45.5"/>`,
  `<Record type="HKQuantityTypeIdentifierHeartRate" sourceName="${WATCH}" unit="count/min" startDate="2026-03-31 08:00:00 -0700" endDate="2026-03-31 08:00:00 -0700" value="60"/>`,
].join('\n')

const xml = strToU8(exportXml(body))

async function parse(bytes: Uint8Array, chunk = 997) {
  return parseExport(streamOf(bytes, chunk), bytes.length)
}

describe('parseExport', () => {
  it('reads a bare export.xml', async () => {
    const m = await parse(xml)
    expect(m.exportDate).toBe('2026-12-17')
    expect(m.me).toEqual({ dateOfBirth: '1996-06-01', sex: 'female' })
    expect(m.units).toEqual({ distance: 'mi', weight: 'lb' })
    expect(m.activity.map((a) => a.date)).toEqual(['2026-03-30', '2026-03-31'])
  })

  it('reads export.xml inside a zip, ignoring other files', async () => {
    const zip = zipSync({
      '__MACOSX/._export.xml': strToU8('junk'),
      'apple_health_export/export_cda.xml': strToU8('<ClinicalDocument/>'),
      'apple_health_export/export.xml': xml,
    })
    const m = await parse(zip, 64)
    expect(m.workouts).toHaveLength(1)
    expect(m.activity).toHaveLength(2)
  })

  it('assigns a workout to the local date it started on, with distance and energy', async () => {
    const [w] = (await parse(xml)).workouts
    expect(w).toMatchObject({ type: 'HKWorkoutActivityTypeRunning', date: '2026-03-31', hour: 23, durationMinutes: 30, energyKcal: 300 })
    expect(w.distanceKm).toBeCloseTo(5, 3)
  })

  it('de-duplicates iPhone and Watch steps per hour and ignores records nested in workouts', async () => {
    const m = await parse(xml)
    expect(m.steps).toEqual([{ date: '2026-03-31', value: 1200 + 300 }])
  })

  it('builds one sleep night ending on the wake-up date, with stages', async () => {
    const [n] = (await parse(xml)).sleep
    expect(n.date).toBe('2026-03-31')
    expect(n.staged).toBe(true)
    expect(n.coreMinutes).toBe(210)
    expect(n.deepMinutes).toBe(60)
    expect(n.remMinutes).toBe(150)
    expect(n.asleepMinutes).toBe(420)
    expect(n.bedtimeMinutes).toBe(-30) // 11:30 PM the evening before
    expect(n.wakeMinutes).toBe(6 * 60 + 40)
  })

  it('converts weight to kg and keeps VO2 max', async () => {
    const m = await parse(xml)
    expect(m.weightKg[0].value).toBeCloseTo(68.04, 2)
    expect(m.vo2max).toEqual([{ date: '2026-03-31', value: 45.5 }])
  })

  it('rejects files that are not exports', async () => {
    await expect(parse(strToU8('hello world'))).rejects.toThrow(/doesn't look like/)
    await expect(parse(zipSync({ 'notes.txt': strToU8('hi') }))).rejects.toThrow(/couldn't find export.xml/)
  })

  it('recognises export.xml paths', () => {
    expect(isExportXml('apple_health_export/export.xml')).toBe(true)
    expect(isExportXml('export.xml')).toBe(true)
    expect(isExportXml('apple_health_export/export_cda.xml')).toBe(false)
    expect(isExportXml('__MACOSX/apple_health_export/._export.xml')).toBe(false)
  })
})
