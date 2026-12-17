import { formatCurrency } from '../../utils/format'

export function sumExtras(toll, parking, other) {
  const n = (v) => {
    const x = Number(v)
    return Number.isFinite(x) ? x : 0
  }
  return Math.round((n(toll) + n(parking) + n(other)) * 100) / 100
}

/** Pending = max(0, fare + extras − advance); empty fare and no extras → empty */
export function calcDriverPending(fare, advance, toll = 0, parking = 0, other = 0) {
  const extras = sumExtras(toll, parking, other)
  const hasFare = fare !== '' && fare != null && fare !== undefined
  const f = hasFare ? Number(fare) : NaN
  if (!hasFare && extras <= 0) return ''
  const fareN = Number.isFinite(f) ? f : 0
  const a = Number(advance)
  const adv = Number.isFinite(a) ? a : 0
  return String(Math.round(Math.max(0, fareN + extras - adv) * 100) / 100)
}

/** Build optional assign / PATCH body keys from form strings */
export function driverFareBodyFromForm(form = {}) {
  const body = {}
  if (form.driverFare !== undefined) {
    body.driverFare =
      form.driverFare === '' || form.driverFare == null ? null : Number(form.driverFare)
  }
  if (form.driverAdvancePaid !== undefined) {
    body.driverAdvancePaid =
      form.driverAdvancePaid === '' || form.driverAdvancePaid == null
        ? null
        : Number(form.driverAdvancePaid)
  }
  if (form.tollCharges !== undefined) {
    body.tollCharges =
      form.tollCharges === '' || form.tollCharges == null ? null : Number(form.tollCharges)
  }
  if (form.parkingCharges !== undefined) {
    body.parkingCharges =
      form.parkingCharges === '' || form.parkingCharges == null
        ? null
        : Number(form.parkingCharges)
  }
  if (form.otherCharges !== undefined) {
    body.otherCharges =
      form.otherCharges === '' || form.otherCharges == null ? null : Number(form.otherCharges)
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

function MiniMoney({ label, value, disabled, onChange, readOnly = false }) {
  return (
    <label className="min-w-0 flex flex-col gap-0.5">
      <span className="text-[10px] font-medium uppercase tracking-wide text-text-secondary">
        {label}
      </span>
      <input
        type={readOnly ? 'text' : 'number'}
        min={readOnly ? undefined : '0'}
        step={readOnly ? undefined : '0.01'}
        className={`w-full rounded-md border border-border bg-white px-2 py-1.5 text-[12px] tabular-nums outline-none focus:border-primary ${
          readOnly || disabled ? 'bg-surface-muted text-text' : ''
        }`}
        value={value}
        disabled={disabled}
        readOnly={readOnly}
        tabIndex={readOnly ? -1 : undefined}
        placeholder="0"
        onChange={(e) => onChange?.(e.target.value)}
      />
    </label>
  )
}

/**
 * Driver settlement: base + extras → Driver fare (total), advance, pending.
 */
export default function DriverFareFields({
  driverFare = '',
  driverAdvancePaid = '',
  tollCharges = '',
  parkingCharges = '',
  otherCharges = '',
  totalFare = null,
  onChange,
  compact = false,
  disabled = false,
  fareDisabled = false,
  showExtras = true,
}) {
  const fareLocked = disabled || fareDisabled
  const extras = sumExtras(tollCharges, parkingCharges, otherCharges)
  const pending = calcDriverPending(
    driverFare,
    driverAdvancePaid,
    tollCharges,
    parkingCharges,
    otherCharges
  )
  const totalN = totalFare == null || totalFare === '' ? null : Number(totalFare)
  const hasTripTotal = totalN != null && Number.isFinite(totalN)
  const overTotal = isDriverFareOverTotal(driverFare, totalN)
  const fareN = Number(driverFare)
  const baseN = Number.isFinite(fareN) ? fareN : 0
  const driverTotal = Math.round((baseN + extras) * 100) / 100
  const showDriverTotal =
    extras > 0 || (driverFare !== '' && driverFare != null && Number.isFinite(fareN))

  return (
    <div className={`space-y-2.5 ${compact ? '' : ''}`}>
      {hasTripTotal ? (
        <div className="flex items-center justify-between gap-2 text-[12px] text-text-secondary">
          <span>Trip fare</span>
          <span className="font-medium tabular-nums text-text">{formatCurrency(totalN)}</span>
        </div>
      ) : null}

      {showDriverTotal ? (
        <div className="rounded-md border border-primary/25 bg-primary/5 px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">
              Driver fare
            </p>
            {extras > 0 ? (
              <p className="text-[11px] text-text-secondary tabular-nums mt-0.5">
                {formatCurrency(baseN)} + {formatCurrency(extras)} extras
              </p>
            ) : null}
          </div>
          <p className="text-[18px] font-semibold tabular-nums text-text shrink-0">
            {formatCurrency(driverTotal)}
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2">
        <MiniMoney
          label="Base"
          value={driverFare}
          disabled={fareLocked}
          onChange={(v) => onChange?.({ driverFare: v })}
        />
        <MiniMoney
          label="Advance"
          value={driverAdvancePaid}
          disabled={fareLocked}
          onChange={(v) => onChange?.({ driverAdvancePaid: v })}
        />
        <MiniMoney label="Pending" value={pending} readOnly disabled />
      </div>

      {showExtras ? (
        <div className="grid grid-cols-3 gap-2">
          <MiniMoney
            label="Toll"
            value={tollCharges}
            disabled={disabled}
            onChange={(v) => onChange?.({ tollCharges: v })}
          />
          <MiniMoney
            label="Parking"
            value={parkingCharges}
            disabled={disabled}
            onChange={(v) => onChange?.({ parkingCharges: v })}
          />
          <MiniMoney
            label="Other"
            value={otherCharges}
            disabled={disabled}
            onChange={(v) => onChange?.({ otherCharges: v })}
          />
        </div>
      ) : null}

      {overTotal ? (
        <p className="text-[12px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-md px-2.5 py-1.5">
          Base ({formatCurrency(Number(driverFare))}) is higher than trip fare (
          {formatCurrency(totalN)}). Margin goes{' '}
          <strong>−{formatCurrency(driverFareDeficit(driverFare, totalN))}</strong>.
        </p>
      ) : null}
    </div>
  )
}
