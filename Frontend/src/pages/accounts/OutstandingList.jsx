import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CreditCard, Eye, RefreshCw } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import SearchInput from '../../components/ui/SearchInput'
import FilterDropdown from '../../components/ui/FilterDropdown'
import StatusBadge from '../../components/ui/StatusBadge'
import ActionMenu from '../../components/ui/ActionMenu'
import EmptyState from '../../components/ui/EmptyState'
import Pagination from '../../components/ui/Pagination'
import { useToast } from '../../context/ToastContext'
import { useListQuery } from '../../hooks/useListQuery'
import { listOutstanding } from '../../api/accounts'
import { formatCurrency, formatDate } from '../../utils/format'

export default function OutstandingList() {
  const { addToast } = useToast()
  const navigate = useNavigate()
  const {
    page,
    search,
    limit,
    filters,
    searchInput,
    setSearchInput,
    setPage,
    setFilter,
    clearFilters,
    hasActiveFilters,
  } = useListQuery({
    defaultLimit: 10,
    filterKeys: ['paymentMode', 'paymentStatus'],
  })

  const [rows, setRows] = useState([])
  const [pagination, setPagination] = useState({ total: 0, pages: 1, limit: 10 })
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, limit, sort: 'pending', order: 'desc' }
      if (search) params.search = search
      if (filters.paymentMode) params.paymentMode = filters.paymentMode
      if (filters.paymentStatus) params.paymentStatus = filters.paymentStatus
      const json = await listOutstanding(params)
      setRows(Array.isArray(json.data) ? json.data : [])
      setPagination({
        total: json.pagination?.total ?? 0,
        pages: Math.max(1, json.pagination?.pages ?? 1),
        limit: json.pagination?.limit ?? limit,
      })
      const pages = Math.max(1, json.pagination?.pages ?? 1)
      if (page > pages) setPage(pages)
    } catch (err) {
      addToast(err.message || 'Failed to load outstanding', 'error')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [
    page,
    search,
    limit,
    filters.paymentMode,
    filters.paymentStatus,
    setPage,
    addToast,
  ])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div>
      <PageHeader
        title="Outstanding"
        subtitle="Bookings with pending balance — collect from lead booking tab."
        actions={
          <button type="button" className="btn btn-secondary" onClick={load}>
            <RefreshCw size={14} />
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-4 flex-wrap">
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Search booking, customer, phone…"
          className="flex-1 max-w-sm"
        />
        <FilterDropdown
          value={filters.paymentMode || 'All'}
          onChange={(v) => setFilter('paymentMode', v === 'All' ? '' : v)}
          options={[
            { value: 'All', label: 'All modes' },
            { value: 'COMPANY', label: 'Company' },
            { value: 'DRIVER', label: 'Driver' },
            { value: 'BOTH', label: 'Both (split)' },
          ]}
        />
        <FilterDropdown
          value={filters.paymentStatus || 'All'}
          onChange={(v) => setFilter('paymentStatus', v === 'All' ? '' : v)}
          options={[
            { value: 'All', label: 'All statuses' },
            { value: 'UNPAID', label: 'Unpaid' },
            { value: 'PARTIALLY_PAID', label: 'Partial' },
          ]}
        />
        {hasActiveFilters && (
          <button type="button" className="btn btn-secondary" onClick={clearFilters}>
            Clear
          </button>
        )}
      </div>

      {loading ? (
        <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
      ) : rows.length === 0 ? (
        <EmptyState title="No outstanding" description="All bookings are fully paid." />
      ) : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full text-left min-w-[960px]">
              <thead>
                <tr className="border-b border-border bg-[#FAFAFC] text-[11px] uppercase text-text-secondary">
                  <th className="px-4 py-3 font-medium">Sr.</th>
                  <th className="px-4 py-3 font-medium">Booking</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Travel</th>
                  <th className="px-4 py-3 font-medium">Mode</th>
                  <th className="px-4 py-3 font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Received</th>
                  <th className="px-4 py-3 font-medium">Pending</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium w-12" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, index) => {
                  const srNo = (page - 1) * (pagination.limit || limit) + index + 1
                  const leadCode = r.lead?.code
                  return (
                    <tr
                      key={r.id}
                      className="border-b border-border last:border-0 hover:bg-[#FAFAFC]/50"
                    >
                      <td className="px-4 py-3 text-[12px] text-text-secondary tabular-nums">
                        {srNo}
                      </td>
                      <td className="px-4 py-3 text-[12px] font-semibold text-primary">
                        {leadCode ? (
                          <Link to={`/leads/${leadCode}?tab=booking`}>{r.uniqueId || '—'}</Link>
                        ) : (
                          r.uniqueId || '—'
                        )}
                        <p className="text-[11px] text-text-secondary font-normal">
                          {r.lead?.uniqueId || ''}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[13px]">{r.customerName}</p>
                        <p className="text-[11px] text-text-secondary">{r.customerPhone}</p>
                      </td>
                      <td className="px-4 py-3 text-[12px]">{formatDate(r.travelDate)}</td>
                      <td className="px-4 py-3 text-[12px]">{r.paymentMode}</td>
                      <td className="px-4 py-3 text-[12px]">{formatCurrency(r.totalAmount)}</td>
                      <td className="px-4 py-3 text-[12px]">{formatCurrency(r.totalReceived)}</td>
                      <td className="px-4 py-3 text-[13px] font-semibold text-amber-800">
                        {formatCurrency(r.totalPending)}
                        {r.paymentMode === 'BOTH' ? (
                          <p className="text-[10px] font-normal text-text-secondary">
                            Co {formatCurrency(r.companyPending)} · Dr{' '}
                            {formatCurrency(r.driverPending)}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.paymentStatus} />
                      </td>
                      <td className="px-4 py-3">
                        <ActionMenu
                          items={[
                            {
                              key: 'view',
                              label: 'Open lead',
                              icon: Eye,
                              hidden: !leadCode,
                              onClick: () => navigate(`/leads/${leadCode}?tab=booking`),
                            },
                            {
                              key: 'collect',
                              label: 'Collect',
                              icon: CreditCard,
                              tone: 'primary',
                              hidden: !leadCode,
                              onClick: () => navigate(`/leads/${leadCode}?tab=booking`),
                            },
                          ]}
                        />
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
