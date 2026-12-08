import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormField from '../../components/ui/FormField'
import { useToast } from '../../context/ToastContext'
import { getAccountsDashboard } from '../../api/accounts'
import { formatCurrency } from '../../utils/format'

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

function Stat({ label, value, hint, to }) {
  const inner = (
    <div className="card p-4 h-full hover:shadow-sm transition-shadow">
      <p className="text-[12px] text-text-secondary mb-1">{label}</p>
      <p className="text-[20px] font-bold text-text">{value}</p>
      {hint ? <p className="text-[11px] text-text-secondary mt-1">{hint}</p> : null}
    </div>
  )
  return to ? <Link to={to}>{inner}</Link> : inner
}

export default function AccountsDashboard() {
  const { addToast } = useToast()
  const [dateFrom, setDateFrom] = useState(todayISO())
  const [dateTo, setDateTo] = useState(todayISO())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const json = await getAccountsDashboard({ dateFrom, dateTo })
      setData(json.data || null)
    } catch (err) {
      addToast(err.message || 'Failed to load accounts dashboard', 'error')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo, addToast])

  useEffect(() => {
    load()
  }, [load])

  const c = data?.collected
  const o = data?.outstanding
  const ps = data?.bookingPaymentStatus
  const inv = data?.invoiceStatus

  return (
    <div>
      <PageHeader
        title="Accounts"
        subtitle="Money desk — collections, pending dues, company vs driver, invoices."
        actions={
          <button type="button" className="btn btn-secondary" onClick={load}>
            <RefreshCw size={14} />
          </button>
        }
      />

      <div className="flex flex-wrap gap-3 mb-4 items-end">
        <FormField label="From" className="!mb-0">
          <input
            type="date"
            className="form-input !py-1.5 text-[12px]"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </FormField>
        <FormField label="To" className="!mb-0">
          <input
            type="date"
            className="form-input !py-1.5 text-[12px]"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </FormField>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            const t = todayISO()
            setDateFrom(t)
            setDateTo(t)
          }}
        >
          Today
        </button>
      </div>

      {loading ? (
        <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
      ) : !data ? (
        <div className="card p-10 text-center text-[13px] text-text-secondary">No data</div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <Stat
              label="Collected (period)"
              value={formatCurrency(c?.total)}
              hint={`${c?.paymentCount || 0} payments`}
              to="/payments"
            />
            <Stat
              label="Company collected"
              value={formatCurrency(c?.company)}
              hint="Day book"
              to="/accounts/day-book"
            />
            <Stat
              label="Driver collected"
              value={formatCurrency(c?.driver)}
              to="/accounts/split"
            />
            <Stat
              label="Outstanding"
              value={formatCurrency(o?.pendingAmount)}
              hint={`${o?.count || 0} bookings`}
              to="/accounts/outstanding"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-4">
            <div className="card p-4">
              <h3 className="text-[14px] font-semibold mb-3">Pending split</h3>
              <div className="space-y-2 text-[13px]">
                <div className="flex justify-between">
                  <span className="text-text-secondary">Company pending</span>
                  <span className="font-semibold">{formatCurrency(o?.companyPending)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Driver pending</span>
                  <span className="font-semibold">{formatCurrency(o?.driverPending)}</span>
                </div>
              </div>
            </div>

            <div className="card p-4">
              <h3 className="text-[14px] font-semibold mb-3">Booking payment status</h3>
              <div className="space-y-2 text-[13px]">
                <div className="flex justify-between">
                  <span className="text-text-secondary">Unpaid</span>
                  <span className="font-semibold">{ps?.UNPAID ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Partial</span>
                  <span className="font-semibold">{ps?.PARTIALLY_PAID ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Paid</span>
                  <span className="font-semibold">{ps?.PAID ?? 0}</span>
                </div>
              </div>
            </div>

            <div className="card p-4">
              <h3 className="text-[14px] font-semibold mb-3">Invoices</h3>
              <div className="space-y-2 text-[13px]">
                <div className="flex justify-between">
                  <span className="text-text-secondary">Draft</span>
                  <span className="font-semibold">{inv?.DRAFT ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Finalized</span>
                  <span className="font-semibold">{inv?.FINALIZED ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <Link to="/invoices" className="text-primary">
                    Sent
                  </Link>
                  <span className="font-semibold">{inv?.SENT ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Void</span>
                  <span className="font-semibold">{inv?.VOID ?? 0}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14px] font-semibold">Collection by method</h3>
              <Link to="/reports" className="text-[12px] text-primary">
                Full reports →
              </Link>
            </div>
            {(data.byMethod || []).length === 0 ? (
              <p className="text-[12px] text-text-secondary">No collections in this range.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase text-text-secondary">
                      <th className="py-2 pr-4">Method</th>
                      <th className="py-2 pr-4">Count</th>
                      <th className="py-2">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byMethod.map((m) => (
                      <tr key={m.method} className="border-b border-border last:border-0">
                        <td className="py-2 pr-4 text-[13px] font-medium">{m.method}</td>
                        <td className="py-2 pr-4 text-[12px]">{m.count}</td>
                        <td className="py-2 text-[13px] font-semibold">
                          {formatCurrency(m.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            <Link to="/accounts/outstanding" className="btn btn-secondary btn-sm">
              Outstanding list
            </Link>
            <Link to="/accounts/split" className="btn btn-secondary btn-sm">
              Company / Driver split
            </Link>
            <Link to="/payments" className="btn btn-secondary btn-sm">
              All payments
            </Link>
            <Link to="/invoices" className="btn btn-secondary btn-sm">
              Invoices
            </Link>
          </div>
        </>
      )}
    </div>
  )
}
