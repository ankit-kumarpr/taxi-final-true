import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Modal from './Modal'
import StatusBadge from './StatusBadge'
import CustomerTypeBadge, { customerTypeLabel } from './CustomerTypeBadge'
import { getPaymentSummary } from '../../api/leads'
import { formatCurrency, formatDate, formatTravelRange } from '../../utils/format'

function DetailItem({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
        {label}
      </p>
      <div className="mt-0.5 text-[12px] font-medium text-text break-words">{children}</div>
    </div>
  )
}

/**
 * Compact read-only details for Assigned / Unassigned list rows.
 * Loads customer payment summary (paid / pending / modes) when opened.
 */
export default function BookingRowDetailsModal({
  open,
  row,
  onClose,
  onAssign,
  canAssign = false,
}) {
  const [paySummary, setPaySummary] = useState(null)
  const [payLoading, setPayLoading] = useState(false)

  useEffect(() => {
    if (!open || !row?.code) {
      setPaySummary(null)
      return
    }
    let cancelled = false
    setPayLoading(true)
    getPaymentSummary(row.code)
      .then((json) => {
        if (!cancelled) setPaySummary(json.data || null)
      })
      .catch(() => {
        if (!cancelled) setPaySummary(null)
      })
      .finally(() => {
        if (!cancelled) setPayLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, row?.code])

  if (!row) return null

  const becameCustomer = Boolean(row.convertedCustomer?.code || row.becameCustomer)
  const customerTypeValue = String(row.convertedCustomer?.customerType || '').toUpperCase()
  const typeLabel = customerTypeValue
    ? customerTypeLabel(customerTypeValue)
    : 'Normal'
  const booking = row.booking || {}
  const totalFare =
    paySummary?.totalAmount ?? booking.totalAmount ?? row.quotationAmount
  const paid =
    paySummary?.totalReceived != null
      ? Number(paySummary.totalReceived)
      : Number(booking.totalReceived) || 0
  const pending =
    paySummary?.totalPending != null
      ? Number(paySummary.totalPending)
      : Math.max(0, (Number(totalFare) || 0) - paid)
  const paymentStatus =
    paySummary?.paymentStatus || row.paymentStatus || booking.paymentStatus || null
  const paymentMode =
    paySummary?.paymentMode || row.paymentMode || booking.paymentMode || null
  const records = Array.isArray(paySummary?.records) ? paySummary.records : []

  const showAssign =
    canAssign &&
    typeof onAssign === 'function' &&
    ['UNASSIGNED', 'ASSIGNED', 'TRIP_STARTED'].includes(row.status)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={row.uniqueId || row.name || 'Booking details'}
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          {showAssign ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose()
                onAssign(row)
              }}
            >
              {row.status === 'UNASSIGNED' ? 'Assign fleet' : 'Change fleet'}
            </button>
          ) : null}
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={row.status} />
          {paymentStatus ? <StatusBadge status={paymentStatus} /> : null}
          {booking.uniqueId ? (
            <span className="text-[11px] text-text-secondary">{booking.uniqueId}</span>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-md border border-border bg-surface-muted px-3 py-2.5">
          <DetailItem label="Customer">
            <span className="block truncate" title={row.name}>
              {row.name || '—'}
            </span>
            <span className="block text-[11px] font-normal text-text-secondary">
              {row.phone || '—'}
              {row.email ? ` · ${row.email}` : ''}
            </span>
          </DetailItem>
          <DetailItem label="Type">
            <CustomerTypeBadge
              type={customerTypeValue || 'UNVERIFIED'}
              label={typeLabel}
              size="xs"
              to={
                becameCustomer && row.convertedCustomer?.code
                  ? `/customers/${row.convertedCustomer.code}`
                  : undefined
              }
            />
          </DetailItem>
          <DetailItem label="Travel">
            {formatTravelRange(row.travelDate, row.travelEndDate)}
            {row.travelTime ? (
              <span className="block text-[11px] font-normal text-text-secondary">
                {row.travelTime}
              </span>
            ) : null}
          </DetailItem>
          <DetailItem label="Total fare">
            {totalFare != null ? formatCurrency(totalFare) : '—'}
          </DetailItem>
          <DetailItem label="Pickup">{row.pickupLocation || '—'}</DetailItem>
          <DetailItem label="Drop">{row.dropLocation || '—'}</DetailItem>
        </div>

        <div className="rounded-md border border-border px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary mb-2">
            Customer payment
          </p>
          {payLoading ? (
            <p className="text-[12px] text-text-secondary">Loading payments…</p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <DetailItem label="Total">
                  {totalFare != null ? formatCurrency(totalFare) : '—'}
                </DetailItem>
                <DetailItem label="Paid">{formatCurrency(paid)}</DetailItem>
                <DetailItem label="Pending">{formatCurrency(pending)}</DetailItem>
                <DetailItem label="Mode">{paymentMode || '—'}</DetailItem>
              </div>
              {records.length > 0 ? (
                <ul className="mt-2 space-y-1 border-t border-border pt-2">
                  {records.map((p, idx) => (
                    <li
                      key={p.id || p._id || idx}
                      className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"
                    >
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(p.amount)}
                      </span>
                      <span className="text-text-secondary">
                        {p.paymentMethod || '—'}
                        {p.paidTo ? ` · ${p.paidTo}` : ''}
                      </span>
                      {p.paymentDate || p.createdAt ? (
                        <span className="text-text-secondary">
                          · {formatDate(p.paymentDate || p.createdAt)}
                        </span>
                      ) : null}
                      {p.transactionReference ? (
                        <span
                          className="text-text-secondary break-all"
                          title={p.transactionReference}
                        >
                          · Txn ID: {p.transactionReference}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[11px] text-text-secondary">
                  {paid > 0
                    ? 'No payment line items listed.'
                    : 'No customer payment recorded yet.'}
                </p>
              )}
            </>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-2.5 rounded-md border border-border px-3 py-2.5">
          <DetailItem label="Vendor">
            {booking.vendor?.name ||
              (booking.assignmentStatus === 'ASSIGNED' || booking.driver ? 'Other' : '—')}
          </DetailItem>
          <DetailItem label="Driver">
            {booking.driver?.name || '—'}
            {booking.driver?.phone ? (
              <span className="block text-[11px] font-normal text-text-secondary">
                {booking.driver.phone}
              </span>
            ) : null}
          </DetailItem>
          <DetailItem label="Vehicle">{booking.vehicle?.vehicleNumber || '—'}</DetailItem>
        </div>

        <div className="rounded-md border border-dashed border-border px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary mb-2">
            Driver settlement (optional)
          </p>
          <div className="grid grid-cols-3 gap-2">
            <DetailItem label="Driver fare">
              {booking.driverFare != null ? formatCurrency(booking.driverFare) : '—'}
            </DetailItem>
            <DetailItem label="Advanced">
              {booking.driverAdvancePaid != null
                ? formatCurrency(booking.driverAdvancePaid)
                : '—'}
            </DetailItem>
            <DetailItem label="Pending">
              {booking.driverPending != null ? formatCurrency(booking.driverPending) : '—'}
            </DetailItem>
          </div>
          <p className="mt-2 text-[11px] text-text-secondary">
            Edit these in Assign / Change fleet.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-[12px]">
          <Link to={`/leads/${row.code}?tab=booking`} className="text-primary hover:underline">
            Open booking
          </Link>
          <span className="text-border">·</span>
          <Link to={`/leads/${row.code}`} className="text-primary hover:underline">
            View lead
          </Link>
        </div>
      </div>
    </Modal>
  )
}
