import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import FormField from '../ui/FormField'
import { IMAGE_TYPES, validateImage } from './websiteForm'

/** value: { image, file } */
export default function ImageField({ label, value, onChange, disabled = false, className = '' }) {
  const inputRef = useRef(null)
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const { image, file } = value

  useEffect(() => {
    if (!file) {
      setPreview(image?.url || '')
      return undefined
    }
    const objectUrl = URL.createObjectURL(file)
    setPreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file, image])

  const pick = (next) => {
    if (!next) return
    const err = validateImage(next)
    setError(err)
    if (!err) onChange({ image, file: next })
  }

  const open = () => inputRef.current?.click()

  return (
    <FormField
      label={label}
      className={className}
      error={error}
      helper="JPG, PNG, WEBP, AVIF or GIF. Max 5 MB."
    >
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        className="hidden"
        aria-label={label}
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {preview ? (
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <img
            src={preview}
            alt={`${label} preview`}
            className="w-full sm:w-72 aspect-video object-cover rounded-lg border border-border bg-surface-muted"
          />
          <div className="flex flex-col gap-2 min-w-0">
            <p className="text-[12px] text-text-secondary truncate">
              {file?.name || image?.originalName || label}
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={open}>
                <ImagePlus size={14} /> Change
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm text-danger"
                disabled={disabled}
                onClick={() => {
                  setError('')
                  onChange({ image: null, file: null })
                }}
              >
                <Trash2 size={14} /> Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          className="w-full rounded-lg border-[1.5px] border-dashed border-[#9B9BB0] bg-surface-muted py-8 flex flex-col items-center gap-2 text-text-secondary hover:border-primary hover:text-primary transition-colors"
          onClick={open}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            pick(e.dataTransfer.files?.[0])
          }}
        >
          <ImagePlus size={24} />
          <span className="text-[13px] font-medium">Click or drop an image to upload</span>
        </button>
      )}
    </FormField>
  )
}
