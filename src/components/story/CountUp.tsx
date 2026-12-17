import { useContext, useEffect, useState } from 'react'
import { StaticContext } from '../../export/StaticContext'
import { useReducedMotion } from './useReducedMotion'

interface Props {
  value: number
  format: (n: number) => string
  durationMs?: number
}

/** Counts up to a number when the card appears. Shows the final value at once with reduced motion. */
export function CountUp({ value, format, durationMs = 1100 }: Props) {
  const isStatic = useContext(StaticContext)
  const reduced = useReducedMotion() || isStatic
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (reduced) return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const eased = 1 - (1 - t) ** 3
      setShown(value * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, durationMs, reduced])

  // Screen readers get the final number, not every frame.
  return (
    <>
      <span aria-hidden="true">{format(reduced ? value : shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}
