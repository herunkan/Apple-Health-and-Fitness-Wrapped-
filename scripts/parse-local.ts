/**
 * Run the same parser the website uses, from the command line.
 *
 *   npm run parse -- path/to/export.zip [year]
 *
 * Prints the computed summary for one year. Handy for checking numbers
 * against the Health app without opening the browser. Nothing is written
 * to disk unless you pass --save-model <file>.
 */
import { createReadStream, statSync, writeFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { parseExport } from '../src/parser/parseExport'
import { availablePeriods, computeSummary, defaultPeriod } from '../src/metrics/summary'

const args = process.argv.slice(2)
const saveIdx = args.indexOf('--save-model')
const savePath = saveIdx >= 0 ? args.splice(saveIdx, 2)[1] : null
const [file, yearArg] = args
if (!file) {
  console.error('Usage: npm run parse -- path/to/export.zip [year] [--save-model model.json]')
  process.exit(1)
}

const size = statSync(file).size
const stream = Readable.toWeb(createReadStream(file, { highWaterMark: 1 << 20 })) as ReadableStream<Uint8Array>
let lastPct = -1
const model = await parseExport(stream, size, (p) => {
  const pct = Math.floor((p.bytesRead / p.totalBytes) * 100)
  if (pct !== lastPct && pct % 10 === 0) {
    lastPct = pct
    process.stderr.write(`  ${pct}%  ${(p.recordsSeen / 1e6).toFixed(2)}M records\n`)
  }
})
console.error(`Parsed in ${(model.stats.parseMs / 1000).toFixed(1)} s, ${model.stats.recordsSeen.toLocaleString()} records`)
if (savePath) writeFileSync(savePath, JSON.stringify(model))

const periods = availablePeriods(model)
console.error('Periods:', periods.map((p) => p.id).join(', '))
const period = periods.find((p) => p.id === yearArg) ?? defaultPeriod(model)
console.log(JSON.stringify(computeSummary(model, period), (k, v) => (k === 'heatmap' || k === 'trend' || k === 'monthly' ? `[${v.length} items]` : v), 2))
