import { toPng } from 'html-to-image'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { StaticContext } from './StaticContext'

interface Options {
  /** CSS size the node is laid out at; the PNG is this times pixelRatio. */
  width: number
  height: number
  pixelRatio: number
}

/**
 * Render a React node off-screen at a fixed size and turn it into a PNG.
 * Everything happens in the browser; the image is never uploaded.
 */
export async function renderToPng(node: ReactNode, { width, height, pixelRatio }: Options): Promise<Blob> {
  const host = document.createElement('div')
  host.className = 'export-host'
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;height:${height}px;pointer-events:none;`
  document.body.appendChild(host)
  const root = createRoot(host)
  try {
    flushSync(() => root.render(<StaticContext.Provider value={true}>{node}</StaticContext.Provider>))
    await document.fonts?.ready
    // Let layout settle for one frame.
    await new Promise((r) => requestAnimationFrame(() => r(null)))
    const target = host.firstElementChild as HTMLElement
    const dataUrl = await toPng(target, { width, height, pixelRatio, cacheBust: true })
    return await (await fetch(dataUrl)).blob()
  } finally {
    root.unmount()
    host.remove()
  }
}

/** Share the image where the browser supports it (phones), otherwise download it. */
export async function shareOrDownload(blob: Blob, fileName: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], fileName, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
