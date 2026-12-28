import { useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import FormField from '../ui/FormField'
import { IMAGE_TYPES, rowKey, validateImage } from './websiteForm'

const MAX = 20

function Thumb({ item }) {
  const [src, setSrc] = useState(item.url || '')
  useEffect(() => {
    if (!item.file) {
      setSrc(item.url || '')
      return undefined
    }
    const objectUrl = URL.createObjectURL(item.file)
    setSrc(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [item.file, item.url])
  return src ? <img src={src} alt={item.originalName || 'Gallery image'} className="w-full h-full object-cover" /> : null
}

export default function GalleryField({ items, onChange, disabled = false, className = '' }) {
  const inputRef = useRef(null)
  const [error, setError] = useState('')

  const addFiles = (files) => {
    const next = []
    let err = ''
    for (const file of files) {
      const invalid = validateImage(file)
      if (invalid) {
        err = `${file.name}: ${invalid}`
        continue
      }
      if (items.length + next.length >= MAX) {
        err = `You can add up to ${MAX} gallery images`
        break
      }
      next.push({ key: rowKey('img'), file, originalName: file.name })
    }
    setError(err)
    if (next.length) onChange([...items, ...next])
  }

  return (
    <FormField
      label={`Gallery Images (${items.length}/${MAX})`}
      className={className}
      error={error}
      helper="Optional. JPG, PNG, WEBP, AVIF or GIF, max 5 MB each."
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={IMAGE_TYPES.join(',')}
        className="hidden"
        aria-label="Gallery Images"
        onChange={(e) => {
          addFiles([...e.target.files])
          e.target.value = ''
        }}
      />
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {items.map((item, index) => (
          <div
            key={item.key}
            className="relative aspect-square rounded-lg overflow-hidden border border-border bg-surface-muted"
          >
            <Thumb item={item} />
            <button
              type="button"
              disabled={disabled}
              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-white/90 text-danger flex items-center justify-center shadow"
              aria-label={`Remove gallery image ${index + 1}`}
              onClick={() => onChange(items.filter((i) => i.key !== item.key))}
            >
              <X size={13} />
            </button>
          </div>
        ))}
        {items.length < MAX ? (
          <button
            type="button"
            disabled={disabled}
            className="aspect-square rounded-lg border-[1.5px] border-dashed border-[#9B9BB0] bg-surface-muted flex flex-col items-center justify-center gap-1 text-text-secondary hover:border-primary hover:text-primary transition-colors"
            onClick={() => inputRef.current?.click()}
          >
            <Plus size={20} />
            <span className="text-[12px] font-medium">Add images</span>
          </button>
        ) : null}
      </div>
    </FormField>
  )
}
