import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormField from '../../components/ui/FormField'
import { useToast } from '../../context/ToastContext'
import { getAccountsReports, getAccountsDashboard } from '../../api/accounts'
import { formatCurrency } from '../../utils/format'

function monthStartISO() {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10)
}

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export default function PerformanceReport() {
  const { addToast } = useToast()
  const [dateFrom, setDateFrom] = useState(monthStartISO())
  const [dateTo, setDateTo] = useState(todayISO())
  const [reports, setReports] = useState(null)
  const [dash, setDash] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [r, d] = await Promise.all([
        getAccountsReports({ dateFrom, dateTo }),
        getAccountsDashboard({ dateFrom, dateTo }),
      ])
      setReports(r.data || null)
      setDash(d.data || null)
    } catch (err) {
      addToast(err.message || 'Failed to load performance', 'error')
      setReports(null)
      setDash(null)
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo, addToast])

  useEffect(() => {
    load()
  }, [load])

  const aging = reports?.aging || {}
  const ps = dash?.bookingPaymentStatus || {}

  return (
    <div>
      <PageHeader
        title="Performance"
        subtitle="Collection health — status mix and pending aging."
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
        <Link to="/accounts/outstanding" className="text-[12px] text-primary">
          Outstanding list →
        </Link>
      </div>

      {loading ? (
        <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary">Collected</p>
              <p className="text-[20px] font-bold">
                {formatCurrency(dash?.collected?.total || reports?.totalCollected)}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary">Outstanding amount</p>
              <p className="text-[20px] font-bold">
                {formatCurrency(dash?.outstanding?.pendingAmount)}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary">Unpaid bookings</p>
              <p className="text-[20px] font-bold">{ps.UNPAID ?? 0}</p>
            </div>
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary">Partial bookings</p>
              <p className="text-[20px] font-bold">{ps.PARTIALLY_PAID ?? 0}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="card p-4">
              <h3 className="text-[14px] font-semibold mb-3">Pending aging</h3>
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[11px] uppercase text-text-secondary border-b border-border">
                    <th className="py-2">Bucket</th>
                    <th className="py-2">Bookings</th>
                    <th className="py-2">Pending</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['0–7 days', aging['0-7']],
                    ['8–15 days', aging['8-15']],
                    ['16+ days', aging['16+']],
                  ].map(([label, row]) => (
                    <tr key={label} className="border-b border-border last:border-0">
                      <td className="py-2 text-[13px]">{label}</td>
                      <td className="py-2 text-[12px]">{row?.count || 0}</td>
                      <td className="py-2 text-[13px] font-semibold">
                        {formatCurrency(row?.pendingAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card p-4">
              <h3 className="text-[14px] font-semibold mb-3">Method mix (period)</h3>
              {(reports?.byMethod || []).length === 0 ? (
                <p className="text-[12px] text-text-secondary">No payments.</p>
              ) : (
                <ul className="space-y-2">
                  {reports.byMethod.map((m) => (
                    <li key={m.method} className="flex justify-between text-[13px]">
                      <span>
                        {m.method}{' '}
                        <span className="text-text-secondary text-[11px]">×{m.count}</span>
                      </span>
                      <span className="font-semibold">{formatCurrency(m.total)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
