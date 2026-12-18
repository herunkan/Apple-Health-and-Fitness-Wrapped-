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

/** Who the sample data belongs to: a made-up person, shown wherever the demo appears. */
export const SAMPLE_PERSON = { name: 'Alex', age: 32, sex: 'woman', blurb: 'a made-up runner' }
export const SAMPLE_LABEL = `Sample: ${SAMPLE_PERSON.name}, ${SAMPLE_PERSON.age}, ${SAMPLE_PERSON.blurb}`
/** Short form for tight spots like the story's top bar. */
export const SAMPLE_SHORT = `Sample · ${SAMPLE_PERSON.name} (made up)`
import type { ActivityDay, DailyValue, HealthModel, SleepNight, WorkoutRoute, WorkoutSummary } from '../parser/types'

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
  const routes: WorkoutRoute[] = []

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
    for (const w of todays) {
      if ((w.type !== RUN && w.type !== HIKE) || !w.distanceKm) continue
      const pace = (w.durationMinutes * 60) / w.distanceKm // seconds per km
      routes.push({
        date,
        type: w.type,
        distanceKm: w.distanceKm,
        best1kSeconds: w.type === RUN ? Math.round(pace * (0.86 + r() * 0.06)) : null,
        best5kSeconds: w.type === RUN && w.distanceKm >= 5 ? Math.round(5 * pace * (0.95 + r() * 0.04)) : null,
        shape: demoShape(r),
      })
    }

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
    routes,
    stats: { recordsSeen: 0, workoutsSeen: workouts.length, parseMs: 0 },
  }
}

/** A made-up wobbly loop or out-and-back, in a unit box. */
function demoShape(r: () => number): [number, number][] {
  const loop = r() < 0.6
  const k = [r() * 0.35, r() * 0.25, r() * 0.15]
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28]
  const stretch = 0.5 + r() * 0.8
  const pts: [number, number][] = []
  for (let i = 0; i < 120; i++) {
    const a = (i / 119) * Math.PI * 2
    if (loop) {
      const rad = 1 + k[0] * Math.sin(2 * a + ph[0]) + k[1] * Math.sin(3 * a + ph[1]) + k[2] * Math.sin(5 * a + ph[2])
      pts.push([Math.cos(a) * rad * stretch, Math.sin(a) * rad])
    } else {
      const s = i < 60 ? i / 59 : (119 - i) / 59
      pts.push([s * 2 + k[0] * Math.sin(s * 9 + ph[0]) + (i < 60 ? 0 : 0.04), k[1] * 2 * Math.sin(s * 5 + ph[1]) + (i < 60 ? 0 : 0.04)])
    }
  }
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const size = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY)
  return pts.map(([x, y]) => [Math.round(((x - minX) / size) * 1000) / 1000, Math.round(((y - minY) / size) * 1000) / 1000])
}

/** Today's date in the browser's time zone, `YYYY-MM-DD`. */
export function localToday(): string {
  const d = new Date()
  return addDays(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, 0)
}
