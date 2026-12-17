import { useRef, useState, type DragEvent } from 'react'
import { isExportXml } from '../parser/parseExport'

interface Props {
  onFile: (file: File) => void
  onError?: (message: string) => void
}

/** Read every entry of a dropped folder (browsers hand them out in batches). */
function readAll(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader()
  const out: FileSystemEntry[] = []
  return new Promise((resolve, reject) => {
    const next = () =>
      reader.readEntries((batch) => {
        if (!batch.length) return resolve(out)
        out.push(...batch)
        next()
      }, reject)
    next()
  })
}

/**
 * Macs often unzip export.zip by themselves, so people drop the
 * apple_health_export folder instead. Find the export file inside it.
 */
async function findExportInFolder(dir: FileSystemDirectoryEntry, depth = 0): Promise<File | null> {
  const entries = await readAll(dir)
  for (const e of entries) {
    if (e.isFile && isExportXml(`${dir.name}/${e.name}`)) {
      return new Promise((resolve, reject) => (e as FileSystemFileEntry).file(resolve, reject))
    }
  }
  if (depth > 0) return null
  for (const e of entries) {
    if (e.isDirectory && e.name !== 'workout-routes' && e.name !== 'electrocardiograms') {
      const found = await findExportInFolder(e as FileSystemDirectoryEntry, depth + 1)
      if (found) return found
    }
  }
  return null
}

/** Drag-and-drop target that also works as a regular file picker (keyboard and touch friendly). */
export function DropZone({ onFile, onError }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const entry = e.dataTransfer.items?.[0]?.webkitGetAsEntry?.()
    if (entry?.isDirectory) {
      findExportInFolder(entry as FileSystemDirectoryEntry)
        .then((file) =>
          file
            ? onFile(file)
            : onError?.("That folder doesn't contain export.xml. Drop the export.zip, or the apple_health_export folder."),
        )
        .catch(() => onError?.("We couldn't read that folder. Try dropping export.xml or export.zip instead."))
      return
    }
    const file = e.dataTransfer.files[0]
    if (file) onFile(file)
  }

  return (
    <label
      className={`dropzone${dragging ? ' dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <strong>Drop your export.zip here</strong>
      <span>or click to choose it. Your data never leaves this device.</span>
      <input
        ref={input}
        type="file"
        accept=".zip,.xml,application/zip,text/xml"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onFile(file)
          e.target.value = ''
        }}
      />
      <span className="button" aria-hidden="true">
        Choose file
      </span>
    </label>
  )
}
