import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Download, RefreshCw } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormField from '../../components/ui/FormField'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import { getAccountsReports, exportPaymentsCsv } from '../../api/accounts'
import { formatCurrency } from '../../utils/format'

function monthStartISO() {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10)
}

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export default function Reports() {
  const { addToast } = useToast()
  const { can } = useAuth()
  const [dateFrom, setDateFrom] = useState(monthStartISO())
  const [dateTo, setDateTo] = useState(todayISO())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [exportBusy, setExportBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const json = await getAccountsReports({ dateFrom, dateTo })
      setData(json.data || null)
    } catch (err) {
      addToast(err.message || 'Failed to load reports', 'error')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo, addToast])

  useEffect(() => {
    load()
  }, [load])

  const aging = data?.aging || {}
  const chartData = (data?.daily || []).map((d) => ({
    day: d.date.slice(5),
    revenue: d.total,
    company: d.company,
    driver: d.driver,
  }))

  return (
    <div>
      <PageHeader
        title="Reports"
        subtitle="Live collection, method breakup, and pending aging from payments."
        actions={
          <div className="flex gap-2">
            <button type="button" className="btn btn-secondary" onClick={load}>
              <RefreshCw size={14} />
            </button>
            {can('accounts.export') || can('accounts.view') ? (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={exportBusy}
                onClick={async () => {
                  setExportBusy(true)
                  try {
                    await exportPaymentsCsv({ dateFrom, dateTo, voided: 'false' })
                    addToast('CSV downloaded', 'success')
                  } catch (err) {
                    addToast(err.message || 'Export failed', 'error')
                  } finally {
                    setExportBusy(false)
                  }
                }}
              >
                <Download size={14} /> Export
              </button>
            ) : null}
          </div>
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
        <Link to="/accounts" className="text-[12px] text-primary">
          Accounts dashboard →
        </Link>
      </div>

      {loading ? (
        <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
      ) : !data ? (
        <div className="card p-10 text-center text-[13px] text-text-secondary">No data</div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary mb-1">Total collected</p>
              <p className="text-[22px] font-bold">{formatCurrency(data.totalCollected)}</p>
            </div>
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary mb-1">Aging 0–7 days</p>
              <p className="text-[22px] font-bold">
                {formatCurrency(aging['0-7']?.pendingAmount)}
              </p>
              <p className="text-[11px] text-text-secondary">{aging['0-7']?.count || 0} bookings</p>
            </div>
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary mb-1">Aging 8–15 days</p>
              <p className="text-[22px] font-bold">
                {formatCurrency(aging['8-15']?.pendingAmount)}
              </p>
              <p className="text-[11px] text-text-secondary">{aging['8-15']?.count || 0} bookings</p>
            </div>
            <div className="card p-4">
              <p className="text-[12px] text-text-secondary mb-1">Aging 16+ days</p>
              <p className="text-[22px] font-bold">
                {formatCurrency(aging['16+']?.pendingAmount)}
              </p>
              <p className="text-[11px] text-text-secondary">{aging['16+']?.count || 0} bookings</p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
            <div className="card p-4">
              <h2 className="text-[15px] font-semibold mb-4">Daily collection</h2>
              {chartData.length === 0 ? (
                <p className="text-[12px] text-text-secondary">No payments in range.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E9E9F2" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 11, fill: '#777991' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#777991' }}
                      axisLine={false}
                      tickLine={false}
                      width={50}
                      tickFormatter={(v) => `₹${v / 1000}k`}
                    />
                    <Tooltip
                      formatter={(v) => formatCurrency(v)}
                      contentStyle={{
                        fontSize: 12,
                        borderRadius: 8,
                        border: '1px solid #E9E9F2',
                      }}
                    />
                    <Bar
                      dataKey="revenue"
                      fill="#6941D9"
                      radius={[4, 4, 0, 0]}
                      barSize={28}
                      name="Collected"
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="card overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h2 className="text-[15px] font-semibold">By payment method</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-[#FAFAFC] border-b border-border">
                      {['Method', 'Count', 'Total'].map((h) => (
                        <th
                          key={h}
                          className="px-4 py-2 text-left text-[11px] font-semibold text-text-secondary uppercase"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(data.byMethod || []).length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-6 text-[12px] text-text-secondary">
                          No data
                        </td>
                      </tr>
                    ) : (
                      data.byMethod.map((s) => (
                        <tr key={s.method} className="border-b border-border last:border-0">
                          <td className="px-4 py-2.5 text-[13px] font-medium">{s.method}</td>
                          <td className="px-4 py-2.5 text-[12px]">{s.count}</td>
                          <td className="px-4 py-2.5 text-[12px] font-semibold">
                            {formatCurrency(s.total)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h2 className="text-[15px] font-semibold">Company vs Driver collected</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-[#FAFAFC] border-b border-border">
                    {['Paid to', 'Count', 'Total'].map((h) => (
                      <th
                        key={h}
                        className="px-4 py-2 text-left text-[11px] font-semibold text-text-secondary uppercase"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(data.byPaidTo || []).map((s) => (
                    <tr key={s.paidTo} className="border-b border-border last:border-0">
                      <td className="px-4 py-2.5 text-[13px] font-medium">{s.paidTo}</td>
                      <td className="px-4 py-2.5 text-[12px]">{s.count}</td>
                      <td className="px-4 py-2.5 text-[12px] font-semibold">
                        {formatCurrency(s.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
