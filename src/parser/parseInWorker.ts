import type { ParseProgress } from './parseExport'
import type { HealthModel } from './types'
import type { WorkerRequest, WorkerResponse } from './workerProtocol'

/** Parse a dropped file in a Web Worker. Resolves with the daily model. */
export function parseInWorker(file: File, onProgress: (p: ParseProgress) => void): Promise<HealthModel> {
  return new Promise((resolve, reject) => {
    // Vite bundles this worker for us thanks to the `new URL(..., import.meta.url)` pattern.
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const msg = e.data
      if (msg.kind === 'progress') onProgress(msg.progress)
      else {
        worker.terminate()
        if (msg.kind === 'done') resolve(msg.model)
        else reject(new Error(msg.message))
      }
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'The parser stopped unexpectedly.'))
    }
    worker.postMessage({ file } satisfies WorkerRequest)
  })
}
