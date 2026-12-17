import FormField from './FormField'
import { formatCurrency } from '../../utils/format'

/** Pending = max(0, fare − advance); empty fare → empty pending */
export function calcDriverPending(fare, advance) {
  if (fare === '' || fare == null || fare === undefined) return ''
  const f = Number(fare)
  if (!Number.isFinite(f)) return ''
  const a = Number(advance)
  const adv = Number.isFinite(a) ? a : 0
  return String(Math.round(Math.max(0, f - adv) * 100) / 100)
}

/** Build optional assign / PATCH body keys from form strings */
export function driverFareBodyFromForm(form = {}) {
  const body = {}
  if (form.driverFare !== undefined) {
    body.driverFare = form.driverFare === '' || form.driverFare == null ? null : Number(form.driverFare)
  }
  if (form.driverAdvancePaid !== undefined) {
    body.driverAdvancePaid =
      form.driverAdvancePaid === '' || form.driverAdvancePaid == null
        ? null
        : Number(form.driverAdvancePaid)
  }
  return body
}

export function moneyToInput(v) {
  if (v == null || v === '') return ''
  const n = Number(v)
  return Number.isFinite(n) ? String(n) : ''
}

export function resolveBookingTotalFare(rowOrBooking) {
  if (!rowOrBooking) return null
  const booking = rowOrBooking.booking || rowOrBooking
  const n = Number(
    booking?.totalAmount ?? rowOrBooking.totalAmount ?? rowOrBooking.quotationAmount ?? NaN
  )
  return Number.isFinite(n) ? n : null
}

export function isDriverFareOverTotal(driverFare, totalFare) {
  if (totalFare == null || !Number.isFinite(Number(totalFare))) return false
  if (driverFare === '' || driverFare == null) return false
  const d = Number(driverFare)
  if (!Number.isFinite(d)) return false
  return d > Number(totalFare)
}

/** How much margin goes negative when driver fare > total (0 if not over). */
export function driverFareDeficit(driverFare, totalFare) {
  if (!isDriverFareOverTotal(driverFare, totalFare)) return 0
  return Math.round((Number(driverFare) - Number(totalFare)) * 100) / 100
}

export function driverFareOverConfirmMessage(driverFare, totalFare) {
  const loss = driverFareDeficit(driverFare, totalFare)
  const d = Number(driverFare)
  const t = Number(totalFare)
  return `Driver fare (${formatCurrency(d)}) is higher than total fare (${formatCurrency(t)}). Margin will go negative by ${formatCurrency(loss)} (−${formatCurrency(loss)}). Continue assign?`
}

/**
 * Optional Driver fare / Advanced / Pending (auto) fields for Assign fleet UIs.
 * Shows booking total fare above; warns (does not block) if driver fare exceeds it.
 */
export default function DriverFareFields({
  driverFare = '',
  driverAdvancePaid = '',
  totalFare = null,
  onChange,
  compact = false,
  disabled = false,
}) {
  const pending = calcDriverPending(driverFare, driverAdvancePaid)
  const inputClass = compact ? 'form-input !py-1.5 text-[12px]' : 'form-input'
  const totalN = totalFare == null || totalFare === '' ? null : Number(totalFare)
  const hasTotal = totalN != null && Number.isFinite(totalN)
  const overTotal = isDriverFareOverTotal(driverFare, totalN)

  return (
    <div className="space-y-2">
      {hasTotal ? (
        <div className="rounded-md border border-border bg-surface-muted px-3 py-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <span className="text-[11px] uppercase tracking-wide text-text-secondary">
            Total fare
          </span>
          <span className="text-[13px] font-semibold tabular-nums">
            {formatCurrency(totalN)}
          </span>
        </div>
      ) : null}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
        <FormField label="Driver fare" className="!mb-0" helper="Optional">
          <input
            type="number"
            min="0"
            step="0.01"
            className={inputClass}
            value={driverFare}
            disabled={disabled}
            placeholder="0"
            onChange={(e) => onChange?.({ driverFare: e.target.value })}
          />
        </FormField>
        <FormField label="Advanced" className="!mb-0" helper="Optional">
          <input
            type="number"
            min="0"
            step="0.01"
            className={inputClass}
            value={driverAdvancePaid}
            disabled={disabled}
            placeholder="0"
            onChange={(e) => onChange?.({ driverAdvancePaid: e.target.value })}
          />
        </FormField>
        <FormField label="Pending" className="!mb-0" helper="Auto">
          <input
            type="text"
            className={`${inputClass} bg-surface-muted`}
            value={pending}
            readOnly
            tabIndex={-1}
            placeholder="—"
          />
        </FormField>
      </div>
      {overTotal ? (
        <p className="text-[12px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-md px-2.5 py-1.5">
          Driver fare ({formatCurrency(Number(driverFare))}) is higher than total (
          {formatCurrency(totalN)}). On submit you will confirm — margin goes{' '}
          <strong>−{formatCurrency(driverFareDeficit(driverFare, totalN))}</strong>.
        </p>
      ) : null}
    </div>
  )
}
