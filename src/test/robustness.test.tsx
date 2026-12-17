/**
 * "Will other people's exports work?" Each scenario is a made-up export shaped
 * like a different kind of user. It runs through the whole pipeline (parser,
 * yearly summary for every year on offer, every story card, the poster and the
 * stats page) and fails on any crash or on text like NaN / undefined / Infinity.
 */
import { strToU8, zipSync } from 'fflate'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SummaryView } from '../components/SummaryView'
import { Poster } from '../components/poster/Poster'
import { buildStoryCards } from '../components/story/cards'
import { availablePeriods, computeSummary, defaultPeriod } from '../metrics/summary'
import { ExportError, parseExport } from '../parser/parseExport'
import type { HealthModel } from '../parser/types'
import { activity, PHONE, sleep, steps, streamOf, WATCH } from './fixtures'

// ------------------------------------------------------------ builders

function header(opts: { locale?: string; exportDate?: string; me?: string } = {}) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ATTLIST HealthData locale CDATA #REQUIRED>
]>
<HealthData locale="${opts.locale ?? 'en_US'}">
 <ExportDate value="${opts.exportDate ?? '2026-12-17 10:00:00 -0800'}"/>
 ${opts.me ?? '<Me HKCharacteristicTypeIdentifierDateOfBirth="1990-01-01" HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexMale"/>'}
`
}
const footer = '</HealthData>\n'

/** Every day from start to end (inclusive), as YYYY-MM-DD. */
function days(start: string, end: string): string[] {
  const out: string[] = []
  for (let t = Date.parse(start + 'T12:00:00Z'); t <= Date.parse(end + 'T12:00:00Z'); t += 86400000) {
    out.push(new Date(t).toISOString().slice(0, 10))
  }
  return out
}

/** Small deterministic pseudo-random numbers, so runs are repeatable. */
function rng(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
}

function workout(type: string, date: string, opts: { minutes?: number; km?: number; unit?: string; tz?: string; legacy?: boolean; hour?: number } = {}) {
  const tz = opts.tz ?? '-0800'
  const hh = String(opts.hour ?? 7).padStart(2, '0')
  const start = `${date} ${hh}:00:00 ${tz}`
  const end = `${date} ${hh}:45:00 ${tz}`
  const unit = opts.unit ?? 'km'
  const dist = opts.km === undefined ? '' : String(unit === 'mi' ? opts.km / 1.609344 : unit === 'yd' ? opts.km * 1093.6133 : opts.km)
  if (opts.legacy) {
    // Pre-iOS 16 exports put totals on the Workout element itself.
    return `<Workout workoutActivityType="${type}" duration="${opts.minutes ?? 45}" durationUnit="min"${dist ? ` totalDistance="${dist}" totalDistanceUnit="${unit}"` : ''} totalEnergyBurned="320" totalEnergyBurnedUnit="kcal" sourceName="${WATCH}" startDate="${start}" endDate="${end}"/>`
  }
  const stat = dist
    ? `<WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="${start}" endDate="${end}" sum="${dist}" unit="${unit}"/>`
    : ''
  return `<Workout workoutActivityType="${type}" duration="${opts.minutes ?? 45}" durationUnit="min" sourceName="${WATCH}" startDate="${start}" endDate="${end}">${stat}<WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="${start}" endDate="${end}" sum="320" unit="kcal"/></Workout>`
}

/** A typical watch wearer over a date range. */
function watchYear(start: string, end: string, seed = 1, opts: { tz?: string; unit?: string } = {}) {
  const r = rng(seed)
  const lines: string[] = []
  const tz = opts.tz ?? '-0800'
  for (const d of days(start, end)) {
    lines.push(activity(d, Math.round(r() * 70), { move: Math.round(250 + r() * 500), stand: Math.round(6 + r() * 8) }))
    lines.push(steps(WATCH, `${d} 10:00:00 ${tz}`, Math.round(3000 + r() * 9000)))
    if (r() < 0.5) lines.push(workout(r() < 0.5 ? 'HKWorkoutActivityTypeRunning' : 'HKWorkoutActivityTypeTraditionalStrengthTraining', d, { km: r() < 0.5 ? 5 + r() * 5 : undefined, tz, unit: opts.unit }))
    lines.push(sleep('AsleepCore', `${d} 00:30:00 ${tz}`, `${d} 05:30:00 ${tz}`), sleep('AsleepREM', `${d} 05:30:00 ${tz}`, `${d} 07:00:00 ${tz}`))
    if (r() < 0.1) lines.push(`<Record type="HKQuantityTypeIdentifierVO2Max" sourceName="${WATCH}" unit="mL/min·kg" startDate="${d} 08:00:00 ${tz}" endDate="${d} 08:00:00 ${tz}" value="${(40 + r() * 5).toFixed(2)}"/>`)
    if (r() < 0.2) lines.push(`<Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Health" unit="kg" startDate="${d} 08:00:00 ${tz}" endDate="${d} 08:00:00 ${tz}" value="${(70 + r() * 3).toFixed(1)}"/>`)
  }
  return lines.join('\n')
}

async function parse(xml: string | Uint8Array, chunk = 4093): Promise<HealthModel> {
  const bytes = typeof xml === 'string' ? strToU8(xml) : xml
  return parseExport(streamOf(bytes, chunk), bytes.length)
}

const BAD_TEXT = /NaN|undefined|Infinity|\[object Object\]|null(?![-\w])/

/** Summarise every period and render everything a user can see. */
function renderAll(model: HealthModel) {
  const periods = availablePeriods(model)
  expect(periods.length).toBeGreaterThan(0)
  expect(periods).toContainEqual(defaultPeriod(model))
  for (const period of periods) {
    const s = computeSummary(model, period)
    const cards = buildStoryCards(s, model.units)
    expect(cards.length).toBeGreaterThan(0)
    for (const card of cards) {
      const html = renderToStaticMarkup(<>{card.content}</>)
      expect(html, `${period.id} / ${card.id}`).not.toMatch(BAD_TEXT)
    }
    for (const showWeight of [false, true]) {
      const poster = renderToStaticMarkup(<Poster summary={s} units={model.units} showWeight={showWeight} />)
      expect(poster, `${period.id} / poster`).not.toMatch(BAD_TEXT)
    }
    const page = renderToStaticMarkup(<SummaryView summary={s} units={model.units} />)
    expect(page, `${period.id} / stats page`).not.toMatch(BAD_TEXT)
  }
}

// ------------------------------------------------------------ scenarios

describe('other people’s exports', () => {
  it('a long-time watch wearer (two full years)', async () => {
    const m = await parse(header() + watchYear('2025-01-01', '2026-12-16') + footer)
    expect(m.activity.length).toBeGreaterThan(700)
    renderAll(m)
  })

  it('an iPhone-only user: steps and phone sleep, no rings, no workouts', async () => {
    const lines = days('2025-06-01', '2026-12-16').flatMap((d) => [
      steps(PHONE, `${d} 12:00:00 -0800`, 6000),
      sleep('InBed', `${d} 00:00:00 -0800`, `${d} 07:00:00 -0800`, PHONE),
    ])
    const m = await parse(header() + lines.join('\n') + footer)
    expect(m.activity).toHaveLength(0)
    renderAll(m)
    // No "0 workouts" or "0 ring-closed days" on the summary card or poster.
    const s = computeSummary(m, defaultPeriod(m))
    const summary = buildStoryCards(s, m.units).find((c) => c.id === 'summary')!
    expect(renderToStaticMarkup(<>{summary.content}</>)).not.toMatch(/workouts|ring-closed/)
    expect(renderToStaticMarkup(<Poster summary={s} units={m.units} showWeight={false} />)).not.toMatch(/ring-closed days|>workouts</)
  })

  it('a brand-new watch owner (three weeks of data)', async () => {
    const m = await parse(header() + watchYear('2026-11-25', '2026-12-16', 2) + footer)
    renderAll(m)
  })

  it('someone who stopped wearing the watch last year', async () => {
    const m = await parse(header() + watchYear('2024-03-01', '2025-04-30', 3) + footer)
    // Not an empty "last 12 months": open on the latest year with real data.
    expect(defaultPeriod(m).id).toBe('2025')
    renderAll(m)
  })

  it('exports in January, before the year is "done"', async () => {
    const m = await parse(header({ exportDate: '2027-01-05 09:00:00 -0800' }) + watchYear('2025-12-01', '2027-01-04', 4) + footer)
    expect(defaultPeriod(m).id).toBe('2026')
    renderAll(m)
  })

  it('metric units, German locale, Tokyo time zone, no birthday or sex set', async () => {
    const xml =
      header({ locale: 'de_DE', exportDate: '2026-12-17 10:00:00 +0900', me: '<Me HKCharacteristicTypeIdentifierDateOfBirth="" HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexNotSet"/>' }) +
      watchYear('2025-01-01', '2026-12-16', 5, { tz: '+0900', unit: 'km' }) +
      footer
    const m = await parse(xml)
    expect(m.me).toEqual({ dateOfBirth: null, sex: null })
    expect(m.units.distance).toBe('km')
    renderAll(m)
  })

  it('no Me element at all', async () => {
    const xml = header({ me: '' }) + watchYear('2026-01-01', '2026-12-16', 6) + footer
    renderAll(await parse(xml))
  })

  it('a swimmer and cyclist with yards, legacy workout totals, and unusual sports', async () => {
    const r = rng(7)
    const lines = days('2025-01-01', '2026-12-16').flatMap((d) => {
      const out = [activity(d, Math.round(r() * 60))]
      const pick = r()
      if (pick < 0.3) out.push(workout('HKWorkoutActivityTypeSwimming', d, { km: 2, unit: 'yd' }))
      else if (pick < 0.5) out.push(workout('HKWorkoutActivityTypeCycling', d, { km: 30, legacy: true }))
      else if (pick < 0.6) out.push(workout('HKWorkoutActivityTypePickleball', d, { hour: 19 }))
      else if (pick < 0.65) out.push(workout('HKWorkoutActivityTypeSomethingNew2030', d, { minutes: 0.5 }))
      return out
    })
    renderAll(await parse(header() + lines.join('\n') + footer))
  })

  it('workouts only, with no activity rings (third-party app user)', async () => {
    const lines = days('2026-01-01', '2026-12-16')
      .filter((_, i) => i % 3 === 0)
      .map((d) => workout('HKWorkoutActivityTypeRunning', d, { km: 8 }).replace(WATCH, 'Strava'))
    renderAll(await parse(header() + lines.join('\n') + footer))
  })

  it('sleep from a third-party app using the old "Asleep" value', async () => {
    const lines = days('2026-01-01', '2026-12-16').flatMap((d) => [
      activity(d, 20),
      sleep('Asleep', `${d} 00:00:00 -0800`, `${d} 07:30:00 -0800`, 'AutoSleep'),
    ])
    renderAll(await parse(header() + lines.join('\n') + footer))
  })

  it('a single day of data', async () => {
    renderAll(await parse(header() + activity('2026-12-16', 30) + footer))
  })

  it('a leap day', async () => {
    renderAll(await parse(header({ exportDate: '2024-12-31 10:00:00 -0800' }) + watchYear('2023-01-01', '2024-12-31', 8) + footer))
  })

  it('odd but valid XML: entities, attributes in any order, CRLF line ends, tiny chunks', async () => {
    const lines = days('2026-01-01', '2026-03-01').map(
      (d) =>
        `<Record value="4000" endDate="${d} 10:00:00 -0800" startDate="${d} 10:00:00 -0800" unit="count" sourceName="Jo &amp; Sam&#8217;s Watch" type="HKQuantityTypeIdentifierStepCount"/>`,
    )
    const xml = (header() + lines.join('\r\n') + '\r\n' + footer).replace(/\n/g, '\r\n')
    const m = await parse(xml, 7)
    expect(m.steps).toHaveLength(60)
    renderAll(m)
  })

  it('finds the export inside a zip from a non-English iPhone', async () => {
    const xml = strToU8(header({ locale: 'zh_CN' }) + watchYear('2026-01-01', '2026-12-16', 9) + footer)
    const zip = zipSync({
      'apple_health_export/导出_cda.xml': strToU8('<ClinicalDocument/>'),
      'apple_health_export/导出.xml': xml,
    })
    const m = await parse(zip)
    expect(m.activity.length).toBeGreaterThan(300)
  })

  it('gives a clear error for an export with no health data', async () => {
    await expect(parse(header() + footer)).rejects.toBeInstanceOf(ExportError)
  })

  it('gives a clear error for a zip without an export inside', async () => {
    const zip = zipSync({ 'photos/cat.jpg': new Uint8Array([1, 2, 3]) })
    await expect(parse(zip)).rejects.toBeInstanceOf(ExportError)
  })

  it('gives a clear error for some other XML file', async () => {
    await expect(parse('<?xml version="1.0"?><rss><channel><title>Hi</title></channel></rss>')).rejects.toBeInstanceOf(ExportError)
  })

  it('gives a clear error for a cut-off (truncated) zip', async () => {
    const full = zipSync({ 'apple_health_export/export.xml': strToU8(header() + watchYear('2026-01-01', '2026-06-01', 10) + footer) })
    const cut = full.slice(0, Math.floor(full.length / 2))
    await expect(parse(cut)).rejects.toThrow(/damaged or incomplete/)
  })
})
