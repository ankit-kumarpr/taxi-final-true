import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  CalendarClock,
  ChevronDown,
  Eye,
  FileText,
  Filter,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  UserPlus,
} from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import SearchInput from '../../components/ui/SearchInput'
import FilterDropdown from '../../components/ui/FilterDropdown'
import StatusBadge from '../../components/ui/StatusBadge'
import ActionMenu from '../../components/ui/ActionMenu'
import EmptyState from '../../components/ui/EmptyState'
import Pagination from '../../components/ui/Pagination'
import ConfirmationDialog from '../../components/ui/ConfirmationDialog'
import Modal from '../../components/ui/Modal'
import FormField from '../../components/ui/FormField'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useListQuery } from '../../hooks/useListQuery'
import {
  listLeads,
  deleteLead,
  convertLead,
  getLeadStats,
  changeLeadStatus,
  assignFleet,
  startTrip,
  createInvoice,
  LEAD_SOURCES,
  LEAD_STATUSES,
} from '../../api/leads'
import { CUSTOMER_TYPES } from '../../api/customers'
import { listTripTypes } from '../../api/tripTypes'
import { listVendors } from '../../api/vendors'
import { listDrivers } from '../../api/drivers'
import { listVehicles } from '../../api/vehicles'
import { formatCurrency, formatDate } from '../../utils/format'

const VIEW_OPTIONS = [
  { value: 'All', label: 'All leads' },
  { value: 'unassigned', label: 'Unassigned' },
  { value: 'assigned', label: 'Assigned' },
]
const ASSIGNED_STATUS_CSV = 'ASSIGNED,TRIP_STARTED,COMPLETED'
const OTHER_VENDOR = '__other__'

const SOURCE_LABEL = Object.fromEntries(LEAD_SOURCES.map((s) => [s.value, s.label]))
const STATUS_LABEL = Object.fromEntries(LEAD_STATUSES.map((s) => [s.value, s.label]))

const MANUAL_STATUS_VALUES = new Set(['NEW', 'FOLLOW_UP', 'LOST', 'CANCELLED'])

function SummaryCard({ label, value, active, onClick, accent }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`card p-3 text-left transition-shadow hover:shadow-sm border ${
        active ? 'border-primary ring-1 ring-primary/20' : 'border-border'
      }`}
    >
      <p className="text-[11px] font-medium text-text-secondary uppercase tracking-wide">{label}</p>
      <p className={`text-[20px] font-bold tracking-tight mt-0.5 ${accent || 'text-text'}`}>{value}</p>
    </button>
  )
}

export default function LeadsList() {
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
    setFilters,
    clearFilters,
    hasActiveFilters,
  } = useListQuery({
    defaultLimit: 10,
    filterKeys: [
      'view',
      'status',
      'leadSource',
      'tripType',
      'travelDateFrom',
      'travelDateTo',
      'mobile',
      'leadId',
      'paymentStatus',
    ],
  })

  const [rows, setRows] = useState([])
  const [tripTypes, setTripTypes] = useState([])
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, pages: 1, limit: 10 })
  const [loading, setLoading] = useState(true)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [convertTarget, setConvertTarget] = useState(null)
  const [customerType, setCustomerType] = useState('UNVERIFIED')
  const [converting, setConverting] = useState(false)
  const [statusTarget, setStatusTarget] = useState(null)
  const [statusForm, setStatusForm] = useState({ status: '', reason: '', notes: '' })
  const [statusSaving, setStatusSaving] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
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

  const canConvert = can('leads.convert') || can('customers.create')
  const canChangeStatus = can('leads.status') || can('leads.edit')
  const canCancelBooking = can('leads.bookings_cancel')
  const canAssign = can('leads.bookings_confirm') || can('leads.edit') || can('leads.view')
  const canStartTrip =
    can('leads.bookings_complete') || can('leads.bookings_confirm') || can('leads.edit')
  const canCreateInvoice = can('invoices.create') || can('leads.edit')
  const listView = filters.view || ''

  useEffect(() => {
    listTripTypes({ limit: 100, page: 1 })
      .then((json) => setTripTypes(Array.isArray(json.data) ? json.data : []))
      .catch(() => setTripTypes([]))
  }, [])

  const loadStats = useCallback(() => {
    getLeadStats()
      .then((json) => setStats(json.data || null))
      .catch(() => setStats(null))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, limit }
      if (search) params.search = search
      if (listView === 'unassigned') {
        params.status = 'UNASSIGNED'
      } else if (listView === 'assigned') {
        const st = String(filters.status || '').toUpperCase()
        params.status = ['ASSIGNED', 'TRIP_STARTED', 'COMPLETED'].includes(st)
          ? st
          : ASSIGNED_STATUS_CSV
      } else if (filters.status) {
        params.status = filters.status
      }
      if (filters.leadSource) params.leadSource = filters.leadSource
      if (filters.tripType) params.tripType = filters.tripType
      if (filters.travelDateFrom) params.travelDateFrom = filters.travelDateFrom
      if (filters.travelDateTo) params.travelDateTo = filters.travelDateTo
      if (filters.mobile) params.mobile = filters.mobile
      if (filters.leadId) params.leadId = filters.leadId
      if (filters.paymentStatus) params.paymentStatus = filters.paymentStatus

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
      addToast(err.message || 'Failed to load leads', 'error')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [
    page,
    search,
    limit,
    listView,
    filters.status,
    filters.leadSource,
    filters.tripType,
    filters.travelDateFrom,
    filters.travelDateTo,
    filters.mobile,
    filters.leadId,
    filters.paymentStatus,
    setPage,
    addToast,
  ])

  useEffect(() => {
    load()
    loadStats()
  }, [load, loadStats])

  const statusOptions = useMemo(() => {
    if (listView === 'assigned') {
      return [
        { value: 'All', label: 'All assigned' },
        { value: 'ASSIGNED', label: 'Assigned' },
        { value: 'TRIP_STARTED', label: 'Trip started' },
        { value: 'COMPLETED', label: 'Completed' },
      ]
    }
    if (listView === 'unassigned') {
      return [{ value: 'UNASSIGNED', label: 'Unassigned' }]
    }
    return [
      { value: 'All', label: 'All statuses' },
      ...LEAD_STATUSES.map((s) => ({ value: s.value, label: s.label })),
    ]
  }, [listView])

  const filteredFleetDrivers = useMemo(() => {
    const rows = fleetOptions.drivers || []
    let list = []
    if (!assignForm.vendor) list = []
    else if (assignForm.vendor === OTHER_VENDOR) list = rows.filter((d) => !d.vendor?.code)
    else list = rows.filter((d) => d.vendor?.code === assignForm.vendor)
    if (assignForm.availabilityFilter === 'BUSY') list = list.filter((d) => d.availability === 'BUSY')
    else if (assignForm.availabilityFilter === 'FREE') list = list.filter((d) => d.availability !== 'BUSY')
    return list
  }, [fleetOptions.drivers, assignForm.vendor, assignForm.availabilityFilter])

  const filteredFleetVehicles = useMemo(() => {
    const rows = fleetOptions.vehicles || []
    let list = []
    if (!assignForm.vendor) list = []
    else if (assignForm.vendor === OTHER_VENDOR) list = rows.filter((v) => !v.vendor?.code)
    else list = rows.filter((v) => v.vendor?.code === assignForm.vendor)
    if (assignForm.availabilityFilter === 'BUSY') list = list.filter((v) => v.availability === 'BUSY')
    else if (assignForm.availabilityFilter === 'FREE') list = list.filter((v) => v.availability !== 'BUSY')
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
      loadStats()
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
      loadStats()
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

  const setListView = (next) => {
    if (next === 'All' || !next) {
      setFilters({ view: '', status: '' })
      return
    }
    if (next === 'unassigned') {
      setFilters({ view: 'unassigned', status: '' })
      return
    }
    setFilters({ view: 'assigned', status: '' })
  }
  const sourceOptions = [
    { value: 'All', label: 'All sources' },
    ...LEAD_SOURCES.map((s) => ({ value: s.value, label: s.label })),
  ]
  const tripTypeOptions = [
    { value: 'All', label: 'All trip types' },
    ...tripTypes.map((t) => ({ value: t._id, label: t.name })),
  ]
  const paymentStatusOptions = [
    { value: 'All', label: 'All payments' },
    { value: 'UNPAID', label: 'Unpaid' },
    { value: 'PARTIALLY_PAID', label: 'Partially paid' },
    { value: 'PAID', label: 'Paid' },
  ]

  const openStatusModal = (row, nextStatus) => {
    setStatusTarget(row)
    setStatusForm({ status: nextStatus, reason: '', notes: '' })
  }

  const submitStatusChange = async () => {
    if (!statusTarget) return
    const { status, reason, notes } = statusForm
    if (status === 'CANCELLED' && !canCancelBooking) {
      addToast('You do not have permission to cancel bookings', 'error')
      return
    }
    if ((status === 'LOST' || status === 'CANCELLED') && !reason.trim()) {
      addToast('Reason is required for this status', 'error')
      return
    }
    setStatusSaving(true)
    try {
      await changeLeadStatus(statusTarget.code, { status, reason: reason.trim(), notes: notes.trim() })
      addToast('Lead status updated', 'success')
      setStatusTarget(null)
      load()
      loadStats()
    } catch (err) {
      addToast(err.message || 'Status update failed', 'error')
    } finally {
      setStatusSaving(false)
    }
  }

  const statCards = stats
    ? [
        { key: 'total', label: 'Total', value: stats.total, filter: '' },
        { key: 'NEW', label: 'New', value: stats.NEW ?? 0, filter: 'NEW' },
        { key: 'FOLLOW_UP', label: 'Follow Up', value: stats.FOLLOW_UP ?? 0, filter: 'FOLLOW_UP' },
        {
          key: 'QUOTATION_SENT',
          label: 'Quotation Sent',
          value: stats.QUOTATION_SENT ?? 0,
          filter: 'QUOTATION_SENT',
        },
        { key: 'UNASSIGNED', label: 'Unassigned', value: stats.UNASSIGNED ?? 0, filter: 'UNASSIGNED' },
        { key: 'ASSIGNED', label: 'Assigned', value: stats.ASSIGNED ?? 0, filter: 'ASSIGNED' },
        {
          key: 'TRIP_STARTED',
          label: 'Trip Started',
          value: stats.TRIP_STARTED ?? 0,
          filter: 'TRIP_STARTED',
        },
        { key: 'COMPLETED', label: 'Completed', value: stats.COMPLETED ?? 0, filter: 'COMPLETED' },
        { key: 'LOST', label: 'Lost', value: stats.LOST ?? 0, filter: 'LOST' },
        { key: 'CANCELLED', label: 'Cancelled', value: stats.CANCELLED ?? 0, filter: 'CANCELLED' },
        {
          key: 'todayFollowUps',
          label: "Today's Follow-ups",
          value: stats.todayFollowUps ?? 0,
          filter: null,
          accent: 'text-info',
        },
        {
          key: 'overdueFollowUps',
          label: 'Overdue',
          value: stats.overdueFollowUps ?? 0,
          filter: null,
          accent: 'text-danger',
        },
      ]
    : []

  return (
    <div>
      <PageHeader
        title="Leads"
        subtitle="Enquiries through quotation, booking, and payment — filter and act in one place."
        actions={
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                load()
                loadStats()
              }}
              title="Refresh"
            >
              <RefreshCw size={14} />
            </button>
            {can('leads.create') ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => navigate('/leads/new')}
                  title="Search an existing lead and create a new trip"
                >
                  <RotateCcw size={15} /> Repeat trip
                </button>
                <button type="button" className="btn btn-primary" onClick={() => navigate('/leads/new')}>
                  <Plus size={15} /> Add Lead
                </button>
              </>
            ) : null}
          </div>
        }
      />

      {stats ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3 mb-5">
          {statCards.map((c) => (
            <SummaryCard
              key={c.key}
              label={c.label}
              value={c.value}
              accent={c.accent}
              active={
                c.filter != null &&
                (c.filter === 'UNASSIGNED'
                  ? listView === 'unassigned'
                  : c.filter === 'ASSIGNED' ||
                      c.filter === 'TRIP_STARTED' ||
                      c.filter === 'COMPLETED'
                    ? listView === 'assigned' &&
                      (filters.status === c.filter ||
                        (!filters.status && c.filter === 'ASSIGNED'))
                    : !listView && filters.status === c.filter)
              }
              onClick={() => {
                if (c.filter == null) return
                if (c.filter === 'UNASSIGNED') {
                  setListView(listView === 'unassigned' ? 'All' : 'unassigned')
                  return
                }
                if (c.filter === 'ASSIGNED' || c.filter === 'TRIP_STARTED' || c.filter === 'COMPLETED') {
                  setFilters({
                    view: 'assigned',
                    status: listView === 'assigned' && filters.status === c.filter ? '' : c.filter,
                  })
                  return
                }
                setFilters({
                  view: '',
                  status: filters.status === c.filter && !listView ? '' : c.filter,
                })
              }}
            />
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 mb-4">
        <div className="flex flex-col sm:flex-row gap-3 flex-wrap items-stretch sm:items-center">
          <SearchInput
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Search ID, name, phone, email, locations…"
            className="flex-1 max-w-sm"
          />
          <FilterDropdown
            label="List"
            value={listView || 'All'}
            onChange={setListView}
            options={VIEW_OPTIONS}
            className="w-[170px]"
          />
          <button
            type="button"
            className={`btn btn-secondary inline-flex items-center gap-1.5 ${
              filtersOpen || hasActiveFilters ? 'ring-1 ring-primary/30 text-primary' : ''
            }`}
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
          >
            <Filter size={14} />
            Filters
            {hasActiveFilters ? (
              <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-white">
                !
              </span>
            ) : null}
            <ChevronDown
              size={14}
              className={`transition-transform ${filtersOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {hasActiveFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
              Clear All
            </button>
          )}
        </div>

        {listView === 'unassigned' ? (
          <p className="text-[12px] text-text-secondary">
            Confirmed bookings waiting for fleet — Assign directly from here.
          </p>
        ) : null}
        {listView === 'assigned' ? (
          <p className="text-[12px] text-text-secondary">
            Fleet assigned / in trip / completed — start trip or create invoice without opening full
            lead details.
          </p>
        ) : null}

        {filtersOpen ? (
          <div className="card p-4 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
              <FilterDropdown
                value={
                  listView === 'unassigned'
                    ? 'UNASSIGNED'
                    : filters.status || 'All'
                }
                onChange={(v) => setFilter('status', v === 'All' ? '' : v)}
                options={statusOptions}
                disabled={listView === 'unassigned'}
              />
              <FilterDropdown
                value={filters.leadSource || 'All'}
                onChange={(v) => setFilter('leadSource', v === 'All' ? '' : v)}
                options={sourceOptions}
              />
              <FilterDropdown
                value={filters.tripType || 'All'}
                onChange={(v) => setFilter('tripType', v === 'All' ? '' : v)}
                options={tripTypeOptions}
              />
              <FilterDropdown
                value={filters.paymentStatus || 'All'}
                onChange={(v) => setFilter('paymentStatus', v === 'All' ? '' : v)}
                options={paymentStatusOptions}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
              <FormField label="Lead ID">
                <input
                  type="text"
                  className="form-input"
                  placeholder="LD-…"
                  value={filters.leadId || ''}
                  onChange={(e) => setFilter('leadId', e.target.value)}
                />
              </FormField>
              <FormField label="Mobile">
                <input
                  type="text"
                  className="form-input"
                  placeholder="10-digit"
                  value={filters.mobile || ''}
                  onChange={(e) => setFilter('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
                />
              </FormField>
              <FormField label="Travel from">
                <input
                  type="date"
                  className="form-input"
                  value={filters.travelDateFrom || ''}
                  onChange={(e) => setFilter('travelDateFrom', e.target.value)}
                />
              </FormField>
              <FormField label="Travel to">
                <input
                  type="date"
                  className="form-input"
                  value={filters.travelDateTo || ''}
                  onChange={(e) => setFilter('travelDateTo', e.target.value)}
                />
              </FormField>
            </div>
          </div>
        ) : null}
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-[13px] text-text-secondary">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState
            title="No leads"
            description="Create a lead or adjust filters."
            action={
              can('leads.create') ? (
                <button type="button" className="btn btn-primary" onClick={() => navigate('/leads/new')}>
                  <Plus size={15} /> Add Lead
                </button>
              ) : null
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[1100px]">
              <thead>
                <tr className="border-b border-border bg-[#FAFAFC] text-[11px] uppercase tracking-wide text-text-secondary">
                  <th className="px-4 py-3 font-medium w-14">Sr. No</th>
                  <th className="px-4 py-3 font-medium">Lead ID</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Mobile</th>
                  <th className="px-4 py-3 font-medium">Travel Date</th>
                  <th className="px-4 py-3 font-medium">Pickup</th>
                  <th className="px-4 py-3 font-medium">Drop</th>
                  <th className="px-4 py-3 font-medium">Lead Status</th>
                  {listView === 'assigned' ? (
                    <>
                      <th className="px-4 py-3 font-medium">Driver</th>
                      <th className="px-4 py-3 font-medium">Vehicle</th>
                    </>
                  ) : listView === 'unassigned' ? (
                    <th className="px-4 py-3 font-medium">Booking</th>
                  ) : (
                    <th className="px-4 py-3 font-medium">Next Follow-up</th>
                  )}
                  <th className="px-4 py-3 font-medium">
                    {listView === 'unassigned' || listView === 'assigned' ? 'Amount' : 'Quotation'}
                  </th>
                  <th className="px-4 py-3 font-medium">Payment</th>
                  <th className="px-4 py-3 font-medium w-12" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, index) => {
                  const becameCustomer = Boolean(r.convertedCustomer?.code || r.becameCustomer)
                  const nf = r.nextFollowUp
                  const srNo = (page - 1) * (pagination.limit || limit) + index + 1
                  const statusMenuItems = LEAD_STATUSES.filter((s) => {
                    if (!MANUAL_STATUS_VALUES.has(s.value)) return false
                    if (s.value === r.status) return false
                    if (
                      s.value === 'UNASSIGNED' ||
                      s.value === 'ASSIGNED' ||
                      s.value === 'TRIP_STARTED' ||
                      s.value === 'COMPLETED' ||
                      s.value === 'QUOTATION_SENT'
                    ) {
                      return false
                    }
                    // Cancel is a separate privileged permission — not covered by leads.status
                    if (s.value === 'CANCELLED') return canCancelBooking
                    return canChangeStatus
                  }).map((s) => ({
                    key: `st-${s.value}`,
                    label: `Mark ${s.label}`,
                    onClick: () => openStatusModal(r, s.value),
                  }))

                  return (
                    <tr key={r.code} className="border-b border-border last:border-0 hover:bg-[#FAFAFC]/50">
                      <td className="px-4 py-3 text-[12px] text-text-secondary tabular-nums">{srNo}</td>
                      <td className="px-4 py-3 text-[12px] font-semibold tracking-wide text-primary">
                        <Link to={`/leads/${r.code}`}>{r.uniqueId || '—'}</Link>
                      </td>
                      <td className="px-4 py-3">
                        <Link to={`/leads/${r.code}`} className="font-medium text-[13px] text-primary">
                          {r.name}
                        </Link>
                        {r.email ? (
                          <p className="text-[11px] text-text-secondary truncate max-w-[140px]">{r.email}</p>
                        ) : null}
                        {becameCustomer ? (
                          <Link
                            to={`/customers/${r.convertedCustomer.code}`}
                            className={`inline-flex mt-0.5 items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                              r.convertedCustomer?.customerType === 'VERIFIED'
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
                                : r.convertedCustomer?.customerType === 'B2B'
                                  ? 'bg-sky-50 text-sky-700 ring-sky-600/15'
                                  : 'bg-amber-50 text-amber-800 ring-amber-600/15'
                            }`}
                          >
                            {CUSTOMER_TYPES.find(
                              (t) => t.value === r.convertedCustomer?.customerType
                            )?.label ||
                              r.convertedCustomer?.customerType ||
                              'Unverified'}
                          </Link>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-[12px] font-medium">{r.phone}</td>
                      <td className="px-4 py-3 text-[12px]">
                        <p>{formatDate(r.travelDate)}</p>
                        {r.travelTime ? (
                          <p className="text-[11px] text-text-secondary">{r.travelTime}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-[12px] max-w-[120px] truncate" title={r.pickupLocation}>
                        {r.pickupLocation}
                      </td>
                      <td className="px-4 py-3 text-[12px] max-w-[120px] truncate" title={r.dropLocation}>
                        {r.dropLocation}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                      {listView === 'assigned' ? (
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
                      ) : listView === 'unassigned' ? (
                        <td className="px-4 py-3 text-[12px] font-medium text-primary">
                          {r.booking?.uniqueId || r.booking?.code || '—'}
                        </td>
                      ) : (
                        <td className="px-4 py-3 text-[11px] text-text-secondary">
                          {nf?.date ? (
                            <>
                              {formatDate(nf.date)}
                              {nf.time ? ` ${nf.time}` : ''}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 text-[12px]">
                        {listView === 'unassigned' || listView === 'assigned' ? (
                          r.booking?.totalAmount != null || r.quotationAmount != null ? (
                            <span className="font-medium">
                              {formatCurrency(r.booking?.totalAmount ?? r.quotationAmount)}
                            </span>
                          ) : (
                            '—'
                          )
                        ) : r.quotationAmount != null ? (
                          <div>
                            <span className="font-medium">{formatCurrency(r.quotationAmount)}</span>
                            {r.quotationStatus ? (
                              <div className="mt-0.5">
                                <StatusBadge status={r.quotationStatus} />
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.paymentStatus ? <StatusBadge status={r.paymentStatus} /> : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 justify-end">
                          {listView === 'unassigned' && canAssign ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openAssignModal(r)}
                            >
                              Assign
                            </button>
                          ) : null}
                          {listView === 'assigned' && r.status === 'ASSIGNED' && canStartTrip ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={actionBusyCode === r.code}
                              onClick={() => runStartTrip(r)}
                            >
                              {actionBusyCode === r.code ? '…' : 'Start'}
                            </button>
                          ) : null}
                          {listView === 'assigned' && r.status === 'COMPLETED' && canCreateInvoice ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={actionBusyCode === r.code}
                              onClick={() => runCreateInvoice(r)}
                            >
                              <FileText size={13} /> Invoice
                            </button>
                          ) : null}
                          {listView === 'assigned' && r.status === 'TRIP_STARTED' ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => navigate(`/leads/${r.code}?tab=booking`)}
                            >
                              Complete
                            </button>
                          ) : null}
                          <ActionMenu
                            items={[
                              {
                                key: 'assign',
                                label: listView === 'assigned' ? 'Change fleet' : 'Assign fleet',
                                icon: UserPlus,
                                tone: 'primary',
                                hidden: !canAssign || !['UNASSIGNED', 'ASSIGNED', 'TRIP_STARTED'].includes(r.status),
                                onClick: () => openAssignModal(r),
                              },
                              {
                                key: 'booking',
                                label: 'Open booking',
                                icon: FileText,
                                tone: 'primary',
                                hidden: !['UNASSIGNED', 'ASSIGNED', 'TRIP_STARTED', 'COMPLETED'].includes(r.status),
                                onClick: () => navigate(`/leads/${r.code}?tab=booking`),
                              },
                              ...statusMenuItems,
                              {
                                key: 'view',
                                label: 'View lead',
                                icon: Eye,
                                onClick: () => navigate(`/leads/${r.code}`),
                              },
                              {
                                key: 'followup',
                                label: 'Follow-up',
                                icon: CalendarClock,
                                tone: 'primary',
                                hidden: listView === 'unassigned' || listView === 'assigned',
                                onClick: () => navigate(`/leads/${r.code}?tab=followups`),
                              },
                              {
                                key: 'edit',
                                label: 'Edit',
                                icon: Pencil,
                                tone: 'primary',
                                hidden: !can('leads.edit'),
                                onClick: () => navigate(`/leads/${r.code}/edit`),
                              },
                              {
                                key: 'repeat',
                                label: 'Repeat trip',
                                icon: RotateCcw,
                                tone: 'primary',
                                hidden: !can('leads.create'),
                                onClick: () =>
                                  navigate(`/leads/new?repeatFrom=${encodeURIComponent(r.code)}`),
                              },
                              {
                                key: 'convert',
                                label: 'Convert to Customer',
                                icon: UserPlus,
                                tone: 'primary',
                                hidden: !canConvert || becameCustomer || listView === 'unassigned' || listView === 'assigned',
                                onClick: () => {
                                  setCustomerType('UNVERIFIED')
                                  setConvertTarget(r)
                                },
                              },
                              {
                                key: 'delete',
                                label: 'Delete',
                                icon: Trash2,
                                tone: 'danger',
                                hidden: !can('leads.delete'),
                                onClick: () => setDeleteTarget(r),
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
        open={Boolean(statusTarget)}
        onClose={() => !statusSaving && setStatusTarget(null)}
        title={
          statusForm.status === 'CANCELLED'
            ? 'Cancel booking?'
            : `Change status to ${STATUS_LABEL[statusForm.status] || statusForm.status}`
        }
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={statusSaving}
              onClick={() => setStatusTarget(null)}
            >
              Back
            </button>
            <button
              type="button"
              className={`btn ${statusForm.status === 'CANCELLED' || statusForm.status === 'LOST' ? 'btn-danger' : 'btn-primary'}`}
              disabled={statusSaving || ((statusForm.status === 'LOST' || statusForm.status === 'CANCELLED') && !statusForm.reason.trim())}
              onClick={submitStatusChange}
            >
              {statusSaving
                ? 'Saving…'
                : statusForm.status === 'CANCELLED'
                  ? 'Cancel booking'
                  : 'Update status'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[13px] text-text-secondary">
            Lead <span className="font-medium text-text">{statusTarget?.uniqueId || statusTarget?.name}</span>
          </p>
          {(statusForm.status === 'LOST' || statusForm.status === 'CANCELLED') && (
            <>
              <FormField label="Reason" required>
                <input
                  className="form-input"
                  value={statusForm.reason}
                  onChange={(e) => setStatusForm((f) => ({ ...f, reason: e.target.value }))}
                  placeholder="Why was this lead closed?"
                />
              </FormField>
              <FormField label="Notes (optional)">
                <textarea
                  className="form-input min-h-[72px]"
                  value={statusForm.notes}
                  onChange={(e) => setStatusForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </FormField>
            </>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(convertTarget)}
        onClose={() => !converting && setConvertTarget(null)}
        title="Convert to Customer"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={converting}
              onClick={() => setConvertTarget(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={converting || !convertTarget}
              onClick={async () => {
                if (!convertTarget) return
                setConverting(true)
                try {
                  const json = await convertLead(convertTarget.code, { customerType })
                  addToast('Lead converted to customer', 'success')
                  setConvertTarget(null)
                  navigate(`/customers/${json.data?.code}`)
                } catch (err) {
                  const existingCode = err?.data?.data?.code
                  if (existingCode) {
                    addToast(err.message || 'Already converted', 'error')
                    setConvertTarget(null)
                    navigate(`/customers/${existingCode}`)
                    return
                  }
                  addToast(err.message || 'Convert failed', 'error')
                } finally {
                  setConverting(false)
                }
              }}
            >
              {converting ? 'Converting…' : 'Convert'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[13px] text-text-secondary">
            Create a customer from{' '}
            <span className="font-medium text-text">{convertTarget?.name}</span>
            {convertTarget?.phone ? ` (${convertTarget.phone})` : ''}. Default type is Unverified.
          </p>
          <FormField label="Customer type" required>
            <select
              className="form-input"
              value={customerType}
              onChange={(e) => setCustomerType(e.target.value)}
              disabled={converting}
            >
              {CUSTOMER_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
        </div>
      </Modal>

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
                assignBusy ||
                !assignForm.vendor ||
                !assignForm.driver ||
                !assignForm.vehicle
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
                  onChange={(e) =>
                    setAssignForm((f) => ({ ...f, [key]: e.target.checked }))
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      </Modal>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Delete lead?"
        message={deleteTarget ? `Remove lead for ${deleteTarget.name}?` : ''}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          try {
            await deleteLead(deleteTarget.code)
            addToast('Lead deleted', 'success')
            setDeleteTarget(null)
            load()
            loadStats()
          } catch (err) {
            addToast(err.message || 'Delete failed', 'error')
          }
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}