import { useEffect, useRef, useState } from 'react'
import { renderToPng, shareOrDownload } from '../../export/exportPng'
import type { YearSummary } from '../../metrics/summary'
import type { HealthModel } from '../../parser/types'
import { Poster } from './Poster'

interface Props {
  summary: YearSummary
  units: HealthModel['units']
  onClose: () => void
}

export function PosterView({ summary, units, onClose }: Props) {
  const [showWeight, setShowWeight] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const save = async () => {
    setStatus('Making your poster…')
    try {
      const blob = await renderToPng(<Poster summary={summary} units={units} showWeight={showWeight} />, {
        width: 540,
        height: 960,
        pixelRatio: 2,
      })
      await shareOrDownload(blob, `year-wrap-${summary.period.id}-poster.png`)
      setStatus('Saved as PNG')
    } catch {
      setStatus('Sorry, the poster could not be made')
    }
    setTimeout(() => setStatus(null), 2500)
  }

  return (
    <div className="poster-overlay" role="dialog" aria-modal="true" aria-label="Your year poster">
      <div className="poster-toolbar">
        <button className="button" onClick={save}>
          Save poster
        </button>
        {summary.weight && (
          <label>
            <input type="checkbox" checked={showWeight} onChange={(e) => setShowWeight(e.target.checked)} />
            Show my weight
          </label>
        )}
        <button ref={closeRef} className="button secondary" onClick={onClose}>
          Close
        </button>
        {status && (
          <span role="status" className="sub">
            {status}
          </span>
        )}
      </div>
      <div className="poster-stage">
        <Poster summary={summary} units={units} showWeight={showWeight} />
      </div>
    </div>
  )
}
