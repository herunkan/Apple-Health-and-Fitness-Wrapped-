/** 53 x 7 calendar of daily exercise minutes, GitHub-style. Pure SVG. */
interface Props {
  days: { date: string; exerciseMinutes: number | null }[]
}

const CELL = 14
const GAP = 3

function level(min: number | null): string {
  if (min === null) return '#141416'
  if (min < 1) return '#222226'
  if (min < 15) return 'rgba(166,255,0,0.22)'
  if (min < 30) return 'rgba(166,255,0,0.45)'
  if (min < 60) return 'rgba(166,255,0,0.72)'
  return '#a6ff00'
}

export function Heatmap({ days }: Props) {
  if (days.length === 0) return null
  // Weeks start on Sunday; pad the first column so weekdays line up.
  const firstDow = new Date(`${days[0].date}T12:00:00Z`).getUTCDay()
  const cells = days.map((d, i) => {
    const idx = i + firstDow
    return { ...d, col: Math.floor(idx / 7), row: idx % 7 }
  })
  const cols = cells[cells.length - 1].col + 1
  const width = cols * (CELL + GAP)
  const height = 7 * (CELL + GAP)
  const active = days.filter((d) => (d.exerciseMinutes ?? 0) >= 1).length

  return (
    <svg className="heatmap" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Exercise heatmap: active on ${active} of ${days.length} days`}>
      {cells.map((c) => (
        <rect key={c.date} x={c.col * (CELL + GAP)} y={c.row * (CELL + GAP)} width={CELL} height={CELL} rx={3} fill={level(c.exerciseMinutes)}>
          <title>{`${c.date}: ${c.exerciseMinutes === null ? 'no data' : `${Math.round(c.exerciseMinutes)} min`}`}</title>
        </rect>
      ))}
    </svg>
  )
}
