/**
 * Personas: one label that sums up the year (spec, "Personas (draft)").
 * Each rule has a strength score (how far past its threshold you are). Every
 * persona whose rule is met is listed, strongest first, up to 3.
 * Thresholds are first guesses, to tune against real and demo data.
 */
import type { WorkoutSummary } from '../parser/types'
import type { YearSummary } from './summary'

export interface Persona {
  id: string
  name: string
  line: string
  /** Up to 3 short facts that back the label up. */
  facts: string[]
  score: number
}

/** Up to this many personas are shown, strongest first. */
export const MAX_PERSONAS = 3

export interface PersonaResult {
  /** 1 to 3 personas the year qualifies for, strongest first. */
  personas: Persona[]
}

const STRENGTH = new Set(['Strength training', 'Functional strength'])
const OUTDOOR = new Set(['Hiking', 'Walking', 'Cycling', 'Running'])

export function choosePersona(s: Omit<YearSummary, 'persona'>, workouts: WorkoutSummary[]): PersonaResult {
  const candidates: Persona[] = []
  const add = (p: Omit<Persona, 'score'>, score: number) => {
    if (score >= 0) candidates.push({ ...p, score })
  }

  const weeks = Math.max(1, (s.heatmap.length || 365) / 7)
  const types = s.sportMix.types
  const totalMin = s.sportMix.totalMinutes || 1
  const top = types[0]
  const topShare = top ? top.minutes / totalMin : 0
  const pct = (x: number) => `${Math.round(x * 100)}%`

  // Time of day. Every workout happens at some hour, so this is weaker
  // evidence than the other rules: its score is damped.
  const TIME_WEIGHT = 0.4
  if (workouts.length >= 20) {
    const morning = workouts.filter((w) => w.hour < 12).length / workouts.length
    add(
      {
        id: 'morning-mover',
        name: 'The Morning Mover',
        line: 'You got it done before lunch, most days of the year.',
        facts: [`${pct(morning)} of workouts started before noon`],
      },
      ((morning - 0.5) / 0.5) * TIME_WEIGHT,
    )
    add(
      {
        id: 'days-end-grinder',
        name: 'The Day’s-End Grinder',
        line: 'Work first, then the workout. You never let the day win.',
        facts: [`${pct(1 - morning)} of workouts started after noon`],
      },
      ((0.5 - morning) / 0.5) * TIME_WEIGHT - 0.0001, // "more than 50%"
    )
  }

  if (top && STRENGTH.has(top.label)) {
    const perWeek = top.sessions / weeks
    if (perWeek >= 2)
      add(
        {
          id: 'iron-regular',
          name: 'The Iron Regular',
          line: 'The gym knows your name.',
          facts: [`${top.sessions} strength sessions`, `${perWeek.toFixed(1)} a week on average`],
        },
        (perWeek - 2) / 2,
      )
  }

  if (top?.label === 'Running' && top.distanceKm >= 300)
    add(
      {
        id: 'road-runner',
        name: 'The Road Runner',
        line: 'You ran far enough to cross a small country.',
        facts: [`${Math.round(top.distanceKm)} km of running`],
      },
      (top.distanceKm - 300) / 300,
    )

  const outdoorMin = types.filter((t) => OUTDOOR.has(t.label) && t.label !== 'Running').reduce((a, t) => a + t.minutes, 0)
  const outdoorShare = outdoorMin / totalMin
  if (s.sportMix.totalSessions >= 10 && outdoorShare >= 0.4)
    add(
      {
        id: 'explorer',
        name: 'The Explorer',
        line: 'You collected places, not just miles.',
        facts: [`${pct(outdoorShare)} of workout time was hiking, walking or riding`],
      },
      (outdoorShare - 0.4) / 0.4,
    )

  const r = s.rings
  if (r.daysTracked >= 30) {
    const closedShare = r.allClosedDays / r.daysTracked
    if (closedShare >= 0.7 || r.longestStreak.days >= 60)
      add(
        {
          id: 'streak-keeper',
          name: 'The Streak Keeper',
          line: 'Consistency is your superpower.',
          facts: [`Rings closed on ${pct(closedShare)} of days`, `Longest streak: ${r.longestStreak.days} days`],
        },
        Math.max((closedShare - 0.7) / 0.3, (r.longestStreak.days - 60) / 60),
      )
  }

  if (s.sleep && s.sleep.averageHours >= 7 && s.sleep.bedtimeSpreadMinutes < 45)
    add(
      {
        id: 'steady-sleeper',
        name: 'The Steady Sleeper',
        line: 'Your body clock runs like a Swiss watch.',
        facts: [`${s.sleep.averageHours.toFixed(1)} h of sleep a night`, `Bedtime within ${s.sleep.bedtimeSpreadMinutes} min, most nights`],
      },
      (45 - s.sleep.bedtimeSpreadMinutes) / 45,
    )

  const { firstHalfTop, secondHalfTop } = s.sportMix
  if (firstHalfTop && secondHalfTop && firstHalfTop !== secondHalfTop)
    add(
      {
        id: 'shape-shifter',
        name: 'The Shape Shifter',
        line: 'You reinvented your training this year.',
        facts: [`${firstHalfTop} in the first half, ${secondHalfTop} in the second`],
      },
      0.3,
    )

  candidates.sort((a, b) => b.score - a.score)
  const fallback: Persona = {
    id: 'all-rounder',
    name: 'The All-Rounder',
    line: 'A little bit of everything, every week.',
    facts: types.slice(0, 3).map((t) => `${t.label} · ${t.sessions} workouts`),
    score: 0,
  }
  // Spec: fall back when no rule is met or no single type tops 35% of time.
  if (candidates.length === 0) return { personas: [fallback] }
  if (topShare < 0.35 && candidates[0].score < 0.5) return { personas: [fallback, ...candidates].slice(0, MAX_PERSONAS) }
  return { personas: candidates.slice(0, MAX_PERSONAS) }
}
