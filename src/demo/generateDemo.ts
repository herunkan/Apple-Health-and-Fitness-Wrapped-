/**
 * A made-up but realistic two years of Apple Watch data for the
 * "Try with sample data" button. Generated in the browser from a fixed seed,
 * so the demo looks the same every time and no real person's data ships in
 * the repo.
 *
 * The story it tells: a morning runner who picks up strength training in the
 * spring of the latest year, sleeps steadily and slowly gets fitter.
 */
import { addDays, eachDay } from '../parser/dates'
import type { ActivityDay, DailyValue, HealthModel, SleepNight, WorkoutSummary } from '../parser/types'

/** Small, fast, seeded random number generator (mulberry32). */
function rng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const RUN = 'HKWorkoutActivityTypeRunning'
const STRENGTH = 'HKWorkoutActivityTypeTraditionalStrengthTraining'
const HIKE = 'HKWorkoutActivityTypeHiking'
const WALK = 'HKWorkoutActivityTypeWalking'
const YOGA = 'HKWorkoutActivityTypeYoga'

/** @param today `YYYY-MM-DD`; the demo ends here and starts on January 1 of the year before. */
export function generateDemoModel(today: string): HealthModel {
  const r = rng(20261217)
  const gauss = () => (r() + r() + r() + r() - 2) / 0.816 // roughly N(0, 1)
  const year = +today.slice(0, 4)
  const start = `${year - 1}-01-01`
  const days = eachDay(start, today)
  const strengthFrom = `${year}-04-01`

  const activity: ActivityDay[] = []
  const workouts: WorkoutSummary[] = []
  const steps: DailyValue[] = []
  const vo2max: DailyValue[] = []
  const weightKg: DailyValue[] = []
  const sleep: SleepNight[] = []

  days.forEach((date, i) => {
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay() // 0 = Sunday
    const month = +date.slice(5, 7)
    const summer = month >= 5 && month <= 9
    const holiday = (month === 12 && +date.slice(8) > 22) || r() < 0.03
    const progress = i / days.length // 0 -> 1, gets fitter over time
    const todays: WorkoutSummary[] = []

    const add = (type: string, hour: number, minutes: number, km: number | null) => {
      const w: WorkoutSummary = {
        type,
        date,
        start: `${date} ${String(hour).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}`,
        hour,
        durationMinutes: Math.round(minutes * 10) / 10,
        distanceKm: km === null ? null : Math.round(km * 100) / 100,
        energyKcal: Math.round(minutes * (type === RUN ? 11 : 7)),
      }
      todays.push(w)
    }

    if (!holiday) {
      // Runs on Tuesday, Thursday, Saturday mornings; a long run some Sundays.
      if ((dow === 2 || dow === 4 || dow === 6) && r() < 0.85) {
        const km = 5 + r() * 4 + (summer ? 1 : 0)
        add(RUN, 6 + Math.floor(r() * 2), km * (5.8 - progress * 0.5 + gauss() * 0.15), km)
      }
      if (dow === 0 && r() < 0.45) {
        const km = 12 + r() * 9
        add(RUN, 8, km * (6.1 - progress * 0.4), km)
      }
      // Strength three times a week from April of the latest year.
      if (date >= strengthFrom && (dow === 1 || dow === 3 || dow === 5) && r() < 0.9) {
        add(STRENGTH, 7, 45 + r() * 20, null)
      }
      // Weekend hikes in summer, walks and yoga now and then.
      if (dow === 6 && summer && r() < 0.35) add(HIKE, 10, 120 + r() * 120, 8 + r() * 10)
      if (r() < 0.12) add(WALK, 18, 25 + r() * 30, 2 + r() * 2.5)
      if (dow === 3 && date < strengthFrom && r() < 0.6) add(YOGA, 19, 30 + r() * 20, null)
    }
    workouts.push(...todays)

    const workoutMin = todays.reduce((a, w) => a + w.durationMinutes, 0)
    const exercise = Math.max(0, Math.round(workoutMin * 0.9 + 14 + r() * 24 + (holiday ? -10 : 0)))
    const moveKcal = Math.round(330 + exercise * 6 + gauss() * 60)
    const standHours = holiday ? 9 : r() < 0.9 ? 12 + Math.floor(r() * 4) : 10
    activity.push({
      date,
      moveKcal,
      moveKcalGoal: 520,
      moveMinutes: 0,
      moveMinutesGoal: 0,
      exerciseMinutes: exercise,
      exerciseGoal: 30,
      standHours,
      standGoal: 12,
    })

    const runKm = todays.filter((w) => w.type === RUN || w.type === HIKE).reduce((a, w) => a + (w.distanceKm ?? 0), 0)
    steps.push({ date, value: Math.max(1500, Math.round(5600 + runKm * 650 + gauss() * 1500 + (dow === 0 || dow === 6 ? 700 : 0))) })

    if (todays.some((w) => w.type === RUN) && r() < 0.6) {
      vo2max.push({ date, value: Math.round((35.4 + progress * 3.8 + (summer ? 0.5 : 0) + gauss() * 0.5) * 10) / 10 })
    }

    if (dow === 1 || (r() < 0.15 && !holiday)) {
      weightKg.push({ date, value: Math.round((68.5 - progress * 2.2 + Math.sin(i / 58) * 0.4 + gauss() * 0.35) * 100) / 100 })
    }

    if (r() < 0.94) {
      const asleep = Math.max(300, Math.round((7.3 + gauss() * 0.55 - (dow === 0 ? -0.3 : 0)) * 60))
      const deep = Math.round(asleep * (0.15 + gauss() * 0.02))
      const rem = Math.round(asleep * (0.23 + gauss() * 0.025))
      const bedtime = Math.round(-45 + gauss() * 28 + (dow === 6 || dow === 0 ? 35 : 0))
      sleep.push({
        date,
        asleepMinutes: asleep,
        coreMinutes: asleep - deep - rem,
        deepMinutes: deep,
        remMinutes: rem,
        awakeMinutes: Math.round(12 + r() * 20),
        staged: true,
        bedtimeMinutes: bedtime,
        wakeMinutes: bedtime + asleep + 20,
      })
    }
  })

  return {
    version: 1,
    exportDate: today,
    me: { dateOfBirth: '1994-05-10', sex: 'female' },
    units: { distance: 'km', weight: 'kg' },
    activity,
    workouts,
    steps,
    vo2max,
    weightKg,
    sleep,
    stats: { recordsSeen: 0, workoutsSeen: workouts.length, parseMs: 0 },
  }
}

/** Today's date in the browser's time zone, `YYYY-MM-DD`. */
export function localToday(): string {
  const d = new Date()
  return addDays(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, 0)
}
