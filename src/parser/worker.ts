/// <reference lib="webworker" />
/**
 * Runs the parser off the main thread so the page stays smooth while a
 * 1 GB export is processed. The file never leaves the browser: the worker
 * reads it from disk and sends back only the small daily model.
 */
import { ExportError, parseExport } from './parseExport'
import type { WorkerRequest, WorkerResponse } from './workerProtocol'

declare const self: DedicatedWorkerGlobalScope

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { file } = event.data
  const post = (msg: WorkerResponse) => self.postMessage(msg)
  try {
    const model = await parseExport(file.stream(), file.size, (p) => post({ kind: 'progress', progress: p }))
    post({ kind: 'done', model })
  } catch (e) {
    const message =
      e instanceof ExportError ? e.message : `Something went wrong while reading the file (${(e as Error).message ?? e}).`
    post({ kind: 'error', message })
  }
}
