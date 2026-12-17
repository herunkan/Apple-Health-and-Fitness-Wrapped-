import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { YearSummary } from '../../metrics/summary'
import type { HealthModel } from '../../parser/types'
import { buildStoryCards } from './cards'
import './story.css'
import { useReducedMotion } from './useReducedMotion'

interface Props {
  summary: YearSummary
  units: HealthModel['units']
  onClose: () => void
}

/** How long each card stays before moving on by itself. */
const CARD_MS = 7000

/**
 * Full-screen, tap-through 9:16 story, like the ones on Instagram or Spotify.
 * Tap the right side (or press →) for next, the left side (←) for back,
 * hold or press Space to pause, Esc to close.
 */
export function StoryPlayer({ summary, units, onClose }: Props) {
  const cards = useMemo(() => buildStoryCards(summary, units), [summary, units])
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const reduced = useReducedMotion()
  const closeRef = useRef<HTMLButtonElement>(null)
  // With reduced motion, cards don't advance on their own.
  const autoPlay = !reduced

  const next = useCallback(() => setIndex((i) => (i < cards.length - 1 ? i + 1 : i)), [cards.length])
  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), [])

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

  return (
    <div className="story-overlay" role="dialog" aria-modal="true" aria-label="Your year in review">
      <div className={`story-frame theme-${card.theme}`}>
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
          </span>
          <div className="story-top-buttons">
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
        <section key={card.id} className="story-card" aria-live="polite" aria-label={card.label}>
          {card.content}
        </section>

        <button className="story-nav prev" onClick={prev} aria-label="Previous card" disabled={index === 0} />
        <button
          className="story-nav next"
          onClick={last ? onClose : next}
          aria-label={last ? 'Finish' : 'Next card'}
          onPointerDown={() => setPaused(true)}
          onPointerUp={() => setPaused(false)}
          onPointerLeave={() => setPaused(false)}
        />
      </div>
    </div>
  )
}
