import { Plus, Trash2 } from 'lucide-react'
import { rowKey } from './websiteForm'

export default function ListEditor({ title, description, rows, onChange, placeholder, icon: Icon, tone = '' }) {
  const add = () => onChange([...rows, { key: rowKey(), value: '' }])

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-3 mb-1 pb-3 border-b border-border">
        <div>
          <h3 className="text-[15px] font-semibold text-text flex items-center gap-2">
            {Icon ? <Icon size={16} className={tone} /> : null}
            {title}
          </h3>
          {description ? <p className="text-[12px] text-text-secondary mt-0.5">{description}</p> : null}
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={add} aria-label={`Add ${title} item`}>
          <Plus size={14} /> Add
        </button>
      </div>

      <div className="mt-4 space-y-2">
        {rows.length === 0 ? (
          <p className="text-[13px] text-text-secondary">No items yet. Click Add to create one.</p>
        ) : null}
        {rows.map((row, index) => (
          <div key={row.key} className="flex items-center gap-2">
            <input
              className="form-input"
              maxLength={500}
              value={row.value}
              aria-label={`${title} ${index + 1}`}
              placeholder={placeholder || `${title} ${index + 1}`}
              autoFocus={!row.value}
              onChange={(e) =>
                onChange(rows.map((r) => (r.key === row.key ? { ...r, value: e.target.value } : r)))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (row.value.trim()) add()
                }
              }}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm !px-2 text-danger shrink-0"
              onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
              aria-label={`Remove ${title} ${index + 1}`}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
