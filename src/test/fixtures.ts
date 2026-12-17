/** Helpers for building tiny synthetic exports in tests. No real data. */
export const WATCH = "Test’s Apple Watch"
export const PHONE = "Test’s iPhone"

export function record(type: string, start: string, end: string, value: string | number, extra = '') {
  return `<Record type="${type}" sourceName="${extra || WATCH}" unit="count" startDate="${start}" endDate="${end}" value="${value}"/>`
}

export function steps(source: string, start: string, value: number) {
  return `<Record type="HKQuantityTypeIdentifierStepCount" sourceName="${source}" unit="count" startDate="${start}" endDate="${start}" value="${value}"/>`
}

export function sleep(stage: string, start: string, end: string, source = WATCH) {
  return `<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="${source}" startDate="${start}" endDate="${end}" value="HKCategoryValueSleepAnalysis${stage}"/>`
}

export function activity(date: string, exercise: number, opts: { move?: number; stand?: number } = {}) {
  return `<ActivitySummary dateComponents="${date}" activeEnergyBurned="${opts.move ?? 500}" activeEnergyBurnedGoal="400" activeEnergyBurnedUnit="Cal" appleMoveTime="0" appleMoveTimeGoal="0" appleExerciseTime="${exercise}" appleExerciseTimeGoal="30" appleStandHours="${opts.stand ?? 12}" appleStandHoursGoal="12"/>`
}

export function exportXml(body: string, exportDate = '2026-12-17 10:00:00 -0800') {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout|ActivitySummary)*)>
]>
<HealthData locale="en_US">
 <ExportDate value="${exportDate}"/>
 <Me HKCharacteristicTypeIdentifierDateOfBirth="1996-06-01" HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexFemale" HKCharacteristicTypeIdentifierBloodType="HKBloodTypeNotSet"/>
${body}
</HealthData>
`
}

export function streamOf(bytes: Uint8Array, chunkSize = 4096): ReadableStream<Uint8Array> {
  let i = 0
  return new ReadableStream({
    pull(controller) {
      if (i >= bytes.length) return controller.close()
      controller.enqueue(bytes.slice(i, i + chunkSize))
      i += chunkSize
    },
  })
}
