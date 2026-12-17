/** Friendly names for HealthKit workout types. Unknown ones are derived from the identifier. */
const NAMES: Record<string, string> = {
  TraditionalStrengthTraining: 'Strength training',
  FunctionalStrengthTraining: 'Functional strength',
  HighIntensityIntervalTraining: 'HIIT',
  CoreTraining: 'Core training',
  PreparationAndRecovery: 'Recovery',
  MixedCardio: 'Mixed cardio',
  MindAndBody: 'Mind and body',
  PaddleSports: 'Paddle sports',
  StairClimbing: 'Stair climbing',
  CrossTraining: 'Cross training',
  SnowSports: 'Snow sports',
  CooldownExercise: 'Cooldown',
  SocialDance: 'Dance',
  CardioDance: 'Dance',
  Other: 'Other',
}

export function workoutLabel(type: string): string {
  const key = type.replace('HKWorkoutActivityType', '')
  if (NAMES[key]) return NAMES[key]
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}
