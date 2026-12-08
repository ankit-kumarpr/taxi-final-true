import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Plus, RefreshCw, Pencil, Trash2 } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormField from '../../components/ui/FormField'
import FilterDropdown from '../../components/ui/FilterDropdown'
import EmptyState from '../../components/ui/EmptyState'
import Modal from '../../components/ui/Modal'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  getDayBook,
  setDayBookOpening,
  createDayBookReceipt,
  createDayBookExpense,
  updateDayBookEntry,
  deleteDayBookEntry,
  syncDayBook,
  PAYMENT_METHOD_OPTIONS,
  EXPENSE_CATEGORY_OPTIONS,
  RECEIPT_CATEGORY_OPTIONS,
} from '../../api/accounts'
import { formatCurrency } from '../../utils/format'

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

function MethodCard({ row }) {
  return (
    <div className="card p-3">
      <p className="text-[11px] uppercase text-text-secondary mb-1">{row.method.replace(/_/g, ' ')}</p>
      <div className="grid grid-cols-2 gap-1 text-[12px]">
        <span className="text-text-secondary">Opening</span>
        <span className="text-right tabular-nums font-medium">{formatCurrency(row.opening)}</span>
        <span className="text-text-secondary">In</span>
        <span className="text-right tabular-nums text-emerald-700">{formatCurrency(row.in)}</span>
        <span className="text-text-secondary">Out</span>
        <span className="text-right tabular-nums text-rose-700">{formatCurrency(row.out)}</span>
        <span className="text-text-secondary font-medium">Closing</span>
        <span className="text-right tabular-nums font-semibold">{formatCurrency(row.closing)}</span>
      </div>
    </div>
  )
}

export default function DayBook() {
  const { can } = useAuth()
  const { addToast } = useToast()
  const canWrite = can('accounts.ledger') || can('accounts.payments')

  const [date, setDate] = useState(todayISO())
  const [method, setMethod] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncBusy, setSyncBusy] = useState(false)

  const [expenseOpen, setExpenseOpen] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [openingOpen, setOpeningOpen] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [busy, setBusy] = useState(false)

  const [expenseForm, setExpenseForm] = useState({
    amount: '',
    method: 'CASH',
    category: 'OTHER',
    partyName: '',
    description: '',
    transactionReference: '',
    date: todayISO(),
  })
  const [receiptForm, setReceiptForm] = useState({
    amount: '',
    method: 'CASH',
    category: 'DRIVER_DEPOSIT',
    partyType: 'DRIVER',
    partyName: '',
    description: '',
    transactionReference: '',
    date: todayISO(),
  })
  const [openingForm, setOpeningForm] = useState({
    method: 'CASH',
    amount: '',
    notes: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { date }
      if (method) params.method = method
      const json = await getDayBook(params)
      setData(json.data || null)
    } catch (err) {
      addToast(err.message || 'Failed to load day book', 'error')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [date, method, addToast])

  useEffect(() => {
    load()
  }, [load])

  const handleSync = async () => {
    setSyncBusy(true)
    try {
      const json = await syncDayBook()
      addToast(json.message || 'Synced', 'success')
      load()
    } catch (err) {
      addToast(err.message || 'Sync failed', 'error')
    } finally {
      setSyncBusy(false)
    }
  }

  const handleReceipt = async () => {
    const amount = Number(receiptForm.amount)
    if (!Number.isFinite(amount) || amount < 0.01) {
      addToast('Enter a valid amount', 'warning')
      return
    }
    if (!String(receiptForm.partyName || '').trim()) {
      addToast('Driver / party name required', 'warning')
      return
    }
    setBusy(true)
    try {
      await createDayBookReceipt({
        ...receiptForm,
        amount,
        date: receiptForm.date || date,
        partyName: receiptForm.partyName.trim(),
      })
      addToast('Receipt (IN) recorded', 'success')
      setReceiptOpen(false)
      setReceiptForm({
        amount: '',
        method: 'CASH',
        category: 'DRIVER_DEPOSIT',
        partyType: 'DRIVER',
        partyName: '',
        description: '',
        transactionReference: '',
        date,
      })
      load()
    } catch (err) {
      addToast(err.message || 'Failed to save receipt', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExpense = async () => {
    const amount = Number(expenseForm.amount)
    if (!Number.isFinite(amount) || amount < 0.01) {
      addToast('Enter a valid amount', 'warning')
      return
    }
    setBusy(true)
    try {
      await createDayBookExpense({
        ...expenseForm,
        amount,
        date: expenseForm.date || date,
      })
      addToast('Expense recorded', 'success')
      setExpenseOpen(false)
      setExpenseForm({
        amount: '',
        method: 'CASH',
        category: 'OTHER',
        partyName: '',
        description: '',
        transactionReference: '',
        date,
      })
      load()
    } catch (err) {
      addToast(err.message || 'Failed to save expense', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleOpening = async () => {
    const amount = Number(openingForm.amount)
    if (!Number.isFinite(amount) || amount < 0) {
      addToast('Enter opening amount (≥ 0)', 'warning')
      return
    }
    setBusy(true)
    try {
      await setDayBookOpening({
        date,
        method: openingForm.method,
        amount,
        notes: openingForm.notes,
      })
      addToast('Opening balance saved', 'success')
      setOpeningOpen(false)
      load()
    } catch (err) {
      addToast(err.message || 'Failed to set opening', 'error')
    } finally {
      setBusy(false)
    }
  }

  const openEdit = (e) => {
    setEditTarget(e)
    setEditForm({
      date: e.entryDate || date,
      amount: String(e.amount ?? ''),
      method: e.method || 'CASH',
      category: e.category || (e.direction === 'IN' ? 'DRIVER_DEPOSIT' : 'OTHER'),
      partyName: e.partyName || '',
      description: e.description || '',
      transactionReference: e.transactionReference || '',
    })
  }

  const handleEdit = async () => {
    if (!editTarget || !editForm) return
    const amount = Number(editForm.amount)
    if (!Number.isFinite(amount) || amount < 0.01) {
      addToast('Enter a valid amount', 'warning')
      return
    }
    if (editTarget.direction === 'IN' && !String(editForm.partyName || '').trim()) {
      addToast('Party name required', 'warning')
      return
    }
    setBusy(true)
    try {
      await updateDayBookEntry(editTarget.id, {
        ...editForm,
        amount,
        partyName: String(editForm.partyName || '').trim(),
      })
      addToast('Entry updated — totals synced', 'success')
      setEditTarget(null)
      setEditForm(null)
      load()
    } catch (err) {
      addToast(err.message || 'Update failed', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await deleteDayBookEntry(deleteTarget.id)
      addToast('Entry deleted — totals synced', 'success')
      setDeleteTarget(null)
      load()
    } catch (err) {
      addToast(err.message || 'Delete failed', 'error')
    } finally {
      setBusy(false)
    }
  }

  const summary = data?.summary
  const methodRows = data?.byMethod ? Object.values(data.byMethod) : []
  const entries = data?.entries || []

  return (
    <div>
      <PageHeader
        title="Day Book"
        subtitle="Company cash ledger — opening, receipts, expenses, closing by method."
        actions={
          <div className="flex gap-2 flex-wrap">
            <button type="button" className="btn btn-secondary" onClick={load} title="Refresh">
              <RefreshCw size={14} />
            </button>
            {canWrite ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={syncBusy}
                  onClick={handleSync}
                >
                  <BookOpen size={14} /> {syncBusy ? '…' : 'Sync payments'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setOpeningForm((f) => ({ ...f, method: method || 'CASH', amount: '' }))
                    setOpeningOpen(true)
                  }}
                >
                  Set opening
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setReceiptForm((f) => ({
                      ...f,
                      date,
                      method: method || 'CASH',
                      category: 'DRIVER_DEPOSIT',
                      partyType: 'DRIVER',
                    }))
                    setReceiptOpen(true)
                  }}
                >
                  <Plus size={14} /> Receipt (IN)
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setExpenseForm((f) => ({ ...f, date, method: method || 'CASH' }))
                    setExpenseOpen(true)
                  }}
                >
                  <Plus size={14} /> Expense
                </button>
              </>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap gap-3 mb-4 items-end">
        <FormField label="Date" className="!mb-0">
          <input
            type="date"
            className="form-input !py-1.5 text-[12px]"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </FormField>
        <FilterDropdown
          value={method || 'All'}
          onChange={(v) => setMethod(v === 'All' ? '' : v)}
          options={[{ value: 'All', label: 'All methods' }, ...PAYMENT_METHOD_OPTIONS]}
        />
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setDate(todayISO())}
        >
          Today
        </button>
      </div>

      {loading ? (
        <div className="card p-10 text-center text-[13px] text-text-secondary">Loading day book…</div>
      ) : !data ? (
        <EmptyState title="No day book" description="Could not load ledger for this date." />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary mb-1">Opening</p>
              <p className="text-[20px] font-bold">{formatCurrency(summary?.opening)}</p>
            </div>
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary mb-1">Received (IN)</p>
              <p className="text-[20px] font-bold text-emerald-700">{formatCurrency(summary?.in)}</p>
            </div>
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary mb-1">Spent (OUT)</p>
              <p className="text-[20px] font-bold text-rose-700">{formatCurrency(summary?.out)}</p>
            </div>
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary mb-1">Closing</p>
              <p className="text-[20px] font-bold">{formatCurrency(summary?.closing)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 mb-4">
            {methodRows.map((row) => (
              <MethodCard key={row.method} row={row} />
            ))}
          </div>

          {entries.length === 0 ? (
            <EmptyState
              title="No entries today"
              description="Company receipts and expenses for this date will appear here. Use Sync payments for older company collections."
            />
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full text-left min-w-[900px]">
                <thead>
                  <tr className="border-b border-border bg-[#FAFAFC] text-[11px] uppercase text-text-secondary">
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Method</th>
                    <th className="px-4 py-3 font-medium">Party / Where</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    <th className="px-4 py-3 font-medium">Ref</th>
                    <th className="px-4 py-3 font-medium">By</th>
                    <th className="px-4 py-3 font-medium w-12" />
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr
                      key={e.id}
                      className="border-b border-border last:border-0 hover:bg-[#FAFAFC]/50"
                    >
                      <td className="px-4 py-3 text-[12px]">
                        <span
                          className={
                            e.direction === 'IN'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-rose-700 font-semibold'
                          }
                        >
                          {e.direction}
                        </span>
                        <p className="text-[11px] text-text-secondary">{e.source}</p>
                      </td>
                      <td className="px-4 py-3 text-[13px] font-semibold tabular-nums">
                        {formatCurrency(e.amount)}
                      </td>
                      <td className="px-4 py-3 text-[12px]">{e.method}</td>
                      <td className="px-4 py-3 text-[12px]">
                        <p className="font-medium">{e.partyName || '—'}</p>
                        <p className="text-[11px] text-text-secondary">{e.description || ''}</p>
                        {e.lead?.code ? (
                          <Link
                            to={`/leads/${e.lead.code}?tab=booking`}
                            className="text-[11px] text-primary"
                          >
                            {e.lead.uniqueId || e.lead.code}
                          </Link>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-[12px]">{e.category || '—'}</td>
                      <td className="px-4 py-3 text-[11px] text-text-secondary max-w-[120px] truncate">
                        {e.transactionReference || '—'}
                      </td>
                      <td className="px-4 py-3 text-[12px]">{e.recordedBy?.name || '—'}</td>
                      <td className="px-4 py-3">
                        {canWrite && (e.source === 'EXPENSE' || e.source === 'ADJUSTMENT') ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className="text-primary hover:opacity-80"
                              title="Edit"
                              onClick={() => openEdit(e)}
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="text-rose-600 hover:text-rose-700"
                              title="Delete"
                              onClick={() => setDeleteTarget(e)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ) : e.source === 'PAYMENT' ? (
                          <span className="text-[10px] text-text-secondary" title="Edit via Payments void">
                            auto
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <Modal
        open={receiptOpen}
        onClose={() => !busy && setReceiptOpen(false)}
        title="Receipt (IN) — driver / cash in"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => setReceiptOpen(false)}
            >
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleReceipt}>
              {busy ? 'Saving…' : 'Save receipt'}
            </button>
          </div>
        }
      >
        <p className="text-[12px] text-text-secondary mb-3">
          Driver office me cash / UPI leke aaya — yahan IN entry. Lead pe pehle se COMPANY payment
          hai to woh auto IN ho chuka hoga; double mat dalna.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Date">
            <input
              type="date"
              className="form-input"
              value={receiptForm.date}
              onChange={(e) => setReceiptForm((f) => ({ ...f, date: e.target.value }))}
            />
          </FormField>
          <FormField label="Amount">
            <input
              type="number"
              min="0"
              step="0.01"
              className="form-input"
              value={receiptForm.amount}
              onChange={(e) => setReceiptForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </FormField>
          <FormField label="Method">
            <select
              className="form-input"
              value={receiptForm.method}
              onChange={(e) => setReceiptForm((f) => ({ ...f, method: e.target.value }))}
            >
              {PAYMENT_METHOD_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Type">
            <select
              className="form-input"
              value={receiptForm.category}
              onChange={(e) =>
                setReceiptForm((f) => ({
                  ...f,
                  category: e.target.value,
                  partyType: e.target.value === 'DRIVER_DEPOSIT' ? 'DRIVER' : f.partyType,
                }))
              }
            >
              {RECEIPT_CATEGORY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Driver / party name" className="sm:col-span-2">
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Ramesh"
              value={receiptForm.partyName}
              onChange={(e) => setReceiptForm((f) => ({ ...f, partyName: e.target.value }))}
            />
          </FormField>
          <FormField label="Note" className="sm:col-span-2">
            <input
              type="text"
              className="form-input"
              value={receiptForm.description}
              onChange={(e) => setReceiptForm((f) => ({ ...f, description: e.target.value }))}
            />
          </FormField>
          <FormField label="Reference" className="sm:col-span-2">
            <input
              type="text"
              className="form-input"
              value={receiptForm.transactionReference}
              onChange={(e) =>
                setReceiptForm((f) => ({ ...f, transactionReference: e.target.value }))
              }
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={expenseOpen}
        onClose={() => !busy && setExpenseOpen(false)}
        title="Record expense"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => setExpenseOpen(false)}
            >
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleExpense}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Date">
            <input
              type="date"
              className="form-input"
              value={expenseForm.date}
              onChange={(e) => setExpenseForm((f) => ({ ...f, date: e.target.value }))}
            />
          </FormField>
          <FormField label="Amount">
            <input
              type="number"
              min="0"
              step="0.01"
              className="form-input"
              value={expenseForm.amount}
              onChange={(e) => setExpenseForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </FormField>
          <FormField label="Method">
            <select
              className="form-input"
              value={expenseForm.method}
              onChange={(e) => setExpenseForm((f) => ({ ...f, method: e.target.value }))}
            >
              {PAYMENT_METHOD_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Category">
            <select
              className="form-input"
              value={expenseForm.category}
              onChange={(e) => setExpenseForm((f) => ({ ...f, category: e.target.value }))}
            >
              {EXPENSE_CATEGORY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Paid to / party" className="sm:col-span-2">
            <input
              type="text"
              className="form-input"
              placeholder="Vendor / staff / place"
              value={expenseForm.partyName}
              onChange={(e) => setExpenseForm((f) => ({ ...f, partyName: e.target.value }))}
            />
          </FormField>
          <FormField label="Description" className="sm:col-span-2">
            <input
              type="text"
              className="form-input"
              value={expenseForm.description}
              onChange={(e) => setExpenseForm((f) => ({ ...f, description: e.target.value }))}
            />
          </FormField>
          <FormField label="Reference" className="sm:col-span-2">
            <input
              type="text"
              className="form-input"
              value={expenseForm.transactionReference}
              onChange={(e) =>
                setExpenseForm((f) => ({ ...f, transactionReference: e.target.value }))
              }
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={openingOpen}
        onClose={() => !busy && setOpeningOpen(false)}
        title={`Set opening — ${date}`}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => setOpeningOpen(false)}
            >
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleOpening}>
              {busy ? 'Saving…' : 'Save opening'}
            </button>
          </div>
        }
      >
        <p className="text-[12px] text-text-secondary mb-3">
          Opening is the balance at the start of this day for one method (Cash, UPI, Razorpay…).
          Later days compute from this seed + transactions.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Method">
            <select
              className="form-input"
              value={openingForm.method}
              onChange={(e) => setOpeningForm((f) => ({ ...f, method: e.target.value }))}
            >
              {PAYMENT_METHOD_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Opening amount">
            <input
              type="number"
              min="0"
              step="0.01"
              className="form-input"
              value={openingForm.amount}
              onChange={(e) => setOpeningForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </FormField>
          <FormField label="Notes" className="sm:col-span-2">
            <input
              type="text"
              className="form-input"
              value={openingForm.notes}
              onChange={(e) => setOpeningForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={!!editTarget && !!editForm}
        onClose={() => {
          if (!busy) {
            setEditTarget(null)
            setEditForm(null)
          }
        }}
        title={`Edit ${editTarget?.direction === 'IN' ? 'receipt' : 'expense'}`}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => {
                setEditTarget(null)
                setEditForm(null)
              }}
            >
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleEdit}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        }
      >
        {editForm ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Date">
              <input
                type="date"
                className="form-input"
                value={editForm.date}
                onChange={(e) => setEditForm((f) => ({ ...f, date: e.target.value }))}
              />
            </FormField>
            <FormField label="Amount">
              <input
                type="number"
                min="0"
                step="0.01"
                className="form-input"
                value={editForm.amount}
                onChange={(e) => setEditForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </FormField>
            <FormField label="Method">
              <select
                className="form-input"
                value={editForm.method}
                onChange={(e) => setEditForm((f) => ({ ...f, method: e.target.value }))}
              >
                {PAYMENT_METHOD_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Category">
              <select
                className="form-input"
                value={editForm.category}
                onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
              >
                {(editTarget?.direction === 'IN'
                  ? RECEIPT_CATEGORY_OPTIONS
                  : EXPENSE_CATEGORY_OPTIONS
                ).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Party" className="sm:col-span-2">
              <input
                type="text"
                className="form-input"
                value={editForm.partyName}
                onChange={(e) => setEditForm((f) => ({ ...f, partyName: e.target.value }))}
              />
            </FormField>
            <FormField label="Description" className="sm:col-span-2">
              <input
                type="text"
                className="form-input"
                value={editForm.description}
                onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
              />
            </FormField>
            <FormField label="Reference" className="sm:col-span-2">
              <input
                type="text"
                className="form-input"
                value={editForm.transactionReference}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, transactionReference: e.target.value }))
                }
              />
            </FormField>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => !busy && setDeleteTarget(null)}
        title="Delete entry"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={handleDelete}>
              {busy ? '…' : 'Delete'}
            </button>
          </div>
        }
      >
        <p className="text-[13px]">
          Delete {deleteTarget?.direction} {formatCurrency(deleteTarget?.amount)} (
          {deleteTarget?.partyName || deleteTarget?.category})? Opening / closing will recalculate.
        </p>
      </Modal>
    </div>
  )
}
