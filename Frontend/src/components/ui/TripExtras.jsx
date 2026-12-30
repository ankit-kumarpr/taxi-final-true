import { Plus, Trash2 } from 'lucide-react'
import { cleanStoppages, newStoppageRow, tripExtrasSummary } from '../../utils/tripExtras'

export function StoppagesEditor({ rows = [], onChange, disabled = false }) {
  const add = () => onChange([...rows, newStoppageRow()])
  const update = (key, value) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, value } : r)))
  const remove = (key) => onChange(rows.filter((r) => r.key !== key))

  return (
    <div className="space-y-2">
      {rows.length ? (
        <ol className="grid grid-cols-1 gap-x-3 gap-y-2 @md:grid-cols-2 @3xl:grid-cols-3">
          {rows.map((row, idx) => (
            <li key={row.key} className="grid grid-cols-[24px_minmax(0,1fr)_30px] items-center gap-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-light text-[11px] font-semibold text-primary">
                {idx + 1}
              </span>
              <input
                className="form-input"
                aria-label={`Stoppage ${idx + 1}`}
                placeholder="Stop address / area"
                value={row.value}
                disabled={disabled}
                autoFocus={!row.value && idx === rows.length - 1}
                onChange={(e) => update(row.key, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (row.value.trim()) add()
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-ghost !w-[30px] !px-0 text-text-secondary"
                disabled={disabled}
                title="Remove stoppage"
                aria-label={`Remove stoppage ${idx + 1}`}
                onClick={() => remove(row.key)}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      <button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={add}>
        <Plus size={13} /> Add stoppage
      </button>
    </div>
  )
}

export function StoppagesList({ items }) {
  const list = cleanStoppages(items)
  if (!list.length) return '—'
  return (
    <ol className="list-decimal space-y-0.5 pl-4">
      {list.map((s, i) => (
        <li key={`${i}-${s}`} className="break-words">
          {s}
        </li>
      ))}
    </ol>
  )
}

/** Read-only trip details carried over from the lead. */
export function TripExtrasSummary({ lead, boxed = true }) {
  if (!lead) return null
  const stops = cleanStoppages(lead.stoppages)
  const items = [
    ['Zone', lead.zone?.name],
    ['Booking reference', lead.bookingReference],
    ['Passengers', lead.passengers],
    ['Luggage', lead.luggage],
  ].filter(([, v]) => v != null && v !== '')
  if (!items.length && !stops.length) return null
  return (
    <div
      className={`space-y-2 text-[12px] ${
        boxed ? 'rounded-lg border border-border bg-surface-muted/60 px-3 py-2.5' : ''
      }`}
    >
      {items.length ? (
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {items.map(([label, value]) => (
            <p key={label}>
              <span className="text-text-secondary">{label}: </span>
              <span className="font-medium text-text">{value}</span>
            </p>
          ))}
        </div>
      ) : null}
      {stops.length ? (
        <div>
          <p className="text-text-secondary mb-0.5">Stoppages ({stops.length})</p>
          <div className="font-medium text-text">
            <StoppagesList items={stops} />
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function StoppagesHint({ items }) {
  const list = cleanStoppages(items)
  if (!list.length) return null
  return (
    <p className="truncate text-[10px] text-text-secondary" title={list.map((s, i) => `${i + 1}. ${s}`).join('\n')}>
      {list.length} stop{list.length === 1 ? '' : 's'}: {list.join(', ')}
    </p>
  )
}

export function TripExtrasHint({ lead }) {
  const text = tripExtrasSummary(lead)
  if (!text) return null
  return (
    <p className="truncate text-[10px] text-text-secondary" title={text}>
      {text}
    </p>
  )
}

export function ZoneHint({ value }) {
  if (!value) return null
  return (
    <p className="truncate text-[10px] text-text-secondary" title={`Zone: ${value}`}>
      Zone: {value}
    </p>
  )
}

export function BookingRefHint({ value }) {
  if (!value) return null
  return (
    <p className="truncate text-[10px] font-normal tracking-normal text-text-secondary" title={`Booking reference: ${value}`}>
      Ref: {value}
    </p>
  )
}
