import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Pencil, Trash2, Eye, ImageOff } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import SearchInput from '../../components/ui/SearchInput'
import FilterDropdown from '../../components/ui/FilterDropdown'
import StatusToggle from '../../components/ui/StatusToggle'
import ActionMenu from '../../components/ui/ActionMenu'
import ConfirmationDialog from '../../components/ui/ConfirmationDialog'
import EmptyState from '../../components/ui/EmptyState'
import Pagination from '../../components/ui/Pagination'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useListQuery } from '../../hooks/useListQuery'
import { formatCurrency, formatDate } from '../../utils/format'
import { listPackages, deletePackage, changePackageStatus } from '../../api/packages'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
]

export default function PackagesList() {
  const { can } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()
  const { page, search, limit, filters, searchInput, setSearchInput, setPage, setFilter } =
    useListQuery({ defaultLimit: 10, filterKeys: ['status'] })
  const status = filters.status

  const [rows, setRows] = useState([])
  const [pagination, setPagination] = useState({ total: 0, pages: 1, limit: 10 })
  const [loading, setLoading] = useState(true)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const json = await listPackages({ page, limit, search, status })
      setRows(Array.isArray(json.data) ? json.data : [])
      const pages = Math.max(1, json.pagination?.pages ?? 1)
      setPagination({
        total: json.pagination?.total ?? 0,
        pages,
        limit: json.pagination?.limit ?? limit,
      })
      if (page > pages) setPage(pages)
    } catch (err) {
      addToast(err.message || 'Failed to load packages', 'error')
      setRows([])
      setPagination({ total: 0, pages: 1, limit })
    } finally {
      setLoading(false)
    }
  }, [page, search, status, limit, addToast, setPage])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div>
      <PageHeader
        title="Packages"
        subtitle="Manage website travel packages, inclusions, SEO details and FAQs."
        actions={
          can('packages.create') ? (
            <Link to="/website/packages/new" className="btn btn-primary">
              <Plus size={15} /> Add Package
            </Link>
          ) : null
        }
      />

      <div className="mb-4 flex flex-col sm:flex-row gap-3">
        <div className="w-full sm:max-w-sm">
          <SearchInput value={searchInput} onChange={setSearchInput} placeholder="Search packages..." />
        </div>
        <FilterDropdown
          label="Status"
          className="w-full sm:w-44"
          value={status}
          onChange={(v) => setFilter('status', v)}
          options={STATUS_OPTIONS}
        />
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-[13px] text-text-secondary">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={search || status ? 'No matches' : 'No packages'}
            description={
              search || status
                ? 'No packages match the current filters.'
                : 'Create your first package.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="border-b border-border bg-surface-muted">
                  {['Sr. No.', 'Main Image', 'Main Heading', 'Route', 'Starting Price', 'Created', 'Status', 'Actions'].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-2.5 text-left text-[11px] font-semibold text-text-secondary uppercase tracking-wide"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const id = row._id || row.id
                  return (
                    <tr key={id} className="border-b border-border last:border-0 hover:bg-surface-muted">
                      <td className="px-4 py-3 text-[12px] font-medium text-text-secondary w-16">
                        {(page - 1) * limit + index + 1}
                      </td>
                      <td className="px-4 py-3 w-28">
                        {row.mainImage?.url ? (
                          <img
                            src={row.mainImage.url}
                            alt={row.mainHeading}
                            loading="lazy"
                            className="w-24 h-14 object-cover rounded-md border border-border"
                          />
                        ) : (
                          <div className="w-24 h-14 rounded-md border border-border bg-surface-muted flex items-center justify-center text-text-secondary">
                            <ImageOff size={16} />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-sm">
                        <Link to={`/website/packages/${id}`} className="text-[13px] font-medium text-primary hover:underline">
                          {row.mainHeading}
                        </Link>
                        {row.shortDescription ? (
                          <p className="text-[12px] text-text-secondary truncate">{row.shortDescription}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text-secondary max-w-[220px]">
                        <p className="truncate">
                          {row.fromLocation || row.toLocation
                            ? `${row.fromLocation || '—'} → ${row.toLocation || '—'}`
                            : '—'}
                        </p>
                        {row.duration ? <p className="text-[11px] truncate">{row.duration}</p> : null}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text whitespace-nowrap">
                        {formatCurrency(row.priceFrom)}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text-secondary whitespace-nowrap">
                        {formatDate(row.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusToggle
                          status={row.status || 'ACTIVE'}
                          disabled={!can('packages.status')}
                          onChange={async (next) => {
                            try {
                              await changePackageStatus(id, next)
                              addToast(`Marked ${next.toLowerCase()}`, 'success')
                              load()
                            } catch (err) {
                              addToast(err.message, 'error')
                            }
                          }}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <ActionMenu
                          items={[
                            {
                              key: 'view',
                              label: 'View',
                              icon: Eye,
                              tone: 'info',
                              onClick: () => navigate(`/website/packages/${id}`),
                            },
                            {
                              key: 'edit',
                              label: 'Edit',
                              icon: Pencil,
                              tone: 'primary',
                              hidden: !can('packages.edit'),
                              onClick: () => navigate(`/website/packages/${id}/edit`),
                            },
                            {
                              key: 'delete',
                              label: 'Delete',
                              icon: Trash2,
                              tone: 'danger',
                              hidden: !can('packages.delete'),
                              onClick: () => setDeleteTarget(row),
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
        )}

        <Pagination
          page={page}
          totalPages={pagination.pages}
          total={pagination.total}
          pageSize={pagination.limit}
          onChange={setPage}
        />
      </div>

      <ConfirmationDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Package"
        message={`Delete "${deleteTarget?.mainHeading}"?`}
        onConfirm={async () => {
          try {
            await deletePackage(deleteTarget._id || deleteTarget.id)
            addToast('Package deleted', 'success')
            load()
          } catch (err) {
            addToast(err.message, 'error')
          }
        }}
      />
    </div>
  )
}
