import { useMemo, useState } from 'react'
import { DropZone } from './components/DropZone'
import { PosterView } from './components/poster/PosterView'
import { StoryPlayer } from './components/story/StoryPlayer'
import { SummaryView } from './components/SummaryView'
import { loadSampleModel, SAMPLE_LABEL } from './demo/sample'
import { fmt } from './format'
import { availablePeriods, computeSummary, defaultPeriod } from './metrics/summary'
import type { ParseProgress } from './parser/parseExport'
import { parseInWorker } from './parser/parseInWorker'
import type { HealthModel } from './parser/types'

type State =
  | { step: 'start'; error?: string }
  | { step: 'parsing'; fileName: string; progress: ParseProgress | null; elapsedMs: number }
  | { step: 'done'; model: HealthModel; demo?: boolean }

export default function App() {
  const [state, setState] = useState<State>({ step: 'start' })

  const handleFile = async (file: File) => {
    const startedAt = performance.now()
    setState({ step: 'parsing', fileName: file.name, progress: null, elapsedMs: 0 })
    try {
      const model = await parseInWorker(file, (progress) => {
        const elapsedMs = performance.now() - startedAt
        setState((s) => (s.step === 'parsing' ? { ...s, progress, elapsedMs } : s))
      })
      setState({ step: 'done', model })
    } catch (e) {
      setState({ step: 'start', error: (e as Error).message })
    }
  }

  const handleSample = async () => {
    try {
      setState({ step: 'done', model: await loadSampleModel(), demo: true })
    } catch (e) {
      setState({ step: 'start', error: (e as Error).message })
    }
  }

  return (
    <main className="app">
      {state.step === 'start' && (
        <Start onFile={handleFile} onError={(error) => setState({ step: 'start', error })} onDemo={handleSample} error={state.error} />
      )}
      {state.step === 'parsing' && <Parsing {...state} />}
      {state.step === 'done' && <Results model={state.model} demo={state.demo} onReset={() => setState({ step: 'start' })} />}
    </main>
  )
}

function Start({ onFile, onError, onDemo, error }: { onFile: (f: File) => void; onError: (m: string) => void; onDemo: () => void; error?: string }) {
  return (
    <>
      <header className="hero">
        <div className="eyebrow">Apple Watch Year Wrap</div>
        <h1>Your year, on your wrist.</h1>
        <p>Drop in your Apple Health export and see your year in workouts, rings, sleep and more.</p>
      </header>
      <DropZone onFile={onFile} onError={onError} />
      <div className="demo-link">
        <span>No export handy?</span>
        <button className="button secondary" onClick={onDemo}>
          See a sample wrap
        </button>
        <span className="demo-note">Real Apple Watch data from the person who built this site, shared with permission.</span>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div className="help">
        <section>
          <h2>Get your export</h2>
          <ol>
            <li>Open the Health app on your iPhone.</li>
            <li>Tap your picture, then Export All Health Data.</li>
            <li>AirDrop or save the export.zip to this computer.</li>
          </ol>
        </section>
        <section>
          <h2>Private by design</h2>
          <p>
            Everything runs in this browser tab. Nothing is uploaded, and it's all gone when you close the tab. The
            code is open source.
          </p>
        </section>
      </div>
    </>
  )
}

function Parsing({ fileName, progress, elapsedMs }: { fileName: string; progress: ParseProgress | null; elapsedMs: number }) {
  const pct = progress ? Math.min(100, (progress.bytesRead / progress.totalBytes) * 100) : 0
  const secs = elapsedMs / 1000
  return (
    <div className="progress" aria-live="polite">
      <h2>Reading your year…</h2>
      <div className="bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <p>
        {fileName}
        {progress && ` · ${fmt(progress.recordsSeen / 1e6, 1)} million records · ${fmt(secs)} s`}
      </p>
    </div>
  )
}

function Results({ model, demo, onReset }: { model: HealthModel; demo?: boolean; onReset: () => void }) {
  const periods = useMemo(() => availablePeriods(model), [model])
  const [periodId, setPeriodId] = useState(() => defaultPeriod(model).id)
  const period = periods.find((p) => p.id === periodId) ?? periods[0]
  const summary = useMemo(() => computeSummary(model, period), [model, period])
  const partial = summary.dataThrough && summary.dataThrough < period.end
  const [playing, setPlaying] = useState(false)
  const [poster, setPoster] = useState(false)
  // Weight is shown by default, with one switch that hides it from the
  // stats, the story and the poster.
  const [showWeight, setShowWeight] = useState(true)
  const visible = useMemo(() => (showWeight ? summary : { ...summary, weight: null }), [summary, showWeight])

  return (
    <>
      <div className="results-bar">
        <div className="controls">
          <label htmlFor="period" className="sub">
            Year
          </label>
          <select id="period" value={period.id} onChange={(e) => setPeriodId(e.target.value)}>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <button className="button secondary" onClick={onReset}>
          New file
        </button>
      </div>

      {/* The story is the main event, so it gets the middle of the screen. */}
      <section className="results-hero">
        <div className="eyebrow">{demo ? 'Sample · the creator’s real data' : 'Your year in review'}</div>
        <h1>{period.label}</h1>
        <p className="results-hero-ready">{demo ? 'A sample wrap is ready.' : 'Your wrap is ready.'}</p>
        {demo && (
          <p className="sample-banner">
            This is the real data of the person who built this site, not yours.{' '}
            <button className="link-button inline" onClick={onReset}>
              Use my own export
            </button>
          </p>
        )}
        <button className="button play-button" onClick={() => setPlaying(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 5v14l11-7z" fill="currentColor" />
          </svg>
          {demo ? 'Play the sample story' : 'Play your story'}
        </button>
        <button className="link-button" onClick={() => setPoster(true)}>
          Or get the one-page poster
        </button>
        {summary.weight && (
          <label className="weight-switch">
            <input type="checkbox" checked={showWeight} onChange={(e) => setShowWeight(e.target.checked)} />
            <span>Show my weight</span>
            <small>{showWeight ? 'Included in your story and poster. Untick to hide it.' : 'Hidden from your story, poster and stats.'}</small>
          </label>
        )}
        <p className="results-hero-sub">
          {partial ? `So far, through ${summary.dataThrough}` : `${period.start} to ${period.end}`}
          {summary.previous.available ? ` · compared with ${summary.previous.period.label}` : ''}
        </p>
      </section>

      <h2 className="results-details">All the numbers</h2>
      <SummaryView summary={visible} units={model.units} />
      {poster && <PosterView summary={summary} units={model.units} onClose={() => setPoster(false)} showWeight={showWeight} onShowWeightChange={setShowWeight} />}
      {playing && <StoryPlayer summary={visible} units={model.units} onClose={() => setPlaying(false)} sampleLabel={demo ? SAMPLE_LABEL : undefined} />}
      <p className="footnote">
        {demo
          ? 'This sample is the real data of the person who built this site, shared with permission (birth year only, no routes). Drop in your own export to see yours. '
          : null}
        {!demo && <>Read {fmt(model.stats.recordsSeen / 1e6, 1)} million records in {fmt(model.stats.parseMs / 1000, 1)} s, all on this
        device. </>}
        Not medical advice.
      </p>
    </>
  )
}
