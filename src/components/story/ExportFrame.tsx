import type { StoryCard } from './cards'
import './story.css'

/** A card laid out for a 1080 x 1920 image: fixed size, no controls, small credit line. */
export function ExportFrame({ card, sampleLabel }: { card: StoryCard; sampleLabel?: string }) {
  return (
    <div className={`story-frame export theme-${card.theme}`}>
      <section className="story-card">{card.content}</section>
      <p className="story-watermark">{sampleLabel ? `${sampleLabel} · not real data` : 'Apple Watch Year Wrap'}</p>
    </div>
  )
}
