import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Search } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormSection from '../../components/ui/FormSection'
import FormField from '../../components/ui/FormField'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { listTripTypes } from '../../api/tripTypes'
import { listCarCategories } from '../../api/carCategories'
import { getCompanyOps } from '../../api/company'
import {
  acceptQuotation,
  checkLeadDuplicates,
  createLead,
  createQuotation,
  getLead,
  listLeads,
  sendQuotation,
  updateLead,
  LEAD_SOURCES,
} from '../../api/leads'
import { todayInTimeZone, validateTravelNotTooSoon } from '../../utils/travelTimePolicy'

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

const emptyForm = {
  name: '',
  phone: '',
  email: '',
  tripType: '',
  vehicleCategory: '',
  tripPrice: '',
  gstPercent: '',
  pickupLocation: '',
  dropLocation: '',
  travelDate: '',
  travelEndDate: '',
  timeHour: '10',
  timeMinute: '00',
  timePeriod: 'AM',
  leadSource: 'CALL',
  remark: '',
}

function onlyDigits(value, max) {
  return String(value || '').replace(/\D/g, '').slice(0, max)
}

function parseTravelTime(raw) {
  const m = String(raw || '')
    .trim()
    .match(/^(0?[1-9]|1[0-2]):([0-5]\d)\s?(AM|PM)$/i)
  if (!m) return { timeHour: '10', timeMinute: '00', timePeriod: 'AM' }
  return {
    timeHour: String(parseInt(m[1], 10)).padStart(2, '0'),
    timeMinute: m[2],
    timePeriod: m[3].toUpperCase(),
  }
}

function leadToForm(l) {
  const t = parseTravelTime(l.travelTime)
  return {
    name: l.name || '',
    phone: l.phone || '',
    email: l.email || '',
    tripType: l.tripType?.id || l.tripType?._id || '',
    vehicleCategory: l.vehicleCategory?.id || l.vehicleCategory?._id || '',
    tripPrice:
      l.tripPrice != null && l.tripPrice !== '' ? String(l.tripPrice) : '',
    gstPercent:
      l.gstPercent != null && l.gstPercent !== '' ? String(l.gstPercent) : '',
    pickupLocation: l.pickupLocation || '',
    dropLocation: l.dropLocation || '',
    travelDate: l.travelDate || '',
    travelEndDate: l.travelEndDate || '',
    timeHour: t.timeHour,
    timeMinute: t.timeMinute,
    timePeriod: t.timePeriod,
    leadSource: l.leadSource || 'CALL',
    remark: l.remark || '',
  }
}

export default function LeadForm() {
  const { code } = useParams()
  const [searchParams] = useSearchParams()
  const repeatFrom = searchParams.get('repeatFrom') || ''
  const isEdit = Boolean(code)
  const navigate = useNavigate()
  const { can } = useAuth()
  const { addToast } = useToast()

  const [form, setForm] = useState(emptyForm)
  const [tripTypes, setTripTypes] = useState([])
  const [carCategories, setCarCategories] = useState([])
  const [travelPolicy, setTravelPolicy] = useState({
    blockPastTravelTime: true,
    leadTimeBufferMinutes: 5,
    timezone: 'Asia/Kolkata',
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [savingMode, setSavingMode] = useState('') // 'lead' | 'quote'

  const canSendQuote =
    !isEdit && (can('leads.quotations_send') || can('leads.quotations') || can('leads.edit'))
  const hasTripPrice = form.tripPrice !== '' && Number(form.tripPrice) > 0
  const quoteButtonEnabled = canSendQuote && hasTripPrice && !saving
  const [loading, setLoading] = useState(isEdit || Boolean(repeatFrom))
  const [fallbackNeedsEndDate, setFallbackNeedsEndDate] = useState(false)
  const [duplicates, setDuplicates] = useState([])
  const [repeatSearch, setRepeatSearch] = useState('')
  const [repeatResults, setRepeatResults] = useState([])
  const [repeatBusy, setRepeatBusy] = useState(false)
  const [repeatSourceLabel, setRepeatSourceLabel] = useState('')
  const dupTimer = useRef(null)
  const searchTimer = useRef(null)

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  const selectedTripType = tripTypes.find((t) => String(t._id) === String(form.tripType))
  const needsEndDate = selectedTripType
    ? Boolean(selectedTripType.requiresEndDate)
    : fallbackNeedsEndDate

  useEffect(() => {
    listTripTypes({ limit: 100, page: 1, status: 'ACTIVE' })
      .then((json) => setTripTypes(Array.isArray(json.data) ? json.data : []))
      .catch(() => setTripTypes([]))
    listCarCategories({ limit: 100, page: 1, status: 'ACTIVE' })
      .then((json) => setCarCategories(Array.isArray(json.data) ? json.data : []))
      .catch(() => setCarCategories([]))
    getCompanyOps()
      .then((json) => {
        const d = json.data || {}
        setTravelPolicy({
          blockPastTravelTime: d.blockPastTravelTime !== false,
          leadTimeBufferMinutes:
            d.leadTimeBufferMinutes != null ? Number(d.leadTimeBufferMinutes) : 5,
          timezone: d.timezone || 'Asia/Kolkata',
        })
      })
      .catch(() => {
        /* keep defaults */
      })
  }, [])

  // Clear end date only after trip types load and selected type does not need it
  useEffect(() => {
    if (!tripTypes.length || !form.tripType) return
    const tt = tripTypes.find((t) => String(t._id) === String(form.tripType))
    if (tt && !tt.requiresEndDate) {
      setForm((f) => (f.travelEndDate ? { ...f, travelEndDate: '' } : f))
    }
  }, [form.tripType, tripTypes])

  useEffect(() => {
    if (!isEdit) return
    if (!code || !String(code).startsWith('led_')) {
      addToast('Invalid lead link', 'error')
      navigate('/leads', { replace: true })
      return
    }
    ;(async () => {
      setLoading(true)
      try {
        const json = await getLead(code)
        const l = json.data
        setFallbackNeedsEndDate(Boolean(l.tripType?.requiresEndDate))
        setForm(leadToForm(l))
      } catch (err) {
        addToast(err.message || 'Failed to load lead', 'error')
        navigate('/leads', { replace: true })
      } finally {
        setLoading(false)
      }
    })()
  }, [isEdit, code, addToast, navigate])

  // Prefill new lead from an existing one (repeat trip)
  useEffect(() => {
    if (isEdit || !repeatFrom) return
    if (!String(repeatFrom).startsWith('led_')) {
      addToast('Invalid repeat lead link', 'error')
      navigate('/leads/new', { replace: true })
      return
    }
    ;(async () => {
      setLoading(true)
      try {
        const json = await getLead(repeatFrom)
        const l = json.data
        setFallbackNeedsEndDate(Boolean(l.tripType?.requiresEndDate))
        setForm(leadToForm(l))
        setRepeatSourceLabel(l.uniqueId || l.code || repeatFrom)
        addToast(
          `Repeat trip from ${l.uniqueId || 'lead'} — update pickup / date / time as needed`,
          'success'
        )
      } catch (err) {
        addToast(err.message || 'Could not load lead to repeat', 'error')
        navigate('/leads/new', { replace: true })
      } finally {
        setLoading(false)
      }
    })()
  }, [isEdit, repeatFrom, addToast, navigate])

  // Soft duplicate notify while typing (create only)
  useEffect(() => {
    if (isEdit) return
    const phone = onlyDigits(form.phone, 10)
    const name = form.name.trim()
    const email = form.email.trim()
    if (phone.length < 10 && name.length < 2 && !email) {
      setDuplicates([])
      return
    }
    if (dupTimer.current) clearTimeout(dupTimer.current)
    dupTimer.current = setTimeout(async () => {
      try {
        const json = await checkLeadDuplicates({
          name: name.length >= 2 ? name : undefined,
          phone: phone.length === 10 ? phone : undefined,
          email: email || undefined,
        })
        setDuplicates(Array.isArray(json.data?.matches) ? json.data.matches : [])
      } catch {
        setDuplicates([])
      }
    }, 400)
    return () => {
      if (dupTimer.current) clearTimeout(dupTimer.current)
    }
  }, [form.name, form.phone, form.email, isEdit])

  const applyRepeatLead = async (leadCode, label) => {
    if (!leadCode) return
    setRepeatBusy(true)
    try {
      const json = await getLead(leadCode)
      const l = json.data
      setFallbackNeedsEndDate(Boolean(l.tripType?.requiresEndDate))
      setForm(leadToForm(l))
      setRepeatSourceLabel(label || l.uniqueId || l.code)
      setRepeatResults([])
      setRepeatSearch('')
      navigate(`/leads/new?repeatFrom=${encodeURIComponent(l.code)}`, { replace: true })
      addToast('Details filled — edit pickup, date, time if needed', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to load lead', 'error')
    } finally {
      setRepeatBusy(false)
    }
  }

  useEffect(() => {
    if (isEdit) return
    const q = repeatSearch.trim()
    if (q.length < 2) {
      setRepeatResults([])
      return
    }
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(async () => {
      setRepeatBusy(true)
      try {
        const json = await listLeads({ search: q, limit: 8, page: 1 })
        setRepeatResults(Array.isArray(json.data) ? json.data : [])
      } catch {
        setRepeatResults([])
      } finally {
        setRepeatBusy(false)
      }
    }, 350)
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
    }
  }, [repeatSearch, isEdit])

  const validate = ({ requireEmailForQuote = false } = {}) => {
    const e = {}
    if (!form.name.trim()) e.name = 'Required'
    if (onlyDigits(form.phone, 10).length !== 10) e.phone = '10-digit phone required'
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      e.email = 'Invalid email'
    }
    if (requireEmailForQuote) {
      if (!form.email.trim()) e.email = 'Email required to send quotation'
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Invalid email'
    }
    if (!form.tripType) e.tripType = 'Select trip type'
    if (!form.pickupLocation.trim()) e.pickupLocation = 'Required'
    if (!form.dropLocation.trim()) e.dropLocation = 'Required'
    if (!form.travelDate) e.travelDate = 'Required'
    if (needsEndDate) {
      if (!form.travelEndDate) e.travelEndDate = 'Required for this trip type'
      else if (form.travelDate && form.travelEndDate < form.travelDate) {
        e.travelEndDate = 'Cannot be before travel date'
      }
    }
    if (!form.leadSource) e.leadSource = 'Required'
    if (form.tripPrice !== '' && Number(form.tripPrice) < 0) e.tripPrice = 'Must be ≥ 0'
    if (requireEmailForQuote && (form.tripPrice === '' || !(Number(form.tripPrice) > 0))) {
      e.tripPrice = 'Trip price required to send quotation'
    }
    if (form.gstPercent !== '' && Number(form.gstPercent) < 0) e.gstPercent = 'Must be ≥ 0'
    const travelTime = `${form.timeHour}:${form.timeMinute} ${form.timePeriod}`
    const travelErr = validateTravelNotTooSoon({
      travelDate: form.travelDate,
      travelTime,
      blockPastTravelTime: travelPolicy.blockPastTravelTime,
      leadTimeBufferMinutes: travelPolicy.leadTimeBufferMinutes,
      timezone: travelPolicy.timezone,
    })
    if (travelErr) {
      e.travelDate = travelErr
      e.travelTime = travelErr
    }
    setErrors(e)
    return !Object.keys(e).length
  }

  const buildLeadBody = () => ({
    name: form.name.trim(),
    phone: onlyDigits(form.phone, 10),
    email: form.email.trim(),
    tripType: form.tripType,
    vehicleCategory: form.vehicleCategory || null,
    tripPrice: form.tripPrice === '' ? null : Number(form.tripPrice),
    gstPercent: form.gstPercent === '' ? null : Number(form.gstPercent),
    pickupLocation: form.pickupLocation.trim(),
    dropLocation: form.dropLocation.trim(),
    travelDate: form.travelDate,
    travelEndDate: needsEndDate ? form.travelEndDate : null,
    travelTime: `${form.timeHour}:${form.timeMinute} ${form.timePeriod}`,
    leadSource: form.leadSource,
    remark: form.remark.trim(),
  })

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    if (!validate()) return
    setSaving(true)
    setSavingMode('lead')
    try {
      const body = buildLeadBody()
      if (isEdit) {
        const json = await updateLead(code, body)
        addToast('Lead updated', 'success')
        navigate(`/leads/${json.data?.code || code}`)
      } else {
        const json = await createLead(body)
        const dups = json.warnings?.duplicates || []
        if (dups.length) {
          addToast(
            `Lead created — similar already exists (${dups
              .map((d) => d.uniqueId || d.code)
              .slice(0, 3)
              .join(', ')})`,
            'warning'
          )
        } else {
          addToast(repeatSourceLabel ? 'Repeat trip lead created' : 'Lead created', 'success')
        }
        navigate(`/leads/${json.data?.code}`)
      }
    } catch (err) {
      addToast(err.message || 'Save failed', 'error')
    } finally {
      setSaving(false)
      setSavingMode('')
    }
  }

  /**
   * Extra: create lead → quotation → email → accept.
   * Then user lands on booking tab for payment / confirm (normal booking system).
   * Existing Lead Detail quotation UI unchanged.
   */
  const handleCreateAndEmailQuotation = async () => {
    if (isEdit || !canSendQuote) return
    if (!validate({ requireEmailForQuote: true })) return
    setSaving(true)
    setSavingMode('quote')
    let leadCode = ''
    try {
      const body = buildLeadBody()
      const leadJson = await createLead(body)
      leadCode = leadJson.data?.code || ''
      if (!leadCode) throw new Error('Lead created but code missing')

      const quoteJson = await createQuotation(leadCode, {
        baseFare: Number(form.tripPrice),
        gstPercent: form.gstPercent === '' ? 18 : Number(form.gstPercent),
        vehicleCategory: form.vehicleCategory || undefined,
        customerEmail: form.email.trim(),
      })
      const quotationId = quoteJson.data?.id || quoteJson.data?._id
      if (!quotationId) throw new Error('Quotation created but id missing')

      await sendQuotation(leadCode, quotationId, {
        channels: ['EMAIL'],
        emailTo: form.email.trim(),
      })

      await acceptQuotation(leadCode, quotationId)

      addToast('Lead created, quotation emailed & accepted — continue booking / payment', 'success')
      navigate(`/leads/${leadCode}?tab=booking`)
    } catch (err) {
      if (leadCode) {
        addToast(
          err.message
            ? `Lead saved, but quote/send/accept failed: ${err.message}`
            : 'Lead saved, but quote flow failed — open lead to retry',
          'warning'
        )
        navigate(`/leads/${leadCode}?tab=booking`)
      } else {
        addToast(err.message || 'Create & email failed', 'error')
      }
    } finally {
      setSaving(false)
      setSavingMode('')
    }
  }

  if (loading) {
    return <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
  }

  return (
    <div>
      <PageHeader
        title={isEdit ? 'Edit Lead' : repeatSourceLabel ? 'Repeat trip' : 'Add Lead'}
        subtitle={
          isEdit
            ? 'Update enquiry details.'
            : repeatSourceLabel
              ? `New trip from ${repeatSourceLabel} — pickup, date and time editable; basics prefilled.`
              : 'Capture enquiry details. Status starts as New.'
        }
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>
            <ArrowLeft size={14} /> Back
          </button>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-4 max-w-6xl mx-auto w-full" noValidate>
        {!isEdit ? (
          <div className="card p-4 space-y-2 relative">
            <div className="flex items-center gap-2 text-[13px] font-semibold">
              <RotateCcw size={14} className="text-primary" />
              Repeat trip from existing lead
            </div>
            <p className="text-[12px] text-text-secondary">
              Search name / phone / lead ID — details fill automatically; you can still edit everything.
            </p>
            <div className="relative">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
                />
                <input
                  className="form-input !pl-9"
                  value={repeatSearch}
                  onChange={(e) => setRepeatSearch(e.target.value)}
                  placeholder="Search lead to repeat…"
                  disabled={saving || repeatBusy}
                />
              </div>
              {repeatResults.length > 0 ? (
                <ul className="absolute z-20 mt-1 w-full rounded-lg border border-border bg-white shadow-md max-h-56 overflow-auto">
                  {repeatResults.map((r) => (
                    <li key={r.code}>
                      <button
                        type="button"
                        className="w-full text-left px-3 py-2 text-[12px] hover:bg-[#FAFAFC]"
                        onClick={() => applyRepeatLead(r.code, r.uniqueId)}
                      >
                        <span className="font-medium text-primary">{r.uniqueId || '—'}</span>
                        <span className="mx-1.5 text-text-secondary">·</span>
                        <span>{r.name}</span>
                        <span className="mx-1.5 text-text-secondary">·</span>
                        <span>{r.phone}</span>
                        {r.pickupLocation ? (
                          <span className="block text-[11px] text-text-secondary truncate">
                            {r.pickupLocation} → {r.dropLocation || '—'}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            {repeatSourceLabel ? (
              <p className="text-[12px] text-emerald-700">
                Prefilling from <strong>{repeatSourceLabel}</strong> — change pickup / date / time
                for the new trip.
              </p>
            ) : null}
          </div>
        ) : null}

        {duplicates.length > 0 && !isEdit ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900 space-y-1">
            <p className="font-semibold">Similar lead already exists — create allowed</p>
            <ul className="space-y-0.5">
              {duplicates.slice(0, 5).map((d) => (
                <li key={d.code || d.id}>
                  <Link to={`/leads/${d.code}`} className="text-primary font-medium">
                    {d.uniqueId || d.code}
                  </Link>
                  {' · '}
                  {d.name} · {d.phone}
                  {d.matchOn?.length ? ` (match: ${d.matchOn.join(', ')})` : ''}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <FormSection title="Contact" columns={4}>
          <FormField label="Name" required error={errors.name}>
            <input
              className="form-input"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="Customer name"
              disabled={saving}
            />
          </FormField>
          <FormField label="Phone" required error={errors.phone}>
            <input
              className="form-input"
              value={form.phone}
              onChange={(e) => set('phone', onlyDigits(e.target.value, 10))}
              placeholder="10-digit mobile"
              inputMode="numeric"
              maxLength={10}
              disabled={saving}
            />
          </FormField>
          <FormField label="Email" error={errors.email} helper="Optional">
            <input
              type="email"
              className="form-input"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              placeholder="optional@email.com"
              disabled={saving}
            />
          </FormField>
          <FormField label="Lead source" required error={errors.leadSource}>
            <select
              className="form-input"
              value={form.leadSource}
              onChange={(e) => set('leadSource', e.target.value)}
              disabled={saving}
            >
              {LEAD_SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </FormField>
        </FormSection>

        <FormSection title="Trip" columns={4}>
          <FormField label="Trip type" required error={errors.tripType}>
            <select
              className="form-input"
              value={form.tripType}
              onChange={(e) => set('tripType', e.target.value)}
              disabled={saving}
            >
              <option value="">Select trip type</option>
              {tripTypes.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>
            {!tripTypes.length && (
              <p className="text-[11px] text-text-secondary mt-1">
                No trip types yet.{' '}
                <Link to="/trip-types" className="text-primary">
                  Add one
                </Link>
              </p>
            )}
          </FormField>
          <FormField label="Pickup location" required error={errors.pickupLocation}>
            <input
              className="form-input"
              value={form.pickupLocation}
              onChange={(e) => set('pickupLocation', e.target.value)}
              placeholder="Pickup address / area"
              disabled={saving}
            />
          </FormField>
          <FormField label="Drop location" required error={errors.dropLocation}>
            <input
              className="form-input"
              value={form.dropLocation}
              onChange={(e) => set('dropLocation', e.target.value)}
              placeholder="Drop address / area"
              disabled={saving}
            />
          </FormField>
          <FormField label="Travel date" required error={errors.travelDate}>
            <input
              type="date"
              className="form-input"
              value={form.travelDate}
              min={
                travelPolicy.blockPastTravelTime
                  ? todayInTimeZone(travelPolicy.timezone)
                  : undefined
              }
              onChange={(e) => set('travelDate', e.target.value)}
              disabled={saving}
            />
          </FormField>
          {needsEndDate ? (
            <FormField label="End date" required error={errors.travelEndDate} helper="Multi-day trip">
              <input
                type="date"
                className="form-input"
                value={form.travelEndDate}
                min={form.travelDate || undefined}
                onChange={(e) => set('travelEndDate', e.target.value)}
                disabled={saving}
              />
            </FormField>
          ) : null}
          <FormField
            label="Travel time"
            required
            helper={
              travelPolicy.blockPastTravelTime
                ? `12-hour · min ${travelPolicy.leadTimeBufferMinutes} min from now`
                : '12-hour · AM/PM'
            }
            error={errors.travelTime}
          >
            <div className="flex flex-nowrap items-center gap-2 min-w-0">
              <select
                className="form-input !w-[4.25rem] !min-w-[4.25rem] shrink-0"
                value={form.timeHour}
                onChange={(e) => set('timeHour', e.target.value)}
                disabled={saving}
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
              <span className="shrink-0 text-text-secondary">:</span>
              <select
                className="form-input !w-[4.25rem] !min-w-[4.25rem] shrink-0"
                value={form.timeMinute}
                onChange={(e) => set('timeMinute', e.target.value)}
                disabled={saving}
              >
                {MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                className="form-input !w-[4.25rem] !min-w-[4.25rem] shrink-0"
                value={form.timePeriod}
                onChange={(e) => set('timePeriod', e.target.value)}
                disabled={saving}
              >
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>
            </div>
          </FormField>
          <FormField label="Vehicle type" helper="Optional">
            <select
              className="form-input"
              value={form.vehicleCategory}
              onChange={(e) => set('vehicleCategory', e.target.value)}
              disabled={saving}
            >
              <option value="">Select vehicle type</option>
              {carCategories.map((c) => (
                <option key={c._id || c.id} value={c._id || c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Trip price" helper="Optional" error={errors.tripPrice}>
            <input
              type="number"
              min="0"
              step="1"
              className="form-input"
              value={form.tripPrice}
              onChange={(e) => set('tripPrice', e.target.value)}
              placeholder="Base fare estimate"
              disabled={saving}
            />
          </FormField>
          <FormField label="GST %" helper="Optional" error={errors.gstPercent}>
            <input
              type="number"
              min="0"
              step="0.01"
              className="form-input"
              value={form.gstPercent}
              onChange={(e) => set('gstPercent', e.target.value)}
              placeholder="e.g. 18"
              disabled={saving}
            />
          </FormField>
          <FormField label="Remark / requirement" helper="Optional" className="col-span-full">
            <textarea
              className="form-input min-h-[72px]"
              value={form.remark}
              onChange={(e) => set('remark', e.target.value)}
              placeholder="Any special request or note"
              disabled={saving}
            />
          </FormField>
        </FormSection>

        <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => navigate(-1)}>
            Cancel
          </button>
          {!isEdit && canSendQuote ? (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!quoteButtonEnabled}
              title={
                hasTripPrice
                  ? 'Create lead, email quotation, accept — then booking/payment'
                  : 'Enter trip price to enable'
              }
              onClick={handleCreateAndEmailQuotation}
            >
              {saving && savingMode === 'quote'
                ? 'Creating & accepting…'
                : 'Create, email & accept quotation'}
            </button>
          ) : null}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && savingMode === 'lead'
              ? 'Saving…'
              : isEdit
                ? 'Update lead'
                : repeatSourceLabel
                  ? 'Create repeat trip'
                  : 'Create lead'}
          </button>
        </div>
        {!isEdit && canSendQuote && !hasTripPrice ? (
          <p className="text-[11px] text-text-secondary text-right">
            Add trip price to enable “Create & email quotation”.
          </p>
        ) : null}
      </form>
    </div>
  )
}
