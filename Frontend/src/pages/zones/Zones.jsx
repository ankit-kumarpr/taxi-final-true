import { useCallback, useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, UserPlus, Eye } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import SearchInput from '../../components/ui/SearchInput'
import StatusToggle from '../../components/ui/StatusToggle'
import ActionMenu from '../../components/ui/ActionMenu'
import ConfirmationDialog from '../../components/ui/ConfirmationDialog'
import EmptyState from '../../components/ui/EmptyState'
import Modal from '../../components/ui/Modal'
import {
  ZoneForm,
  ZoneDetailsModal,
  ZoneLogo,
  zoneToForm,
  zonePayload,
  validateZoneForm,
} from '../../components/zones/ZoneDetails'
import Pagination from '../../components/ui/Pagination'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useListQuery } from '../../hooks/useListQuery'
import {
  listZones,
  buildZoneFormData,
  createZone,
  updateZone,
  deleteZone,
  changeZoneStatus,
  assignZoneEmployees,
} from '../../api/zones'
import { listStaff } from '../../api/staff'

function empIdsFromZone(row) {
  return (row?.assignedEmployees || [])
    .map((e) => e?._id || e?.id || e)
    .filter(Boolean)
    .map(String)
}

function EmployeeChecklist({ employees, selectedIds, onToggle, onSelectAll, onClearAll }) {
  if (!employees.length) {
    return (
      <p className="text-[12px] text-text-secondary">
        No active employees found. Add staff under Organization → Employees.
      </p>
    )
  }
  const allIds = employees.map((e) => String(e._id || e.id))
  const allSelected = allIds.length > 0 && allIds.every((id) => selectedIds.includes(id))

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-text-secondary">
          Tick <strong>multiple</strong> employees. More than one person can be assigned to a zone.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className="text-[11px] font-semibold text-primary hover:underline"
            onClick={() => onSelectAll?.(allIds)}
          >
            {allSelected ? 'All selected' : 'Select all'}
          </button>
          <button
            type="button"
            className="text-[11px] font-semibold text-text-secondary hover:underline"
            onClick={() => onClearAll?.()}
            disabled={!selectedIds.length}
          >
            Clear
          </button>
        </div>
      </div>
      <div className="max-h-52 overflow-y-auto rounded-lg border border-border divide-y divide-border">
        {employees.map((emp) => {
          const id = String(emp._id || emp.id)
          const checked = selectedIds.includes(id)
          return (
            <label
              key={id}
              className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-surface-muted ${
                checked ? 'bg-primary/5' : ''
              }`}
            >
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border text-primary"
                checked={checked}
                onChange={() => onToggle(id)}
              />
              <span className="text-[13px] text-text">
                {emp.name || emp.email}
                {emp.uniqueId || emp.code ? (
                  <span className="text-text-secondary text-[11px] ml-1.5">
                    ({emp.uniqueId || emp.code})
                  </span>
                ) : null}
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

export default function Zones() {
  const { can } = useAuth()
  const { addToast } = useToast()
  const { page, search, limit, searchInput, setSearchInput, setPage } = useListQuery({
    defaultLimit: 10,
  })

  const [rows, setRows] = useState([])
  const [pagination, setPagination] = useState({ total: 0, pages: 1, limit: 10 })
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(() => zoneToForm(null))
  const [errors, setErrors] = useState({})
  const [viewing, setViewing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [employees, setEmployees] = useState([])

  const [assignZone, setAssignZone] = useState(null)
  const [assignIds, setAssignIds] = useState([])
  const [assignSaving, setAssignSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, limit }
      if (search) params.search = search

      const json = await listZones(params)
      setRows(Array.isArray(json.data) ? json.data : [])
      setPagination({
        total: json.pagination?.total ?? 0,
        pages: Math.max(1, json.pagination?.pages ?? 1),
        limit: json.pagination?.limit ?? limit,
      })

      const pages = Math.max(1, json.pagination?.pages ?? 1)
      if (page > pages) setPage(pages)
    } catch (err) {
      addToast(err.message || 'Failed to load zones', 'error')
      setRows([])
      setPagination({ total: 0, pages: 1, limit })
    } finally {
      setLoading(false)
    }
  }, [page, search, limit, addToast, setPage])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const json = await listStaff({ status: 'ACTIVE', limit: 100 })
        if (!cancelled) {
          setEmployees(Array.isArray(json.data) ? json.data : [])
        }
      } catch {
        if (!cancelled) setEmployees([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const openForm = (row) => {
    setViewing(null)
    setEditing(row)
    setForm(zoneToForm(row))
    setErrors({})
    setModalOpen(true)
  }

  const closeForm = useCallback(() => {
    if (!saving) setModalOpen(false)
  }, [saving])

  const openAssign = (row) => {
    setAssignZone(row)
    setAssignIds(empIdsFromZone(row))
  }

  const toggleAssignEmployee = (id) => {
    const sid = String(id)
    setAssignIds((prev) =>
      prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid]
    )
  }

  const handleSave = async (e) => {
    e?.preventDefault?.()
    if (saving) return
    const nextErrors = validateZoneForm(form)
    setErrors(nextErrors)
    const firstError = Object.keys(nextErrors)[0]
    if (firstError) {
      const el = document.getElementById(firstError === 'name' ? 'zone-name' : firstError)
      el?.focus()
      return
    }
    const body = buildZoneFormData(zonePayload(form))
    setSaving(true)
    try {
      if (editing) {
        await updateZone(editing._id || editing.id, body)
        addToast('Zone updated', 'success')
      } else {
        await createZone(body)
        addToast('Zone created', 'success')
      }
      setModalOpen(false)
      load()
    } catch (err) {
      addToast(err.message || 'Save failed', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleAssignSave = async () => {
    if (!assignZone) return
    setAssignSaving(true)
    try {
      await assignZoneEmployees(assignZone._id || assignZone.id, assignIds)
      addToast('Employees assigned', 'success')
      setAssignZone(null)
      load()
    } catch (err) {
      addToast(err.message || 'Assign failed', 'error')
    } finally {
      setAssignSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Zones"
        subtitle="Manage zones with their company and bank details, and assign employees to each zone."
        actions={
          can('zones.create') ? (
            <button type="button" className="btn btn-primary" onClick={() => openForm(null)}>
              <Plus size={15} /> Add Zone
            </button>
          ) : null
        }
      />

      <div className="mb-4 max-w-sm">
        <SearchInput value={searchInput} onChange={setSearchInput} placeholder="Search zone, company or GST..." />
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-[13px] text-text-secondary">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={search ? 'No matches' : 'No zones'}
            description={search ? `No zones found for “${search}”.` : 'Create your first zone.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px]">
              <thead>
                <tr className="border-b border-border bg-surface-muted">
                  {['Sr. No.', 'Zone', 'Company', 'Bank', 'Assigned employees', 'Status', 'Actions'].map((h) => (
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
                  const emps = Array.isArray(row.assignedEmployees) ? row.assignedEmployees : []
                  return (
                    <tr
                      key={row._id || row.id}
                      className="border-b border-border last:border-0 hover:bg-surface-muted"
                    >
                      <td className="px-4 py-3 text-[12px] font-medium text-text-secondary w-16">
                        {(page - 1) * limit + index + 1}
                      </td>
                      <td className="px-4 py-3 text-[13px] font-medium text-text">
                        <button
                          type="button"
                          className="flex items-center gap-2.5 text-left hover:text-primary"
                          onClick={() => setViewing(row)}
                        >
                          <ZoneLogo src={row.logo?.url} />
                          <span>{row.name}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text max-w-[220px]">
                        <p className="truncate">{row.companyDetails?.name || row.name || '—'}</p>
                        {row.companyDetails?.gstNumber ? (
                          <p className="text-[11px] text-text-secondary">GST: {row.companyDetails.gstNumber}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text max-w-[200px]">
                        <p className="truncate">
                          {row.bankDetails?.bankName || row.bankDetails?.accountHolder || '—'}
                        </p>
                        {row.bankDetails?.accountNumber ? (
                          <p className="text-[11px] text-text-secondary">
                            A/c •••• {row.bankDetails.accountNumber.slice(-4)}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text-secondary">
                        {emps.length === 0 ? (
                          <span className="text-text-secondary">None</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {emps.slice(0, 4).map((e) => (
                              <span
                                key={e._id || e.id || e.name}
                                className="inline-flex rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary"
                              >
                                {e.name || e.email || '—'}
                              </span>
                            ))}
                            {emps.length > 4 ? (
                              <span className="text-[11px] text-text-secondary">
                                +{emps.length - 4}
                              </span>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusToggle
                          status={row.status || 'ACTIVE'}
                          disabled={!can('zones.status')}
                          onChange={async (next) => {
                            try {
                              await changeZoneStatus(row._id || row.id, next)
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
                              label: 'View details',
                              icon: Eye,
                              onClick: () => setViewing(row),
                            },
                            {
                              key: 'edit',
                              label: 'Edit',
                              icon: Pencil,
                              tone: 'primary',
                              hidden: !can('zones.edit'),
                              onClick: () => openForm(row),
                            },
                            {
                              key: 'assign',
                              label: 'Assign employees',
                              icon: UserPlus,
                              tone: 'primary',
                              hidden: !can('zones.edit'),
                              onClick: () => openAssign(row),
                            },
                            {
                              key: 'delete',
                              label: 'Delete',
                              icon: Trash2,
                              tone: 'danger',
                              hidden: !can('zones.delete'),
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

      <Modal
        open={modalOpen}
        onClose={closeForm}
        title={editing ? 'Edit Zone' : 'Add Zone'}
        size="xl"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={closeForm} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="zone-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save zone'}
            </button>
          </>
        }
      >
        <ZoneForm
          form={form}
          setForm={setForm}
          errors={errors}
          setErrors={setErrors}
          existingLogo={editing?.logo?.url || ''}
          existingQuotationHeader={editing?.quotationHeader?.url || ''}
          disabled={saving}
          onSubmit={handleSave}
        />
      </Modal>

      <ZoneDetailsModal
        zone={viewing}
        onClose={() => setViewing(null)}
        onEdit={can('zones.edit') ? openForm : null}
      />

      <Modal
        open={!!assignZone}
        onClose={() => setAssignZone(null)}
        title={assignZone ? `Assign employees — ${assignZone.name}` : 'Assign employees'}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAssignZone(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={assignSaving}
              onClick={handleAssignSave}
            >
              {assignSaving ? 'Saving…' : 'Save assignment'}
            </button>
          </>
        }
      >
        <p className="text-[12px] text-text-secondary mb-3">
          You can assign <strong>more than one</strong> employee to a zone. Selected employees will see this zone on their profile.
        </p>
        <EmployeeChecklist
          employees={employees}
          selectedIds={assignIds}
          onToggle={toggleAssignEmployee}
          onSelectAll={(ids) => setAssignIds(ids)}
          onClearAll={() => setAssignIds([])}
        />
        <p className="text-[11px] text-text-secondary mt-2">
          {assignIds.length} employee{assignIds.length === 1 ? '' : 's'} selected
        </p>
      </Modal>

      <ConfirmationDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Zone"
        message={`Delete zone "${deleteTarget?.name}"? This cannot be undone.`}
        onConfirm={async () => {
          try {
            await deleteZone(deleteTarget._id || deleteTarget.id)
            addToast('Zone deleted', 'success')
            load()
          } catch (err) {
            addToast(err.message, 'error')
          }
        }}
      />
    </div>
  )
}
