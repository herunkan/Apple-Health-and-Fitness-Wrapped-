import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { YearSummary } from '../../metrics/summary'
import type { HealthModel } from '../../parser/types'
import { renderToPng, shareOrDownload } from '../../export/exportPng'
import { SAMPLE_SHORT } from '../../demo/generateDemo'
import { buildStoryCards } from './cards'
import { ExportFrame } from './ExportFrame'
import './story.css'
import { useReducedMotion } from './useReducedMotion'

interface Props {
  summary: YearSummary
  units: HealthModel['units']
  onClose: () => void
  /** Set for the demo, so nobody mistakes the made-up person for themselves. */
  sampleLabel?: string
}

/** How long each card stays before moving on by itself. */
const CARD_MS = 7000

/** A horizontal drag longer than this (px) counts as a swipe instead of a tap. */
const SWIPE_PX = 40

/**
 * Full-screen 9:16 story, one card at a time, like Instagram or Spotify.
 * Swipe left/right (or drag with a mouse) to move between cards; tap the right
 * side (or press →) for next, the left side (←) for back; hold or press Space
 * to pause; Esc to close.
 */
export function StoryPlayer({ summary, units, onClose, sampleLabel }: Props) {
  const cards = useMemo(() => buildStoryCards(summary, units), [summary, units])
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const reduced = useReducedMotion()
  const closeRef = useRef<HTMLButtonElement>(null)
  // With reduced motion, cards don't advance on their own.
  const autoPlay = !reduced

  // Which way the last move went, so the new card slides in from that side.
  const [direction, setDirection] = useState<'next' | 'prev'>('next')
  const next = useCallback(() => {
    setDirection('next')
    setIndex((i) => (i < cards.length - 1 ? i + 1 : i))
  }, [cards.length])
  const prev = useCallback(() => {
    setDirection('prev')
    setIndex((i) => Math.max(0, i - 1))
  }, [])

  // Swipe tracking. dragX moves the card with the finger while dragging.
  const drag = useRef<{ x: number; y: number; id: number } | null>(null)
  const swiped = useRef(false)
  const [dragX, setDragX] = useState(0)

  const onPointerDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('.story-top')) return
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    swiped.current = false
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - d.y)) setDragX(dx)
  }
  const onPointerEnd = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    setDragX(0)
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(e.clientY - d.y)) return
    swiped.current = true // the tap zones ignore the click that follows a swipe
    if (dx < 0) next()
    else prev()
  }
  const tap = (fn: () => void) => () => {
    if (swiped.current) {
      swiped.current = false
      return
    }
    fn()
  }

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') prev()
      else if (e.key === 'Escape') onClose()
      else if (e.key === ' ') {
        e.preventDefault()
        setPaused((p) => !p)
      } else return
    }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [next, prev, onClose])

  const card = cards[index]
  const last = index === cards.length - 1
  const [note, setNote] = useState<string | null>(null)

  const save = async () => {
    setPaused(true)
    setNote('Making your image…')
    try {
      // 360 x 640 CSS px at 3x = 1080 x 1920, the size Instagram and TikTok stories use.
      const blob = await renderToPng(<ExportFrame card={card} sampleLabel={sampleLabel} />, { width: 360, height: 640, pixelRatio: 3 })
      const how = await shareOrDownload(blob, `year-wrap-${summary.period.id}-${String(index + 1).padStart(2, '0')}-${card.id}.png`)
      setNote(how === 'downloaded' ? 'Saved as PNG' : null)
    } catch {
      setNote('Sorry, that image could not be made')
    }
    setTimeout(() => setNote(null), 2500)
  }

  return (
    <div className="story-overlay" role="dialog" aria-modal="true" aria-label="Your year in review">
      <div
        className={`story-frame theme-${card.theme}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <div className="story-progress" aria-hidden="true">
          {cards.map((c, i) => (
            <div key={c.id} className="story-seg">
              <div
                className={`story-seg-fill${i < index ? ' done' : ''}${i === index ? (autoPlay ? ' running' : ' done') : ''}`}
                style={{
                  animationDuration: `${CARD_MS}ms`,
                  animationPlayState: paused ? 'paused' : 'running',
                }}
                onAnimationEnd={i === index && !last ? next : undefined}
              />
            </div>
          ))}
        </div>

        <div className="story-top">
          <span className="story-count">
            {index + 1} / {cards.length}
            {sampleLabel && <span className="story-sample"> · {SAMPLE_SHORT}</span>}
          </span>
          <div className="story-top-buttons">
            {card.shareable !== false && (
              <button className="story-icon" onClick={save} aria-label="Save this card as an image">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
            {autoPlay && (
              <button className="story-icon" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play' : 'Pause'}>
                {paused ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5v14l11-7z" fill="currentColor" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" />
                  </svg>
                )}
              </button>
            )}
            <button ref={closeRef} className="story-icon" onClick={onClose} aria-label="Close story">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        {/* key forces a remount so entrance animations and count-ups replay */}
        <section
          key={card.id}
          className={`story-card${reduced ? '' : ` enter-${direction}`}${dragX ? ' dragging' : ''}`}
          style={dragX ? { transform: `translateX(${dragX}px)`, opacity: 1 - Math.min(Math.abs(dragX) / 600, 0.4) } : undefined}
          aria-live="polite"
          aria-label={card.label}
        >
          {card.content}
        </section>

        {note && (
          <div className="story-save-note" role="status">
            {note}
          </div>
        )}

        <button className="story-nav prev" onClick={tap(prev)} aria-label="Previous card" disabled={index === 0} />
        <button
          className="story-nav next"
          onClick={tap(last ? onClose : next)}
          aria-label={last ? 'Finish' : 'Next card'}
          onPointerDown={() => setPaused(true)}
          onPointerUp={() => setPaused(false)}
          onPointerLeave={() => setPaused(false)}
        />
      </div>
    </div>
  )
}
