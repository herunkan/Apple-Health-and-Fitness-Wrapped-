import { localDate, localHour, localMinuteOfDay, toEpochMs, daysBetween } from './dates'
import type { RouteSummary } from './gpx'
import type { ActivityDay, DailyValue, HealthModel, SleepNight, WorkoutRoute, WorkoutSummary } from './types'
import { getAttribute, parseAttributes, type TagHandler } from './xmlScanner'

const STEP = 'HKQuantityTypeIdentifierStepCount'
const VO2 = 'HKQuantityTypeIdentifierVO2Max'
const BODY_MASS = 'HKQuantityTypeIdentifierBodyMass'
const SLEEP = 'HKCategoryTypeIdentifierSleepAnalysis'
const WANTED_RECORDS = new Set([STEP, VO2, BODY_MASS, SLEEP])

type SleepStage = 'core' | 'deep' | 'rem' | 'unspecified' | 'awake' | 'inbed'

const SLEEP_STAGES: Record<string, SleepStage> = {
  HKCategoryValueSleepAnalysisAsleepCore: 'core',
  HKCategoryValueSleepAnalysisAsleepDeep: 'deep',
  HKCategoryValueSleepAnalysisAsleepREM: 'rem',
  HKCategoryValueSleepAnalysisAsleepUnspecified: 'unspecified',
  HKCategoryValueSleepAnalysisAsleep: 'unspecified',
  HKCategoryValueSleepAnalysisAwake: 'awake',
  HKCategoryValueSleepAnalysisInBed: 'inbed',
}

interface SleepSegment {
  source: string
  stage: SleepStage
  startMs: number
  endMs: number
  start: string
  end: string
}

/** Sleep segments closer together than this belong to the same session. */
const SLEEP_SESSION_GAP_MS = 60 * 60_000

/**
 * Receives tags from the scanner and keeps only small aggregates.
 *
 * Note from Apple's own DTD: records nested inside a Workout or Correlation
 * also appear as top-level records, so we ignore nested ones to avoid
 * counting them twice.
 */
export class HealthAggregator implements TagHandler {
  private stack: string[] = []
  private nestedDepth = 0 // > 0 while inside <Workout> or <Correlation>

  private exportDate: string | null = null
  private dob: string | null = null
  private sex: HealthModel['me']['sex'] = null
  private distanceUnitVotes = { km: 0, mi: 0 }
  private weightUnitVotes = { kg: 0, lb: 0 }

  private activity = new Map<string, ActivityDay>()
  private workouts: WorkoutSummary[] = []
  private current: WorkoutSummary | null = null

  /** key: `YYYY-MM-DD|HH`, value: steps per source for that hour. */
  private stepsByHour = new Map<string, Map<string, number>>()
  private vo2: DailyValue[] = []
  private weights = new Map<string, number[]>()
  private sleepSegments: SleepSegment[] = []
  private routes = new Map<string, RouteSummary>()

  recordsSeen = 0

  open(name: string, selfClosing: boolean, getTag: () => string): void {
    switch (name) {
      case 'Record':
        this.recordsSeen++
        if (this.nestedDepth === 0) this.onRecord(getTag())
        break
      case 'Workout':
        this.onWorkoutOpen(getTag(), selfClosing)
        break
      case 'WorkoutStatistics':
        // Only statistics that sit directly under <Workout>, not under a
        // multisport <WorkoutActivity>, which would double count.
        if (this.current && this.stack[this.stack.length - 1] === 'Workout') {
          this.onWorkoutStatistics(getTag())
        }
        break
      case 'FileReference':
        // <Workout><WorkoutRoute><FileReference path="/workout-routes/route_….gpx"/>
        if (this.current && this.stack[this.stack.length - 1] === 'WorkoutRoute') {
          const path = getAttribute(getTag(), 'path')
          if (path) this.current.routeFile = path.split('/').pop()
        }
        break
      case 'ActivitySummary':
        this.onActivitySummary(getTag())
        break
      case 'Me':
        this.onMe(getTag())
        break
      case 'ExportDate': {
        const v = getAttribute(getTag(), 'value')
        if (v) this.exportDate = localDate(v)
        break
      }
    }

    if (!selfClosing) {
      this.stack.push(name)
      if (name === 'Workout' || name === 'Correlation') this.nestedDepth++
    }
  }

  close(name: string): void {
    // Pop up to and including the matching name (tolerates odd nesting).
    while (this.stack.length > 0) {
      const top = this.stack.pop()!
      if (top === 'Workout' || top === 'Correlation') this.nestedDepth--
      if (top === 'Workout') this.finishWorkout()
      if (top === name) break
    }
  }

  // ---------------------------------------------------------------- records

  private onRecord(tag: string): void {
    const type = getAttribute(tag, 'type')
    if (type === null || !WANTED_RECORDS.has(type)) return
    const a = parseAttributes(tag)
    const start = a.startDate
    if (!start) return

    switch (type) {
      case STEP: {
        const v = Number(a.value)
        if (!Number.isFinite(v)) return
        const key = localDate(start) + '|' + start.slice(11, 13)
        let bySource = this.stepsByHour.get(key)
        if (!bySource) {
          bySource = new Map()
          this.stepsByHour.set(key, bySource)
        }
        const src = a.sourceName ?? ''
        bySource.set(src, (bySource.get(src) ?? 0) + v)
        break
      }
      case VO2: {
        const v = Number(a.value)
        if (Number.isFinite(v) && v > 0) this.vo2.push({ date: localDate(start), value: v })
        break
      }
      case BODY_MASS: {
        const kg = toKg(Number(a.value), a.unit)
        if (kg === null) return
        if (a.unit === 'lb') this.weightUnitVotes.lb++
        else if (a.unit === 'kg') this.weightUnitVotes.kg++
        const d = localDate(start)
        const list = this.weights.get(d)
        if (list) list.push(kg)
        else this.weights.set(d, [kg])
        break
      }
      case SLEEP: {
        const stage = SLEEP_STAGES[a.value]
        const end = a.endDate
        if (!stage || !end) return
        this.sleepSegments.push({
          source: a.sourceName ?? '',
          stage,
          start,
          end,
          startMs: toEpochMs(start),
          endMs: toEpochMs(end),
        })
        break
      }
    }
  }

  // --------------------------------------------------------------- workouts

  private onWorkoutOpen(tag: string, selfClosing: boolean): void {
    const a = parseAttributes(tag)
    const start = a.startDate
    if (!start) return
    const w: WorkoutSummary = {
      type: a.workoutActivityType ?? 'HKWorkoutActivityTypeOther',
      date: localDate(start),
      start: start.slice(0, 16),
      hour: localHour(start),
      durationMinutes: toMinutes(Number(a.duration), a.durationUnit),
      // Older exports put totals on the Workout itself; newer ones use
      // <WorkoutStatistics> children, which overwrite these below.
      distanceKm: a.totalDistance ? toKm(Number(a.totalDistance), a.totalDistanceUnit) : null,
      energyKcal: a.totalEnergyBurned ? toKcal(Number(a.totalEnergyBurned), a.totalEnergyBurnedUnit) : null,
    }
    if (w.distanceKm === 0) w.distanceKm = null
    if (a.totalDistanceUnit) this.voteDistanceUnit(a.totalDistanceUnit)
    this.current = w
    if (selfClosing) this.finishWorkout()
  }

  private onWorkoutStatistics(tag: string): void {
    const w = this.current!
    const a = parseAttributes(tag)
    const type = a.type ?? ''
    if (type.startsWith('HKQuantityTypeIdentifierDistance') && a.sum) {
      const km = toKm(Number(a.sum), a.unit)
      if (km !== null && km > 0) {
        // A workout can have several distance stats (rare); keep the largest.
        w.distanceKm = Math.max(w.distanceKm ?? 0, km)
        if (type === 'HKQuantityTypeIdentifierDistanceWalkingRunning') this.voteDistanceUnit(a.unit)
      }
    } else if (type === 'HKQuantityTypeIdentifierActiveEnergyBurned' && a.sum) {
      const kcal = toKcal(Number(a.sum), a.unit)
      if (kcal !== null) w.energyKcal = kcal
    }
  }

  private finishWorkout(): void {
    if (this.current) this.workouts.push(this.current)
    this.current = null
  }

  private voteDistanceUnit(unit: string | undefined): void {
    if (unit === 'mi') this.distanceUnitVotes.mi++
    else if (unit === 'km') this.distanceUnitVotes.km++
  }

  /** Called for each GPX file in the zip, in whatever order the zip has them. */
  addRoute(route: RouteSummary): void {
    this.routes.set(route.file, route)
  }

  // --------------------------------------------------------------- activity

  private onActivitySummary(tag: string): void {
    const a = parseAttributes(tag)
    const date = a.dateComponents
    if (!date) return
    this.activity.set(date, {
      date,
      moveKcal: num(a.activeEnergyBurned),
      moveKcalGoal: num(a.activeEnergyBurnedGoal),
      moveMinutes: num(a.appleMoveTime),
      moveMinutesGoal: num(a.appleMoveTimeGoal),
      exerciseMinutes: num(a.appleExerciseTime),
      exerciseGoal: num(a.appleExerciseTimeGoal),
      standHours: num(a.appleStandHours),
      standGoal: num(a.appleStandHoursGoal),
    })
  }

  private onMe(tag: string): void {
    const a = parseAttributes(tag)
    const dob = a.HKCharacteristicTypeIdentifierDateOfBirth
    this.dob = dob && /^\d{4}-\d{2}-\d{2}/.test(dob) ? dob.slice(0, 10) : null
    const sex = a.HKCharacteristicTypeIdentifierBiologicalSex
    this.sex =
      sex === 'HKBiologicalSexMale' ? 'male' : sex === 'HKBiologicalSexFemale' ? 'female' : sex === 'HKBiologicalSexOther' ? 'other' : null
  }

  // ----------------------------------------------------------------- finish

  finish(parseMs: number): HealthModel {
    const byDate = <T extends { date: string }>(x: T, y: T) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)

    return {
      version: 1,
      exportDate: this.exportDate,
      me: { dateOfBirth: this.dob, sex: this.sex },
      units: {
        distance: this.distanceUnitVotes.mi > this.distanceUnitVotes.km ? 'mi' : 'km',
        weight: this.weightUnitVotes.lb > this.weightUnitVotes.kg ? 'lb' : 'kg',
      },
      activity: [...this.activity.values()].sort(byDate),
      workouts: this.workouts.sort((x, y) => (x.start < y.start ? -1 : x.start > y.start ? 1 : 0)),
      steps: this.finishSteps(),
      vo2max: this.vo2.sort(byDate),
      weightKg: [...this.weights.entries()]
        .map(([date, list]) => ({ date, value: round(list.reduce((s, v) => s + v, 0) / list.length, 2) }))
        .sort(byDate),
      sleep: buildSleepNights(this.sleepSegments),
      routes: this.linkRoutes(),
      stats: { recordsSeen: this.recordsSeen, workoutsSeen: this.workouts.length, parseMs },
    }
  }

  private linkRoutes(): WorkoutRoute[] {
    const out: WorkoutRoute[] = []
    for (const w of this.workouts) {
      const r = w.routeFile ? this.routes.get(w.routeFile) : undefined
      if (!r) continue
      out.push({
        date: w.date,
        type: w.type,
        distanceKm: r.distanceKm,
        best1kSeconds: r.best1kSeconds,
        best5kSeconds: r.best5kSeconds,
        shape: r.shape,
      })
    }
    return out
  }

  /**
   * iPhone and Watch both count steps while you carry both, so a plain sum
   * double counts. For each hour we take the source with the most steps,
   * which is close to what the Health app shows.
   */
  private finishSteps(): DailyValue[] {
    const perDay = new Map<string, number>()
    for (const [key, bySource] of this.stepsByHour) {
      const date = key.slice(0, 10)
      let max = 0
      for (const v of bySource.values()) if (v > max) max = v
      perDay.set(date, (perDay.get(date) ?? 0) + max)
    }
    return [...perDay.entries()]
      .map(([date, value]) => ({ date, value: Math.round(value) }))
      .sort((a, b) => (a.date < b.date ? -1 : 1))
  }
}

// --------------------------------------------------------------------- sleep

interface SleepSession {
  segments: SleepSegment[]
  startMs: number
  endMs: number
}

/**
 * Turns raw sleep segments into one row per night.
 *
 * 1. Per source, merge segments that are less than an hour apart into sessions.
 * 2. Assign each session to the local date it ends on.
 * 3. For each date keep the session with the most sleep (this drops naps
 *    and avoids adding iPhone and Watch sleep for the same night).
 */
export function buildSleepNights(segments: SleepSegment[]): SleepNight[] {
  const bySource = new Map<string, SleepSegment[]>()
  for (const s of segments) {
    if (s.endMs <= s.startMs) continue
    const list = bySource.get(s.source)
    if (list) list.push(s)
    else bySource.set(s.source, [s])
  }

  const best = new Map<string, SleepNight>()
  for (const list of bySource.values()) {
    list.sort((a, b) => a.startMs - b.startMs)
    let session: SleepSession | null = null
    const sessions: SleepSession[] = []
    for (const seg of list) {
      if (session && seg.startMs - session.endMs <= SLEEP_SESSION_GAP_MS) {
        session.segments.push(seg)
        session.endMs = Math.max(session.endMs, seg.endMs)
      } else {
        session = { segments: [seg], startMs: seg.startMs, endMs: seg.endMs }
        sessions.push(session)
      }
    }

    for (const s of sessions) {
      const night = summariseSession(s)
      if (!night) continue
      const prev = best.get(night.date)
      if (!prev || isBetterNight(night, prev)) best.set(night.date, night)
    }
  }

  return [...best.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
}

/**
 * Watch nights with stages beat iPhone "In bed" estimates (which overstate
 * sleep), unless the staged record is only a short nap.
 */
function isBetterNight(a: SleepNight, b: SleepNight): boolean {
  if (a.staged !== b.staged) {
    const staged = a.staged ? a : b
    const winner = staged.asleepMinutes >= 180 ? staged : a.asleepMinutes > b.asleepMinutes ? a : b
    return winner === a
  }
  return a.asleepMinutes > b.asleepMinutes
}

function summariseSession(s: SleepSession): SleepNight | null {
  const mins = { core: 0, deep: 0, rem: 0, unspecified: 0, awake: 0, inbed: 0 }
  let firstAsleep: SleepSegment | null = null
  let lastEnd: SleepSegment = s.segments[0]
  for (const seg of s.segments) {
    mins[seg.stage] += (seg.endMs - seg.startMs) / 60_000
    if (seg.stage !== 'awake' && seg.stage !== 'inbed' && !firstAsleep) firstAsleep = seg
    if (seg.endMs >= lastEnd.endMs) lastEnd = seg
  }
  const staged = mins.core + mins.deep + mins.rem > 0
  let asleep = mins.core + mins.deep + mins.rem + mins.unspecified
  // Old iPhone "In bed" data has no asleep stages; use it as a duration fallback.
  if (asleep === 0) asleep = mins.inbed
  if (asleep < 1) return null

  const date = localDate(lastEnd.end)
  const startSeg = firstAsleep ?? s.segments[0]
  const startDate = localDate(startSeg.start)
  const bedtime = localMinuteOfDay(startSeg.start) - daysBetween(startDate, date) * 1440

  return {
    date,
    asleepMinutes: round(asleep, 1),
    coreMinutes: round(mins.core, 1),
    deepMinutes: round(mins.deep, 1),
    remMinutes: round(mins.rem, 1),
    awakeMinutes: round(mins.awake, 1),
    staged,
    bedtimeMinutes: bedtime,
    wakeMinutes: localMinuteOfDay(lastEnd.end),
  }
}

// --------------------------------------------------------------------- units

function num(v: string | undefined): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function round(v: number, digits: number): number {
  const f = 10 ** digits
  return Math.round(v * f) / f
}

export function toKm(v: number, unit: string | undefined): number | null {
  if (!Number.isFinite(v)) return null
  switch (unit) {
    case 'km':
      return v
    case 'm':
      return v / 1000
    case 'mi':
      return v * 1.609344
    case 'yd':
      return v * 0.0009144
    case 'ft':
      return v * 0.0003048
    case 'cm':
      return v / 100_000
    default:
      return null
  }
}

export function toKcal(v: number, unit: string | undefined): number | null {
  if (!Number.isFinite(v)) return null
  switch (unit) {
    case 'Cal':
    case 'kcal':
      return v
    case 'kJ':
      return v / 4.184
    case 'cal':
      return v / 1000
    default:
      return null
  }
}

export function toKg(v: number, unit: string | undefined): number | null {
  if (!Number.isFinite(v) || v <= 0) return null
  switch (unit) {
    case 'kg':
      return v
    case 'lb':
      return v * 0.45359237
    case 'g':
      return v / 1000
    case 'st':
      return v * 6.35029318
    default:
      return null
  }
}

export function toMinutes(v: number, unit: string | undefined): number {
  if (!Number.isFinite(v)) return 0
  switch (unit) {
    case 'hr':
      return v * 60
    case 's':
      return v / 60
    default:
      return v
  }
}
