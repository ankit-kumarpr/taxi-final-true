import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Lock, LockOpen, Pencil, RefreshCw, Save, Search, X } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormField from '../../components/ui/FormField'
import EmptyState from '../../components/ui/EmptyState'
import SearchInput from '../../components/ui/SearchInput'
import CustomerTypeBadge from '../../components/ui/CustomerTypeBadge'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  searchPayableTrips,
  buildDriverPayoutFormData,
  recordDriverPayout,
  updateDriverPayoutEntry,
  unlockDriverPayout,
} from '../../api/accounts'
import { PAYMENT_METHOD_OPTIONS } from '../../api/payments'
import { formatCurrency, formatTravelRange } from '../../utils/format'

const emptyForm = () => ({
  amount: '',
  method: 'UPI',
  reference: '',
  notes: '',
  paymentDate: new Date().toISOString().slice(0, 10),
  proofFile: null,
})

function payoutBadge(status) {
  const s = String(status || 'UNPAID').toUpperCase()
  if (s === 'PAID') return 'bg-emerald-100 text-emerald-800'
  if (s === 'PARTIAL') return 'bg-amber-100 text-amber-900'
  return 'bg-rose-100 text-rose-800'
}

export default function DriverPayout() {
  const { user } = useAuth()
  const isAdmin = Boolean(user?.isSuperAdmin)
  const { addToast } = useToast()
  const [searchParams] = useSearchParams()

  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState([])
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [editingEntryId, setEditingEntryId] = useState(null)
  const [existingProof, setExistingProof] = useState(null)
  const [saving, setSaving] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const proofInputRef = useRef(null)
  const autoSearched = useRef('')

  const clearProof = () => {
    setForm((f) => ({ ...f, proofFile: null }))
    if (proofInputRef.current) proofInputRef.current.value = ''
  }

  const resetForm = (overrides = {}) => {
    if (proofInputRef.current) proofInputRef.current.value = ''
    setEditingEntryId(null)
    setExistingProof(null)
    setForm({ ...emptyForm(), ...overrides })
  }

  const runSearch = async (e, overrideQuery) => {
    e?.preventDefault?.()
    const raw = String(overrideQuery ?? query).trim()
    if (!raw) {
      addToast('Enter name, phone, lead ID, or travel date', 'warning')
      return
    }
    setQuery(raw)
    setSearching(true)
    setSelected(null)
    resetForm()
    try {
      const dateMatch = raw.match(/^(\d{4}-\d{2}-\d{2})$/)
      const params = { limit: 30 }
      if (dateMatch) params.travelDate = dateMatch[1]
      else params.search = raw
      const json = await searchPayableTrips(params)
      const rows = Array.isArray(json.data) ? json.data : []
      setResults(rows)
      if (!rows.length) addToast('No trips found', 'warning')
      else if (rows.length === 1) pickTrip(rows[0])
    } catch (err) {
      addToast(err.message || 'Search failed', 'error')
      setResults([])
    } finally {
      setSearching(false)
    }
  }

  useEffect(() => {
    const q = (searchParams.get('q') || '').trim()
    if (!q || autoSearched.current === q) return
    autoSearched.current = q
    runSearch(null, q)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot from URL
  }, [searchParams])

  const pickTrip = (row) => {
    setSelected(row)
    const p = row.booking?.driverPayout
    const pending = p?.pending ?? 0
    resetForm({
      amount: pending > 0 ? String(pending) : String(p?.owed || ''),
    })
  }

  const refreshSelected = async () => {
    if (!selected?.leadUniqueId && !selected?.name) return
    try {
      const json = await searchPayableTrips({
        leadId: selected.leadUniqueId || undefined,
        search: selected.leadUniqueId ? undefined : selected.name,
        limit: 10,
      })
      const rows = Array.isArray(json.data) ? json.data : []
      const match =
        rows.find((r) => r.leadCode === selected.leadCode) || rows[0] || null
      if (match) {
        setSelected(match)
        setResults((prev) =>
          prev.map((r) => (r.leadCode === match.leadCode ? match : r))
        )
      }
    } catch {
      /* ignore */
    }
  }

  const startEdit = (entry) => {
    if (!entry?.id) return
    if (payout?.locked) {
      addToast('Unlock first to edit this entry', 'warning')
      return
    }
    if (proofInputRef.current) proofInputRef.current.value = ''
    setEditingEntryId(entry.id)
    setExistingProof(
      entry.proofUrl
        ? { url: entry.proofUrl, name: entry.proofName || 'Proof' }
        : null
    )
    setForm({
      amount: String(entry.amount ?? ''),
      method: entry.method || 'UPI',
      reference: entry.reference || '',
      notes: entry.notes || '',
      paymentDate: entry.paymentDate || new Date().toISOString().slice(0, 10),
      proofFile: null,
    })
  }

  const cancelEdit = () => {
    const pending = payout?.pending ?? 0
    resetForm({
      amount: pending > 0 ? String(pending) : String(payout?.owed || ''),
    })
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!selected?.leadCode || !selected?.booking?.id) {
      addToast('Select a trip first', 'warning')
      return
    }
    const payoutSnap = selected.booking.driverPayout
    if (payoutSnap?.locked) {
      addToast('Payout is locked — ask an admin to unlock', 'error')
      return
    }

    const amount = Number(form.amount)
    if (!(amount > 0)) {
      addToast('Valid amount required', 'warning')
      return
    }

    const isEdit = Boolean(editingEntryId)
    if (!isEdit) {
      if (
        payoutSnap?.status === 'PAID' ||
        (payoutSnap?.owed > 0 && payoutSnap?.pending <= 0)
      ) {
        addToast('Driver amount is already fully paid — edit an existing entry instead', 'error')
        return
      }
    }

    setSaving(true)
    try {
      const payload = buildDriverPayoutFormData({
        leadCode: selected.leadCode,
        amount,
        method: form.method,
        reference: form.reference,
        notes: form.notes,
        paymentDate: form.paymentDate,
        proofFile: form.proofFile || undefined,
      })

      const json = isEdit
        ? await updateDriverPayoutEntry(selected.booking.id, editingEntryId, payload)
        : await recordDriverPayout(payload)

      addToast(
        json.message || (isEdit ? 'Entry updated & locked' : 'Payout saved & locked'),
        'success'
      )
      resetForm()
      await refreshSelected()
    } catch (err) {
      addToast(err.message || 'Save failed', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleUnlock = async () => {
    if (!isAdmin) {
      addToast('Only admin can unlock', 'error')
      return
    }
    if (!selected?.booking?.id) return
    setUnlocking(true)
    try {
      await unlockDriverPayout(selected.booking.id)
      addToast('Unlocked — pick an entry below to edit', 'success')
      await refreshSelected()
    } catch (err) {
      addToast(err.message || 'Unlock failed', 'error')
    } finally {
      setUnlocking(false)
    }
  }

  const payout = selected?.booking?.driverPayout
  const history = Array.isArray(payout?.history) ? [...payout.history].reverse() : []
  const isFullyPaid =
    payout?.status === 'PAID' || (payout?.owed > 0 && payout?.pending <= 0)
  const canAddNew = Boolean(selected?.booking) && !payout?.locked && !isFullyPaid && !editingEntryId
  const canEditForm = Boolean(selected?.booking) && !payout?.locked && Boolean(editingEntryId)
  const showForm = canAddNew || canEditForm

  return (
    <div>
      <PageHeader
        title="Driver payout"
        subtitle="Company → Driver: amount owed, paid, and pending. History is a separate list — admin unlocks, then edit that entry."
        actions={
          <div className="flex gap-2 flex-wrap">
            <Link to="/accounts/driver-payments" className="btn btn-secondary">
              Driver payments list
            </Link>
            <Link to="/accounts/add-payment" className="btn btn-primary">
              + Add payment
            </Link>
            <Link to="/accounts/payment-details" className="btn btn-secondary">
              Payment details
            </Link>
          </div>
        }
      />

      <form onSubmit={runSearch} className="card p-4 mb-4">
        <p className="text-[13px] font-medium mb-2">Search trip</p>
        <div className="flex flex-col sm:flex-row gap-3">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Name, phone, lead ID, or YYYY-MM-DD…"
            className="flex-1 min-w-0"
          />
          <div className="flex gap-2 shrink-0">
            <button type="submit" className="btn btn-primary" disabled={searching}>
              <Search size={14} /> {searching ? '…' : 'Search'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setQuery('')
                setResults([])
                setSelected(null)
                resetForm()
              }}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
      </form>

      {results.length ? (
        <div className="card overflow-hidden mb-4">
          <div className="px-4 py-2.5 border-b border-border text-[13px] font-medium bg-surface-muted">
            Select trip ({results.length})
          </div>
          <div className="overflow-x-auto overflow-y-auto max-h-[280px]">
            <table className="w-full text-left min-w-[800px]">
              <thead className="sticky top-0 z-[1] bg-surface-muted">
                <tr className="border-b border-border text-[11px] uppercase text-text-secondary">
                  <th className="px-3 py-2 font-medium">Lead</th>
                  <th className="px-3 py-2 font-medium">Customer</th>
                  <th className="px-3 py-2 font-medium">Travel</th>
                  <th className="px-3 py-2 font-medium">Driver</th>
                  <th className="px-3 py-2 font-medium">Payout</th>
                  <th className="px-3 py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {results.map((r) => {
                  const p = r.booking?.driverPayout
                  const active = selected?.leadCode === r.leadCode
                  return (
                    <tr
                      key={r.leadCode}
                      className={`border-b border-border last:border-0 ${
                        active ? 'bg-primary/5' : 'hover:bg-surface-muted'
                      }`}
                    >
                      <td className="px-3 py-2 text-[12px]">
                        <p className="font-medium text-primary">{r.leadUniqueId}</p>
                        <CustomerTypeBadge type={r.customerType} size="sm" />
                      </td>
                      <td className="px-3 py-2 text-[12px]">
                        <p>{r.name}</p>
                        <p className="text-[10px] text-text-secondary">{r.phone}</p>
                      </td>
                      <td className="px-3 py-2 text-[12px] whitespace-nowrap">
                        {formatTravelRange(r.travelDate, r.travelEndDate)}
                      </td>
                      <td className="px-3 py-2 text-[12px]">{r.booking?.driver?.name || '—'}</td>
                      <td className="px-3 py-2 text-[12px]">
                        <span
                          className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold ${payoutBadge(
                            p?.status
                          )}`}
                        >
                          {p?.status || 'UNPAID'}
                          {p?.locked ? ' · LOCK' : ''}
                        </span>
                        <p className="text-[10px] text-text-secondary mt-0.5">
                          Paid {formatCurrency(p?.paid)} / {formatCurrency(p?.owed)}
                        </p>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => pickTrip(r)}
                        >
                          {active ? 'Selected' : 'Select'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {selected?.booking ? (
        <>
          <div className="card p-4 mb-4">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
              <div>
                <p className="text-[13px] font-semibold">Trip payout summary</p>
                <p className="text-[12px] text-text-secondary">
                  {selected.leadUniqueId} · {selected.name} ·{' '}
                  {selected.booking.driver?.name || 'No driver'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold ${payoutBadge(
                    payout?.status
                  )}`}
                >
                  {payout?.locked ? <Lock size={12} /> : null}
                  {payout?.status || 'UNPAID'}
                  {payout?.locked ? ' · Locked' : ''}
                </span>
                {payout?.locked && isAdmin && history.length ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={unlocking}
                    onClick={handleUnlock}
                  >
                    <LockOpen size={13} /> {unlocking ? '…' : 'Unlock'}
                  </button>
                ) : null}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
              <div>
                <p className="text-[10px] uppercase text-text-secondary">Company owed</p>
                <p className="font-semibold tabular-nums">{formatCurrency(payout?.owed)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-text-secondary">Paid by company</p>
                <p className="font-semibold text-emerald-700 tabular-nums">
                  {formatCurrency(payout?.paid)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-text-secondary">Pending</p>
                <p className="font-semibold text-danger tabular-nums">
                  {formatCurrency(payout?.pending)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-text-secondary">Last payout</p>
                <p className="font-medium">
                  {payout?.lastAt
                    ? new Date(payout.lastAt).toLocaleDateString('en-IN')
                    : '—'}
                </p>
                <p className="text-[10px] text-text-secondary">{payout?.lastMethod || ''}</p>
              </div>
            </div>
          </div>

          <div className="card overflow-hidden mb-4">
            <div className="px-4 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-surface-muted">
              <p className="text-[13px] font-semibold">Driver payment history</p>
              <p className="text-[11px] text-text-secondary">
                {history.length
                  ? `${history.length} entr${history.length === 1 ? 'y' : 'ies'}`
                  : 'No payouts yet'}
                {payout?.locked
                  ? ' · Locked'
                  : history.length
                    ? ' · Unlocked — edit an entry'
                    : ''}
              </p>
            </div>
            {history.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[720px]">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase text-text-secondary">
                      <th className="px-3 py-2 font-medium">Amount</th>
                      <th className="px-3 py-2 font-medium">Mode</th>
                      <th className="px-3 py-2 font-medium">Date</th>
                      <th className="px-3 py-2 font-medium">Reference</th>
                      <th className="px-3 py-2 font-medium">Notes</th>
                      <th className="px-3 py-2 font-medium">Proof</th>
                      <th className="px-3 py-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => {
                      const active = editingEntryId === h.id
                      return (
                        <tr
                          key={h.id || `${h.createdAt}-${h.amount}`}
                          className={`border-b border-border last:border-0 text-[12px] ${
                            active ? 'bg-primary/5' : ''
                          }`}
                        >
                          <td className="px-3 py-2 font-medium tabular-nums">
                            {formatCurrency(h.amount)}
                          </td>
                          <td className="px-3 py-2">{h.method || '—'}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{h.paymentDate || '—'}</td>
                          <td className="px-3 py-2">{h.reference || '—'}</td>
                          <td className="px-3 py-2 max-w-[180px] truncate" title={h.notes || ''}>
                            {h.notes || '—'}
                          </td>
                          <td className="px-3 py-2">
                            {h.proofUrl ? (
                              <a
                                href={h.proofUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-primary hover:underline"
                              >
                                View
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {!payout?.locked ? (
                              <button
                                type="button"
                                className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => (active ? cancelEdit() : startEdit(h))}
                              >
                                <Pencil size={13} /> {active ? 'Editing' : 'Edit'}
                              </button>
                            ) : isAdmin ? (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={unlocking}
                                onClick={handleUnlock}
                                title="Unlock to edit"
                              >
                                <LockOpen size={13} /> Unlock
                              </button>
                            ) : (
                              <span className="text-[11px] text-text-secondary inline-flex items-center gap-1">
                                <Lock size={12} /> Locked
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-4 py-6 text-[13px] text-text-secondary">
                No company → driver payouts recorded for this trip yet.
              </div>
            )}
          </div>

          {showForm ? (
            <form onSubmit={handleSave} className="card overflow-hidden mb-4">
              <div
                className={`px-4 py-2.5 text-white text-[13px] font-semibold flex flex-wrap items-center justify-between gap-2 ${
                  editingEntryId ? 'bg-amber-700' : 'bg-emerald-700'
                }`}
              >
                <span>
                  {editingEntryId
                    ? 'Edit payout entry'
                    : 'Record Company → Driver payout'}
                </span>
                {editingEntryId ? (
                  <button
                    type="button"
                    className="btn btn-sm bg-white/15 text-white border-white/20 hover:bg-white/25"
                    onClick={cancelEdit}
                  >
                    Cancel edit
                  </button>
                ) : null}
              </div>
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <FormField label="Amount paid to driver (₹)" required>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    className="form-input"
                    value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    required
                  />
                </FormField>
                <FormField label="Mode">
                  <select
                    className="form-input"
                    value={form.method}
                    onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
                  >
                    {PAYMENT_METHOD_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Date">
                  <input
                    type="date"
                    className="form-input"
                    value={form.paymentDate}
                    onChange={(e) => setForm((f) => ({ ...f, paymentDate: e.target.value }))}
                  />
                </FormField>
                <FormField label="Reference">
                  <input
                    className="form-input"
                    value={form.reference}
                    onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))}
                    placeholder="UTR / txn"
                  />
                </FormField>
                <FormField label="Notes" className="sm:col-span-2">
                  <input
                    className="form-input"
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="Optional"
                  />
                </FormField>
                <FormField label="Payment proof" className="sm:col-span-2 lg:col-span-3">
                  <div className="flex gap-2 items-center">
                    <input
                      ref={proofInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      className="form-input flex-1 min-w-0"
                      onChange={(e) =>
                        setForm((f) => ({ ...f, proofFile: e.target.files?.[0] || null }))
                      }
                    />
                    {form.proofFile ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm shrink-0"
                        onClick={clearProof}
                        title="Remove file"
                      >
                        <X size={14} /> Remove
                      </button>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-text-secondary mt-1">
                    Optional — image or PDF
                    {form.proofFile ? (
                      <span className="ml-1 truncate" title={form.proofFile.name}>
                        · {form.proofFile.name}
                      </span>
                    ) : existingProof?.url && editingEntryId ? (
                      <span className="ml-1">
                        · Current:{' '}
                        <a
                          href={existingProof.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline"
                        >
                          {existingProof.name}
                        </a>
                      </span>
                    ) : null}
                  </p>
                </FormField>
              </div>
              <div className="px-4 pb-4 flex justify-end">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <Save size={14} />{' '}
                  {saving
                    ? 'Saving…'
                    : editingEntryId
                      ? 'Update & lock'
                      : 'Save & lock'}
                </button>
              </div>
            </form>
          ) : payout?.locked ? (
            <div className="card p-4 mb-4 text-[13px] text-text-secondary flex items-start gap-2">
              <Lock size={16} className="mt-0.5 shrink-0 text-amber-700" />
              <div>
                <p className="font-medium text-text">Payout locked</p>
                <p>
                  Use the history list above. Admin can unlock, then edit that entry.
                  {!isAdmin ? ' Unlock is admin only.' : ''}
                </p>
              </div>
            </div>
          ) : isFullyPaid && !editingEntryId ? (
            <div className="card p-4 mb-4 text-[13px] text-text-secondary flex items-start gap-2">
              <Lock size={16} className="mt-0.5 shrink-0 text-emerald-700" />
              <div>
                <p className="font-medium text-text">Driver amount fully paid</p>
                <p>
                  No new payout entry. To correct a payment, unlock (admin) and edit it in
                  history.
                </p>
              </div>
            </div>
          ) : null}
        </>
      ) : !results.length && !searching ? (
        <EmptyState
          title="Select a trip"
          description="Search and pick a trip to manage driver owed / paid / pending."
        />
      ) : null}
    </div>
  )
}
