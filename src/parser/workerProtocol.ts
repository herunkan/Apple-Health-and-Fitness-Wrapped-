import type { ParseProgress } from './parseExport'
import type { HealthModel } from './types'

export interface WorkerRequest {
  file: File
}

export type WorkerResponse =
  | { kind: 'progress'; progress: ParseProgress }
  | { kind: 'done'; model: HealthModel }
  | { kind: 'error'; message: string }
