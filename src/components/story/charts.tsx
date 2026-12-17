/** Tiny SVG charts for the story cards. One chart per card at most. */

export function Sparkline({ values, labels, height = 120 }: { values: number[]; labels?: [string, string]; height?: number }) {
  if (values.length < 2) return null
  const w = 300
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pad = 10
  const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (w - pad * 2), pad + (1 - (v - min) / span) * (height - pad * 2)])
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const [lx, ly] = pts[pts.length - 1]
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${w} ${height}`} aria-hidden="true">
        <path d={d} fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={lx} cy={ly} r={7} fill="currentColor" />
      </svg>
      {labels && (
        <div className="chart-labels">
          <span>{labels[0]}</span>
          <span>{labels[1]}</span>
        </div>
      )}
    </div>
  )
}

/** Three concentric activity rings, filled to the share of days each ring was closed. */
export function Rings({ move, exercise, stand }: { move: number; exercise: number; stand: number }) {
  const rings = [
    { r: 84, share: move, color: '#a6ff00' },
    { r: 60, share: exercise, color: '#d9ff8f' },
    { r: 36, share: stand, color: '#f5f5f7' },
  ]
  return (
    <svg className="rings" viewBox="0 0 200 200" aria-hidden="true">
      {rings.map(({ r, share, color }) => {
        const c = 2 * Math.PI * r
        return (
          <g key={r} transform="rotate(-90 100 100)">
            <circle cx={100} cy={100} r={r} fill="none" stroke={color} strokeOpacity={0.2} strokeWidth={20} />
            <circle
              className="ring-arc"
              cx={100}
              cy={100}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={20}
              strokeLinecap="round"
              strokeDasharray={`${c * Math.min(1, share)} ${c}`}
            />
          </g>
        )
      })}
    </svg>
  )
}

/** The year as a portrait grid: 7 columns (days of the week) by ~53 rows (weeks). */
export function YearGrid({ days }: { days: { date: string; exerciseMinutes: number | null }[] }) {
  if (!days.length) return null
  const firstDow = new Date(`${days[0].date}T12:00:00Z`).getUTCDay()
  const rows = Math.ceil((days.length + firstDow) / 7)
  const cell = 10
  const gap = 3
  const fill = (m: number | null) =>
    m === null ? 'rgba(255,255,255,0.04)' : m < 1 ? 'rgba(255,255,255,0.1)' : m < 15 ? 'rgba(166,255,0,0.25)' : m < 30 ? 'rgba(166,255,0,0.5)' : m < 60 ? 'rgba(166,255,0,0.78)' : '#a6ff00'
  return (
    <svg className="year-grid" viewBox={`0 0 ${7 * (cell + gap)} ${rows * (cell + gap)}`} aria-hidden="true">
      {days.map((d, i) => {
        const idx = i + firstDow
        return <rect key={d.date} x={(idx % 7) * (cell + gap)} y={Math.floor(idx / 7) * (cell + gap)} width={cell} height={cell} rx={2.5} fill={fill(d.exerciseMinutes)} />
      })}
    </svg>
  )
}

/** Horizontal bars with labels, longest first. */
export function Bars({ rows }: { rows: { label: string; value: number; note: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ul className="story-bars">
      {rows.map((r, i) => (
        <li key={r.label} style={{ animationDelay: `${0.15 + i * 0.08}s` }}>
          <div className="story-bar-label">
            <span>{r.label}</span>
            <span className="dim">{r.note}</span>
          </div>
          <div className="story-bar-track">
            <div className="story-bar-fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** One bar split into parts, for sleep stages. */
export function SplitBar({ parts }: { parts: { label: string; share: number; color: string }[] }) {
  return (
    <div className="split">
      <div className="split-bar">
        {parts.map((p) => (
          <div key={p.label} style={{ width: `${p.share * 100}%`, background: p.color }} />
        ))}
      </div>
      <div className="split-legend">
        {parts.map((p) => (
          <span key={p.label}>
            <i style={{ background: p.color }} />
            {p.label} {Math.round(p.share * 100)}%
          </span>
        ))}
      </div>
    </div>
  )
}
