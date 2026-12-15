import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, FileText, RefreshCw, UserPlus } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import SearchInput from '../../components/ui/SearchInput'
import FilterDropdown from '../../components/ui/FilterDropdown'
import StatusBadge from '../../components/ui/StatusBadge'
import ActionMenu from '../../components/ui/ActionMenu'
import EmptyState from '../../components/ui/EmptyState'
import Pagination from '../../components/ui/Pagination'
import Modal from '../../components/ui/Modal'
import FormField from '../../components/ui/FormField'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useListQuery } from '../../hooks/useListQuery'
import {
  listLeads,
  assignFleet,
  startTrip,
  createInvoice,
} from '../../api/leads'
import { listVendors } from '../../api/vendors'
import { listDrivers } from '../../api/drivers'
import { listVehicles } from '../../api/vehicles'
import { formatCurrency, formatDate } from '../../utils/format'

const ASSIGNED_STATUS_CSV = 'ASSIGNED,TRIP_STARTED,COMPLETED'
const OTHER_VENDOR = '__other__'

const ASSIGNED_STATUS_OPTIONS = [
  { value: 'All', label: 'All assigned' },
  { value: 'ASSIGNED', label: 'Assigned' },
  { value: 'TRIP_STARTED', label: 'Trip started' },
  { value: 'COMPLETED', label: 'Completed' },
]

/**
 * Dedicated booking tables (separate from All Leads).
 * @param {'unassigned' | 'assigned'} mode
 */
export default function BookingJobsList({ mode }) {
  const isUnassigned = mode === 'unassigned'
  const { can } = useAuth()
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
    filterKeys: isUnassigned
      ? ['travelDateFrom', 'travelDateTo']
      : ['status', 'travelDateFrom', 'travelDateTo'],
  })

  const [rows, setRows] = useState([])
  const [pagination, setPagination] = useState({ total: 0, pages: 1, limit: 10 })
  const [loading, setLoading] = useState(true)
  const [assignTarget, setAssignTarget] = useState(null)
  const [assignBusy, setAssignBusy] = useState(false)
  const [actionBusyCode, setActionBusyCode] = useState('')
  const [fleetOptions, setFleetOptions] = useState({ vendors: [], drivers: [], vehicles: [] })
  const [assignForm, setAssignForm] = useState({
    vendor: '',
    driver: '',
    vehicle: '',
    availabilityFilter: 'FREE',
    notifyEmail: true,
    notifyWhatsApp: true,
    notifySms: true,
  })

  const canAssign = can('leads.bookings_confirm') || can('leads.edit') || can('leads.view')
  const canStartTrip =
    can('leads.bookings_complete') || can('leads.bookings_confirm') || can('leads.edit')
  const canCreateInvoice = can('invoices.create') || can('leads.edit')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, limit }
      if (search) params.search = search
      if (isUnassigned) {
        params.status = 'UNASSIGNED'
      } else {
        const st = String(filters.status || '').toUpperCase()
        params.status = ['ASSIGNED', 'TRIP_STARTED', 'COMPLETED'].includes(st)
          ? st
          : ASSIGNED_STATUS_CSV
      }
      if (filters.travelDateFrom) params.travelDateFrom = filters.travelDateFrom
      if (filters.travelDateTo) params.travelDateTo = filters.travelDateTo
      const json = await listLeads(params)
      setRows(Array.isArray(json.data) ? json.data : [])
      setPagination({
        total: json.pagination?.total ?? 0,
        pages: Math.max(1, json.pagination?.pages ?? 1),
        limit: json.pagination?.limit ?? limit,
      })
      const pages = Math.max(1, json.pagination?.pages ?? 1)
      if (page > pages) setPage(pages)
    } catch (err) {
      addToast(err.message || 'Failed to load bookings', 'error')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [
    page,
    search,
    limit,
    isUnassigned,
    filters.status,
    filters.travelDateFrom,
    filters.travelDateTo,
    setPage,
    addToast,
  ])

  useEffect(() => {
    load()
  }, [load])

  const filteredFleetDrivers = useMemo(() => {
    const list0 = fleetOptions.drivers || []
    let list = []
    if (!assignForm.vendor) list = []
    else if (assignForm.vendor === OTHER_VENDOR) list = list0.filter((d) => !d.vendor?.code)
    else list = list0.filter((d) => d.vendor?.code === assignForm.vendor)
    if (assignForm.availabilityFilter === 'BUSY') list = list.filter((d) => d.availability === 'BUSY')
    else if (assignForm.availabilityFilter === 'FREE')
      list = list.filter((d) => d.availability !== 'BUSY')
    return list
  }, [fleetOptions.drivers, assignForm.vendor, assignForm.availabilityFilter])

  const filteredFleetVehicles = useMemo(() => {
    const list0 = fleetOptions.vehicles || []
    let list = []
    if (!assignForm.vendor) list = []
    else if (assignForm.vendor === OTHER_VENDOR) list = list0.filter((v) => !v.vendor?.code)
    else list = list0.filter((v) => v.vendor?.code === assignForm.vendor)
    if (assignForm.availabilityFilter === 'BUSY') list = list.filter((v) => v.availability === 'BUSY')
    else if (assignForm.availabilityFilter === 'FREE')
      list = list.filter((v) => v.availability !== 'BUSY')
    return list
  }, [fleetOptions.vehicles, assignForm.vendor, assignForm.availabilityFilter])

  const openAssignModal = async (row) => {
    setAssignTarget(row)
    setAssignForm({
      vendor: row.booking?.vendor?.code || (row.booking?.driver ? OTHER_VENDOR : ''),
      driver: row.booking?.driver?.code || '',
      vehicle: row.booking?.vehicle?.code || '',
      availabilityFilter: 'FREE',
      notifyEmail: true,
      notifyWhatsApp: true,
      notifySms: true,
    })
    try {
      const [v, d, veh] = await Promise.all([
        listVendors({ limit: 200, status: 'ACTIVE' }).catch(() => ({ data: [] })),
        listDrivers({ limit: 200, status: 'ACTIVE' }).catch(() => ({ data: [] })),
        listVehicles({ limit: 200, status: 'ACTIVE' }).catch(() => ({ data: [] })),
      ])
      setFleetOptions({
        vendors: v.data || v.rows || [],
        drivers: d.data || d.rows || [],
        vehicles: veh.data || veh.rows || [],
      })
    } catch {
      setFleetOptions({ vendors: [], drivers: [], vehicles: [] })
    }
  }

  const submitAssign = async () => {
    if (!assignTarget) return
    if (!assignForm.vendor || !assignForm.driver || !assignForm.vehicle) {
      addToast('Vendor, driver and vehicle required', 'warning')
      return
    }
    setAssignBusy(true)
    try {
      await assignFleet(assignTarget.code, {
        vendor: assignForm.vendor === OTHER_VENDOR ? 'other' : assignForm.vendor,
        driver: assignForm.driver,
        vehicle: assignForm.vehicle,
        notifyEmail: assignForm.notifyEmail,
        notifyWhatsApp: assignForm.notifyWhatsApp,
        notifySms: assignForm.notifySms,
      })
      addToast('Fleet assigned', 'success')
      setAssignTarget(null)
      load()
    } catch (err) {
      addToast(err.message || 'Assign failed', 'error')
    } finally {
      setAssignBusy(false)
    }
  }

  const runStartTrip = async (row) => {
    setActionBusyCode(row.code)
    try {
      await startTrip(row.code)
      addToast('Trip started', 'success')
      load()
    } catch (err) {
      addToast(err.message || 'Start trip failed', 'error')
    } finally {
      setActionBusyCode('')
    }
  }

  const runCreateInvoice = async (row) => {
    setActionBusyCode(row.code)
    try {
      await createInvoice(row.code)
      addToast('Invoice created', 'success')
      navigate(`/leads/${row.code}?tab=booking`)
    } catch (err) {
      addToast(err.message || 'Invoice failed', 'error')
    } finally {
      setActionBusyCode('')
    }
  }

  return (
    <div>
      <PageHeader
        title={isUnassigned ? 'Unassigned bookings' : 'Assigned bookings'}
        subtitle={
          isUnassigned
            ? 'Confirmed bookings waiting for vendor / driver / vehicle.'
            : 'Fleet assigned — start trip, complete, or create invoice from here.'
        }
        actions={
          <button type="button" className="btn btn-secondary" onClick={load} title="Refresh">
            <RefreshCw size={14} />
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-4 flex-wrap items-end">
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Search ID, name, phone, locations…"
          className="flex-1 min-w-[200px] max-w-sm"
        />
        {!isUnassigned ? (
          <FilterDropdown
            label="Status"
            value={filters.status || 'All'}
            onChange={(v) => setFilter('status', v === 'All' ? '' : v)}
            options={ASSIGNED_STATUS_OPTIONS}
            className="w-[170px]"
          />
        ) : null}
        <FormField label="Travel from" className="!mb-0 w-[150px]">
          <input
            type="date"
            className="form-input !py-1.5 text-[12px]"
            value={filters.travelDateFrom || ''}
            onChange={(e) => setFilter('travelDateFrom', e.target.value)}
          />
        </FormField>
        <FormField label="Travel to" className="!mb-0 w-[150px]">
          <input
            type="date"
            className="form-input !py-1.5 text-[12px]"
            value={filters.travelDateTo || ''}
            onChange={(e) => setFilter('travelDateTo', e.target.value)}
          />
        </FormField>
        {hasActiveFilters ? (
          <button type="button" className="btn btn-secondary" onClick={clearFilters}>
            Clear
          </button>
        ) : null}
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-[13px] text-text-secondary">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={isUnassigned ? 'No unassigned bookings' : 'No assigned bookings'}
            description={
              isUnassigned
                ? 'When a booking is confirmed without fleet, it shows up here.'
                : 'Assigned / trip / completed bookings appear here.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[980px]">
              <thead>
                <tr className="border-b border-border bg-[#FAFAFC] text-[11px] uppercase tracking-wide text-text-secondary">
                  <th className="px-4 py-3 font-medium w-14">Sr.</th>
                  <th className="px-4 py-3 font-medium">Lead / Booking</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Travel</th>
                  <th className="px-4 py-3 font-medium">Route</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  {isUnassigned ? null : (
                    <>
                      <th className="px-4 py-3 font-medium">Driver</th>
                      <th className="px-4 py-3 font-medium">Vehicle</th>
                    </>
                  )}
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Payment</th>
                  <th className="px-4 py-3 font-medium w-40" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, index) => {
                  const srNo = (page - 1) * (pagination.limit || limit) + index + 1
                  return (
                    <tr
                      key={r.code}
                      className="border-b border-border last:border-0 hover:bg-[#FAFAFC]/50"
                    >
                      <td className="px-4 py-3 text-[12px] text-text-secondary tabular-nums">
                        {srNo}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/leads/${r.code}?tab=booking`}
                          className="text-[12px] font-semibold text-primary"
                        >
                          {r.uniqueId || '—'}
                        </Link>
                        {r.booking?.uniqueId ? (
                          <p className="text-[11px] text-text-secondary">{r.booking.uniqueId}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[13px] font-medium">{r.name}</p>
                        <p className="text-[11px] text-text-secondary">{r.phone || '—'}</p>
                      </td>
                      <td className="px-4 py-3 text-[12px]">
                        <p>{formatDate(r.travelDate)}</p>
                        {r.travelTime ? (
                          <p className="text-[11px] text-text-secondary">{r.travelTime}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-[12px] max-w-[180px]">
                        <p className="truncate" title={r.pickupLocation}>
                          {r.pickupLocation || '—'}
                        </p>
                        <p className="truncate text-text-secondary" title={r.dropLocation}>
                          → {r.dropLocation || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      {isUnassigned ? null : (
                        <>
                          <td className="px-4 py-3 text-[12px]">
                            {r.booking?.driver?.name || '—'}
                            {r.booking?.driver?.phone ? (
                              <p className="text-[11px] text-text-secondary">
                                {r.booking.driver.phone}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-[12px] font-medium">
                            {r.booking?.vehicle?.vehicleNumber || '—'}
                          </td>
                        </>
                      )}
                      <td className="px-4 py-3 text-[12px] font-medium">
                        {formatCurrency(r.booking?.totalAmount ?? r.quotationAmount ?? 0)}
                      </td>
                      <td className="px-4 py-3">
                        {r.paymentStatus ? <StatusBadge status={r.paymentStatus} /> : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 justify-end flex-wrap">
                          {isUnassigned && canAssign ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openAssignModal(r)}
                            >
                              Assign
                            </button>
                          ) : null}
                          {!isUnassigned && r.status === 'ASSIGNED' && canStartTrip ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={actionBusyCode === r.code}
                              onClick={() => runStartTrip(r)}
                            >
                              {actionBusyCode === r.code ? '…' : 'Start'}
                            </button>
                          ) : null}
                          {!isUnassigned && r.status === 'TRIP_STARTED' ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => navigate(`/leads/${r.code}?tab=booking`)}
                            >
                              Complete
                            </button>
                          ) : null}
                          {!isUnassigned && r.status === 'COMPLETED' && canCreateInvoice ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={actionBusyCode === r.code}
                              onClick={() => runCreateInvoice(r)}
                            >
                              <FileText size={13} /> Invoice
                            </button>
                          ) : null}
                          <ActionMenu
                            items={[
                              {
                                key: 'assign',
                                label: isUnassigned ? 'Assign fleet' : 'Change fleet',
                                icon: UserPlus,
                                tone: 'primary',
                                hidden:
                                  !canAssign ||
                                  !['UNASSIGNED', 'ASSIGNED', 'TRIP_STARTED'].includes(r.status),
                                onClick: () => openAssignModal(r),
                              },
                              {
                                key: 'booking',
                                label: 'Open booking',
                                icon: FileText,
                                onClick: () => navigate(`/leads/${r.code}?tab=booking`),
                              },
                              {
                                key: 'view',
                                label: 'View lead',
                                icon: Eye,
                                onClick: () => navigate(`/leads/${r.code}`),
                              },
                            ]}
                          />
                        </div>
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

      <Modal
        open={Boolean(assignTarget)}
        onClose={() => !assignBusy && setAssignTarget(null)}
        title={`Assign fleet — ${assignTarget?.uniqueId || assignTarget?.name || ''}`}
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={assignBusy}
              onClick={() => setAssignTarget(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={
                assignBusy || !assignForm.vendor || !assignForm.driver || !assignForm.vehicle
              }
              onClick={submitAssign}
            >
              {assignBusy ? 'Saving…' : 'Assign & notify'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[12px] text-text-secondary">
            {assignTarget?.name}
            {assignTarget?.phone ? ` · ${assignTarget.phone}` : ''}
            {assignTarget?.travelDate ? ` · ${formatDate(assignTarget.travelDate)}` : ''}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Vendor" required>
              <select
                className="form-input"
                value={assignForm.vendor}
                onChange={(e) =>
                  setAssignForm((f) => ({
                    ...f,
                    vendor: e.target.value,
                    driver: '',
                    vehicle: '',
                  }))
                }
              >
                <option value="">Select vendor</option>
                <option value={OTHER_VENDOR}>Other</option>
                {fleetOptions.vendors.map((v) => (
                  <option key={v.code || v.id} value={v.code || v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Availability">
              <select
                className="form-input"
                value={assignForm.availabilityFilter}
                onChange={(e) =>
                  setAssignForm((f) => ({
                    ...f,
                    availabilityFilter: e.target.value,
                    driver: '',
                    vehicle: '',
                  }))
                }
              >
                <option value="All">All</option>
                <option value="FREE">Free only</option>
                <option value="BUSY">Busy only</option>
              </select>
            </FormField>
            <FormField label="Driver" required>
              <select
                className="form-input"
                value={assignForm.driver}
                disabled={!assignForm.vendor}
                onChange={(e) => setAssignForm((f) => ({ ...f, driver: e.target.value }))}
              >
                <option value="">Select driver</option>
                {filteredFleetDrivers.map((d) => (
                  <option key={d.code || d.id} value={d.code || d.id}>
                    {d.name}
                    {d.phone ? ` · ${d.phone}` : ''}
                    {d.availability === 'BUSY' ? ' · Busy' : ''}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Vehicle" required>
              <select
                className="form-input"
                value={assignForm.vehicle}
                disabled={!assignForm.vendor}
                onChange={(e) => setAssignForm((f) => ({ ...f, vehicle: e.target.value }))}
              >
                <option value="">Select vehicle</option>
                {filteredFleetVehicles.map((veh) => (
                  <option key={veh.code || veh.id} value={veh.code || veh.id}>
                    {veh.vehicleNumber}
                    {veh.availability === 'BUSY' ? ' · Busy' : ''}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <div className="flex flex-wrap gap-3 text-[12px]">
            {[
              ['notifyEmail', 'Email'],
              ['notifyWhatsApp', 'WhatsApp'],
              ['notifySms', 'SMS'],
            ].map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(assignForm[key])}
                  onChange={(e) => setAssignForm((f) => ({ ...f, [key]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  )
}
