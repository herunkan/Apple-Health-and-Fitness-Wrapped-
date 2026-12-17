/**
 * The compact, per-day model the parser produces.
 *
 * This is everything the app keeps from the export: a few thousand small
 * rows instead of millions of raw records. It is plain JSON, so it can be
 * sent from the Web Worker to the page, cached, or saved as demo data.
 */

/** A local calendar date in the timezone the data was recorded in, `YYYY-MM-DD`. */
export type LocalDate = string

export interface ActivityDay {
  date: LocalDate
  /** Active energy (Move ring), kcal. */
  moveKcal: number
  moveKcalGoal: number
  /** Move minutes, used instead of kcal for some users (for example kids). */
  moveMinutes: number
  moveMinutesGoal: number
  exerciseMinutes: number
  exerciseGoal: number
  standHours: number
  standGoal: number
}

export interface WorkoutSummary {
  /** Raw HealthKit type, for example `HKWorkoutActivityTypeRunning`. */
  type: string
  date: LocalDate
  /** Local start time `YYYY-MM-DD HH:MM`. */
  start: string
  /** Local hour of day the workout started, 0 to 23. */
  hour: number
  durationMinutes: number
  distanceKm: number | null
  energyKcal: number | null
  /** GPX file of the workout's route, if it has one. */
  routeFile?: string
}

/** A workout's GPS route, reduced to numbers and a relative shape (no coordinates). */
export interface WorkoutRoute {
  date: LocalDate
  /** HealthKit workout type of the workout this route belongs to. */
  type: string
  distanceKm: number
  best1kSeconds: number | null
  best5kSeconds: number | null
  /** Points in a unit box; first and last 300 m trimmed. */
  shape: [number, number][]
}

export interface DailyValue {
  date: LocalDate
  value: number
}

export interface SleepNight {
  /** The date the night ends on (the morning you wake up). */
  date: LocalDate
  asleepMinutes: number
  coreMinutes: number
  deepMinutes: number
  remMinutes: number
  awakeMinutes: number
  /** True when the night has Apple Watch sleep stages (Core, Deep, REM). */
  staged: boolean
  /** Minutes from midnight of `date` when sleep started; negative means the evening before. */
  bedtimeMinutes: number
  /** Minutes from midnight of `date` when sleep ended. */
  wakeMinutes: number
}

export type BiologicalSex = 'male' | 'female' | 'other' | null

export interface HealthModel {
  version: 1
  /** When the export was made, `YYYY-MM-DD`. */
  exportDate: LocalDate | null
  me: {
    dateOfBirth: LocalDate | null
    sex: BiologicalSex
  }
  /** Units the person uses in the Health app, inferred from the export. */
  units: {
    distance: 'km' | 'mi'
    weight: 'kg' | 'lb'
  }
  activity: ActivityDay[]
  workouts: WorkoutSummary[]
  /** Steps per day, iPhone and Watch de-duplicated. */
  steps: DailyValue[]
  /** VO2 max readings, mL/kg/min. */
  vo2max: DailyValue[]
  /** Body weight per weigh-in day (mean of that day), kg. */
  weightKg: DailyValue[]
  sleep: SleepNight[]
  /** Routes linked to workouts; empty when the export had no GPX files. */
  routes: WorkoutRoute[]
  stats: {
    recordsSeen: number
    workoutsSeen: number
    parseMs: number
  }
}
