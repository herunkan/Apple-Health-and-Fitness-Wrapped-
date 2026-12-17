import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate'
import { HealthAggregator } from './aggregator'
import { parseGpx } from './gpx'
import type { HealthModel } from './types'
import { XmlTagScanner } from './xmlScanner'

export interface ParseProgress {
  /** Bytes of the dropped file read so far. */
  bytesRead: number
  totalBytes: number
  recordsSeen: number
}

export class ExportError extends Error {}

/**
 * Stream an Apple Health `export.zip` (or a bare `export.xml`) and return the
 * compact daily model. Works the same in a Web Worker and in Node, so the
 * command-line test script and the website share one code path.
 */
export async function parseExport(
  stream: ReadableStream<Uint8Array>,
  totalBytes: number,
  onProgress?: (p: ParseProgress) => void,
): Promise<HealthModel> {
  const t0 = performance.now()
  const agg = new HealthAggregator()
  const scanner = new XmlTagScanner(agg)
  const decoder = new TextDecoder('utf-8')
  const feedText = (bytes: Uint8Array, final: boolean) => {
    scanner.write(decoder.decode(bytes, { stream: !final }))
  }

  const reader = stream.getReader()
  let bytesRead = 0
  let lastReport = 0
  const report = (force = false) => {
    const now = performance.now()
    if (!onProgress || (!force && now - lastReport < 150)) return
    lastReport = now
    onProgress({ bytesRead, totalBytes, recordsSeen: agg.recordsSeen })
  }

  const first = await reader.read()
  if (first.done || !first.value) throw new ExportError('The file is empty.')
  const isZip = first.value[0] === 0x50 && first.value[1] === 0x4b // "PK"

  let foundXml = false
  let pending: Error | null = null
  let unzip: Unzip | null = null

  if (isZip) {
    unzip = new Unzip()
    unzip.register(UnzipInflate)
    unzip.register(UnzipPassThrough)
    unzip.onfile = (file) => {
      if (isRouteFile(file.name)) {
        const chunks: Uint8Array[] = []
        file.ondata = (err, data, final) => {
          if (err) return void (pending = err)
          chunks.push(data)
          if (!final) return
          try {
            const text = new TextDecoder().decode(concat(chunks))
            const route = parseGpx(file.name.split('/').pop()!, text)
            if (route) agg.addRoute(route)
          } catch {
            // A broken route file shouldn't stop the whole export.
          }
        }
        file.start()
        return
      }
      if (foundXml || !isExportXml(file.name)) return
      foundXml = true
      file.ondata = (err, data, final) => {
        if (err) {
          pending = err
          return
        }
        try {
          feedText(data, final)
        } catch (e) {
          pending = e as Error
        }
      }
      file.start()
    }
  } else {
    foundXml = true
  }

  const push = (chunk: Uint8Array, final: boolean) => {
    bytesRead += chunk.length
    try {
      if (unzip) unzip.push(chunk, final)
      else feedText(chunk, final)
      if (pending) throw pending
    } catch (e) {
      if (unzip && !(e instanceof ExportError)) {
        throw new ExportError(
          'That zip looks damaged or incomplete. Export again from the Health app, and wait for the file to finish copying before you drop it here.',
        )
      }
      throw e
    }
    report()
  }

  push(first.value, false)
  for (;;) {
    const { done, value } = await reader.read()
    if (done) {
      push(new Uint8Array(0), true)
      break
    }
    push(value, false)
  }

  if (!foundXml) {
    throw new ExportError(
      "We couldn't find export.xml in that zip. Use the export.zip from Health > your profile > Export All Health Data.",
    )
  }
  scanner.end()
  report(true)
  const model = agg.finish(Math.round(performance.now() - t0))
  if (model.stats.recordsSeen === 0 && model.activity.length === 0 && model.workouts.length === 0) {
    throw new ExportError("That file doesn't look like an Apple Health export.")
  }
  return model
}

/**
 * The main export file. It is `export.xml` in English, but iPhones set to other
 * languages translate the name (e.g. `导出.xml`), so accept any .xml at the top
 * of the export folder except the clinical `*_cda.xml` and macOS `._` files.
 */
export function isExportXml(path: string): boolean {
  if (path.startsWith('__MACOSX/') || path.includes('/__MACOSX/')) return false
  const parts = path.split('/')
  const base = parts.pop() ?? ''
  if (base === 'export.xml') return true
  if (!/\.xml$/i.test(base) || /_cda\.xml$/i.test(base) || base.startsWith('._')) return false
  // Only directly inside the export folder (or the zip root), never in subfolders like workout-routes/.
  return parts.length === 0 || (parts.length === 1 && /health/i.test(parts[0])) || parts.at(-1) === 'apple_health_export'
}

/** GPX route files: `workout-routes/*.gpx` at any depth, skipping macOS metadata. */
export function isRouteFile(path: string): boolean {
  if (path.startsWith('__MACOSX/') || path.includes('/__MACOSX/')) return false
  return /(^|\/)workout-routes\/[^/]+\.gpx$/i.test(path)
}

function concat(chunks: Uint8Array[]): Uint8Array {
  if (chunks.length === 1) return chunks[0]
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}
