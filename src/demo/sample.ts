/**
 * The "See a sample wrap" data: the real Apple Watch data of the person who
 * built this site, shared on purpose so visitors can try it without an export.
 *
 * It is a trimmed copy of the parsed model (public/sample/sample-wrap.json):
 * birth year only instead of the full date, no weight, and no route shapes.
 * It loads only when someone asks for the sample, so it costs nothing otherwise.
 */
import type { HealthModel } from '../parser/types'

export const SAMPLE_LABEL = 'Sample: the creator’s real data'
/** Short form for tight spots like the story's top bar. */
export const SAMPLE_SHORT = 'Sample · the creator’s data'

export async function loadSampleModel(): Promise<HealthModel> {
  const res = await fetch(`${import.meta.env.BASE_URL}sample/sample-wrap.json`)
  if (!res.ok) throw new Error(`Couldn't load the sample (${res.status}).`)
  return (await res.json()) as HealthModel
}
