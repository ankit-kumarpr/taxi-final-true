import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { RefreshCw } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormField from '../../components/ui/FormField'
import { useToast } from '../../context/ToastContext'
import { getAccountsReports } from '../../api/accounts'
import { formatCurrency } from '../../utils/format'

function monthStartISO() {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10)
}

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

export default function RevenueReport() {
  const { addToast } = useToast()
  const [dateFrom, setDateFrom] = useState(monthStartISO())
  const [dateTo, setDateTo] = useState(todayISO())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const json = await getAccountsReports({ dateFrom, dateTo })
      setData(json.data || null)
    } catch (err) {
      addToast(err.message || 'Failed to load revenue', 'error')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo, addToast])

  useEffect(() => {
    load()
  }, [load])

  const chartData = (data?.daily || []).map((d) => ({
    date: d.date.slice(5),
    total: d.total,
    company: d.company,
    driver: d.driver,
  }))

  return (
    <div>
      <PageHeader
        title="Revenue"
        subtitle="Daily collections from payment records."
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
        <Link to="/reports" className="text-[12px] text-primary">
          All reports →
        </Link>
      </div>

      {loading ? (
        <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
      ) : (
        <>
          <div className="card p-4 mb-4">
            <p className="text-[12px] text-text-secondary">Period total</p>
            <p className="text-[28px] font-bold">{formatCurrency(data?.totalCollected)}</p>
          </div>

          <div className="card p-4 mb-4">
            <h2 className="text-[15px] font-semibold mb-4">Daily trend</h2>
            {chartData.length === 0 ? (
              <p className="text-[12px] text-text-secondary">No collections in range.</p>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E9E9F2" vertical={false} />
                  <XAxis
                    dataKey="date"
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
                  <Tooltip formatter={(v) => formatCurrency(v)} />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#6941D9"
                    fill="#E9D7FE"
                    name="Total"
                  />
                  <Area
                    type="monotone"
                    dataKey="company"
                    stroke="#027A48"
                    fill="transparent"
                    name="Company"
                  />
                  <Area
                    type="monotone"
                    dataKey="driver"
                    stroke="#B54708"
                    fill="transparent"
                    name="Driver"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border bg-[#FAFAFC] text-[11px] uppercase text-text-secondary">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Payments</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Total</th>
                </tr>
              </thead>
              <tbody>
                {(data?.daily || []).map((d) => (
                  <tr key={d.date} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5 text-[13px]">{d.date}</td>
                    <td className="px-4 py-2.5 text-[12px]">{d.count}</td>
                    <td className="px-4 py-2.5 text-[12px]">{formatCurrency(d.company)}</td>
                    <td className="px-4 py-2.5 text-[12px]">{formatCurrency(d.driver)}</td>
                    <td className="px-4 py-2.5 text-[13px] font-semibold">
                      {formatCurrency(d.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
