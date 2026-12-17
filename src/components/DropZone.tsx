import { useRef, useState, type DragEvent } from 'react'

interface Props {
  onFile: (file: File) => void
}

/** Drag-and-drop target that also works as a regular file picker (keyboard and touch friendly). */
export function DropZone({ onFile }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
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
