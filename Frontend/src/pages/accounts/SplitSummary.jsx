import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import SearchInput from '../../components/ui/SearchInput'
import EmptyState from '../../components/ui/EmptyState'
import Pagination from '../../components/ui/Pagination'
import StatusBadge from '../../components/ui/StatusBadge'
import { useToast } from '../../context/ToastContext'
import { useListQuery } from '../../hooks/useListQuery'
import { getSplitSummary } from '../../api/accounts'
import { formatCurrency, formatDate } from '../../utils/format'

export default function SplitSummary() {
  const { addToast } = useToast()
  const {
    page,
    search,
    limit,
    searchInput,
    setSearchInput,
    setPage,
  } = useListQuery({ defaultLimit: 10, filterKeys: [] })

  const [rows, setRows] = useState([])
  const [totals, setTotals] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, pages: 1, limit: 10 })
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, limit }
      if (search) params.search = search
      const json = await getSplitSummary(params)
      setRows(Array.isArray(json.data?.rows) ? json.data.rows : [])
      setTotals(json.data?.totals || null)
      setPagination({
        total: json.pagination?.total ?? 0,
        pages: Math.max(1, json.pagination?.pages ?? 1),
        limit: json.pagination?.limit ?? limit,
      })
      const pages = Math.max(1, json.pagination?.pages ?? 1)
      if (page > pages) setPage(pages)
    } catch (err) {
      addToast(err.message || 'Failed to load split summary', 'error')
      setRows([])
      setTotals(null)
    } finally {
      setLoading(false)
    }
  }, [page, search, limit, setPage, addToast])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div>
      <PageHeader
        title="Company / Driver split"
        subtitle="BOTH-mode bookings — company share now vs driver share later."
        actions={
          <button type="button" className="btn btn-secondary" onClick={load}>
            <RefreshCw size={14} />
          </button>
        }
      />

      {totals ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          {[
            ['Company share', totals.companyShare],
            ['Company received', totals.companyReceived],
            ['Company pending', totals.companyPending],
            ['Driver pending', totals.driverPending],
          ].map(([label, value]) => (
            <div key={label} className="card p-3">
              <p className="text-[11px] text-text-secondary">{label}</p>
              <p className="text-[18px] font-bold">{formatCurrency(value)}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mb-4">
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Search booking / customer…"
          className="max-w-sm"
        />
      </div>

      {loading ? (
        <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No BOTH-mode bookings"
          description="Split review appears when payment mode is Both (company + driver)."
        />
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full text-left min-w-[960px]">
              <thead>
                <tr className="border-b border-border bg-[#FAFAFC] text-[11px] uppercase text-text-secondary">
                  <th className="px-4 py-3 font-medium">Booking</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Travel</th>
                  <th className="px-4 py-3 font-medium">Vendor / Driver</th>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium">Driver share</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const leadCode = r.lead?.code
                  return (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 text-[12px] font-semibold text-primary">
                        {leadCode ? (
                          <Link to={`/leads/${leadCode}?tab=booking`}>{r.uniqueId}</Link>
                        ) : (
                          r.uniqueId
                        )}
                      </td>
                      <td className="px-4 py-3 text-[13px]">
                        {r.customerName}
                        <p className="text-[11px] text-text-secondary">{r.customerPhone}</p>
                      </td>
                      <td className="px-4 py-3 text-[12px]">{formatDate(r.travelDate)}</td>
                      <td className="px-4 py-3 text-[12px]">
                        <p>{r.vendor?.name || '—'}</p>
                        <p className="text-[11px] text-text-secondary">
                          {r.driver?.name || '—'}
                          {r.driver?.phone ? ` · ${r.driver.phone}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[12px]">
                        <p>
                          {formatCurrency(r.companyReceived)} / {formatCurrency(r.companyShare)}
                        </p>
                        <p className="text-[11px] text-amber-800">
                          Pend {formatCurrency(r.companyPending)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[12px]">
                        <p>
                          {formatCurrency(r.driverReceived)} / {formatCurrency(r.driverShare)}
                        </p>
                        <p className="text-[11px] text-amber-800">
                          Pend {formatCurrency(r.driverPending)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.paymentStatus} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[12px] text-text-secondary">
              Showing {(page - 1) * (pagination.limit || limit) + 1} to{' '}
              {Math.min(page * (pagination.limit || limit), pagination.total)} of {pagination.total}
            </p>
            <Pagination page={page} pages={pagination.pages} onChange={setPage} />
          </div>
        </>
      )}
    </div>
  )
}
