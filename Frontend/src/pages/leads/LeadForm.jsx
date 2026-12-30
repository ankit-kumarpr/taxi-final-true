import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CreditCard, RotateCcw, Search } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormSection from '../../components/ui/FormSection'
import FormField from '../../components/ui/FormField'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import withFormReset from '../../components/ui/withFormReset'
import { listTripTypes } from '../../api/tripTypes'
import { listCarCategories } from '../../api/carCategories'
import { listZones } from '../../api/zones'
import { getCompanyOps } from '../../api/company'
import {
  acceptQuotation,
  calcQuotationTotals,
  checkLeadDuplicates,
  confirmBooking,
  configurePayment,
  convertLead,
  createLead,
  createQuotation,
  getLead,
  getRazorpayStatus,
  saveFinalTrip,
  sendQuotation,
  updateLead,
  LEAD_SOURCES,
} from '../../api/leads'
import { SKIP_RAZORPAY } from '../../utils/paymentFlags'
import PaymentQrPanel from '../../components/ui/PaymentQrPanel'
import CustomerTypeBadge, { customerTypeLabel } from '../../components/ui/CustomerTypeBadge'
import { listCustomers } from '../../api/customers'
import {
  isTravelDateTimeTooSoon,
  minAllowedTravelTimeParts,
  nowPartsInTimeZone,
  todayInTimeZone,
  validateTravelNotTooSoon,
} from '../../utils/travelTimePolicy'
import { calcTotalDays, formatCurrency } from '../../utils/format'
import OtherChargesEditor from '../../components/ui/OtherChargesEditor'
import { StoppagesEditor } from '../../components/ui/TripExtras'
import { hydrateStoppages, stoppagesPayload } from '../../utils/tripExtras'
import {
  hydrateOtherChargeItems,
  otherChargeItemsPayload,
  sumOtherChargeItems,
} from '../../utils/otherCharges'
const PAYMENT_METHODS = ['RAZORPAY', 'UPI', 'BANK_TRANSFER', 'CASH', 'CARD', 'OTHER']

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

/** Local clock as 12h parts — used as create-lead default (not fixed 10:00 AM). */
function nowTravelTimeParts() {
  const d = new Date()
  let h = d.getHours()
  const period = h >= 12 ? 'PM' : 'AM'
  h = h % 12
  if (h === 0) h = 12
  return {
    timeHour: String(h).padStart(2, '0'),
    timeMinute: String(d.getMinutes()).padStart(2, '0'),
    timePeriod: period,
  }
}

function blankForm() {
  return {
    name: '',
    phone: '',
    alternatePhone: '',
    email: '',
    tripType: '',
    vehicleCategory: '',
    tripPrice: '',
    gstPercent: '',
    tollCharges: '',
    parkingCharges: '',
    otherCharges: '',
    otherChargeItems: [],
    pickupLocation: '',
    dropLocation: '',
    zone: '',
    stoppages: [],
    passengers: '',
    luggage: '',
    bookingReference: '',
    travelDate: '',
    travelEndDate: '',
    ...nowTravelTimeParts(),
    leadSource: 'CALL',
    remark: '',
  }
}

function moneyStr(v) {
  return v != null && v !== '' ? String(v) : ''
}

function onlyDigits(value, max) {
  return String(value || '').replace(/\D/g, '').slice(0, max)
}

function parseTravelTime(raw) {
  const m = String(raw || '')
    .trim()
    .match(/^(0?[1-9]|1[0-2]):([0-5]\d)\s?(AM|PM)$/i)
  if (!m) return nowTravelTimeParts()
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
    alternatePhone: l.alternatePhone || '',
    email: l.email || '',
    tripType: l.tripType?.id || l.tripType?._id || '',
    vehicleCategory: l.vehicleCategory?.id || l.vehicleCategory?._id || '',
    tripPrice: moneyStr(l.tripPrice),
    gstPercent: moneyStr(l.gstPercent),
    tollCharges: moneyStr(l.tollCharges),
    parkingCharges: moneyStr(l.parkingCharges),
    otherCharges: moneyStr(l.otherCharges),
    otherChargeItems: hydrateOtherChargeItems(l.otherChargeItems, l.otherCharges),
    pickupLocation: l.pickupLocation || '',
    dropLocation: l.dropLocation || '',
    zone: l.zone?.name ? l.zone.id || l.zone._id || '' : '',
    stoppages: hydrateStoppages(l.stoppages),
    passengers: moneyStr(l.passengers),
    luggage: moneyStr(l.luggage),
    bookingReference: l.bookingReference || '',
    travelDate: l.travelDate || '',
    travelEndDate: l.travelEndDate || '',
    timeHour: t.timeHour,
    timeMinute: t.timeMinute,
    timePeriod: t.timePeriod,
    leadSource: l.leadSource || 'CALL',
    remark: l.remark || '',
  }
}

function LeadForm({ resetForm, wasReset }) {
  const { code } = useParams()
  const [searchParams] = useSearchParams()
  const repeatParam = searchParams.get('repeatFrom') || ''
  const repeatFrom = wasReset ? '' : repeatParam
  const isEdit = Boolean(code)
  const navigate = useNavigate()
  const { can, user, isSuperAdmin } = useAuth()
  const { addToast } = useToast()
  const myId = String(user?.id || user?._id || '')

  const [form, setForm] = useState(blankForm)
  const [tripTypes, setTripTypes] = useState([])
  const [carCategories, setCarCategories] = useState([])
  const [zones, setZones] = useState([])
  const [zonesLoaded, setZonesLoaded] = useState(false)
  const [existingZone, setExistingZone] = useState(null)
  const [travelPolicy, setTravelPolicy] = useState({
    blockPastTravelTime: true,
    leadTimeBufferMinutes: 5,
    timezone: 'Asia/Kolkata',
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [savingMode, setSavingMode] = useState('') // 'lead' | 'quote'
  const [payConfig, setPayConfig] = useState({
    paymentMode: 'COMPANY',
    collectionType: 'FULL',
    advancePercent: 50,
    companyPercent: 50,
    driverPercent: 50,
  })
  const [payForm, setPayForm] = useState({
    amount: '',
    paidTo: 'COMPANY',
    paymentMethod: 'RAZORPAY',
    transactionReference: '',
  })
  const [razorpayReady, setRazorpayReady] = useState(false)
  const [payBusy, setPayBusy] = useState(false)
  const [qrLeadCode, setQrLeadCode] = useState('')
  const [qrPayStatus, setQrPayStatus] = useState('')
  const [leadKind, setLeadKind] = useState('INQUIRY')
  const isConfirmLead = !isEdit && leadKind === 'CONFIRM'

  const canCreateLead = !isEdit && (can('leads.create') || can('leads.edit'))
  const canConvertCustomer = can('leads.convert')

  const [custAddr, setCustAddr] = useState({
    locality: '',
    city: '',
    state: '',
    pincode: '',
  })
  const setCust = (key, value) => setCustAddr((a) => ({ ...a, [key]: value }))
  const hasTripPrice = form.tripPrice !== '' && Number(form.tripPrice) > 0
  const [loading, setLoading] = useState(isEdit || Boolean(repeatFrom))
  const [fallbackNeedsEndDate, setFallbackNeedsEndDate] = useState(false)
  const [duplicates, setDuplicates] = useState([])
  const [linkedCustomer, setLinkedCustomer] = useState(null)
  const [customerLookupDone, setCustomerLookupDone] = useState(false)
  const [repeatSearch, setRepeatSearch] = useState('')
  const [repeatResults, setRepeatResults] = useState([])
  const [repeatBusy, setRepeatBusy] = useState(false)
  const [repeatSourceLabel, setRepeatSourceLabel] = useState('')
  const dupTimer = useRef(null)
  const searchTimer = useRef(null)
  const customerLookupTimer = useRef(null)
  const autofilledPhoneRef = useRef('')

  const linkedType = String(linkedCustomer?.customerType || '').toUpperCase()
  const isExistingVerifiedOrB2b = linkedType === 'VERIFIED' || linkedType === 'B2B'
  const phoneReady = onlyDigits(form.phone, 10).length === 10
  /**
   * Address (locality/city/state/pincode): only after phone lookup settles —
   * brand-new number OR existing Normal. Hidden by default & for Verified/B2B.
   */
  const showCustomerAddress =
    !isEdit &&
    canConvertCustomer &&
    phoneReady &&
    customerLookupDone &&
    !isExistingVerifiedOrB2b

  const contactCustomerType = useMemo(() => {
    // Badge only after phone is known (search Enter / typed) — never default blank form
    if (linkedCustomer?.customerType) {
      return {
        type: String(linkedCustomer.customerType).toUpperCase(),
        code: linkedCustomer.code || '',
        uniqueId: linkedCustomer.uniqueId || '',
      }
    }
    if (!isEdit && canConvertCustomer && phoneReady) {
      return { type: 'UNVERIFIED', code: '', uniqueId: '' }
    }
    return null
  }, [linkedCustomer, isEdit, canConvertCustomer, phoneReady])

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  const travelToastRef = useRef('')

  const isPastTravelMessage = (msg) =>
    Boolean(
      msg &&
        (String(msg).includes('past') ||
          String(msg).includes('ahead of now') ||
          String(msg).includes('Travel date & time'))
    )

  const applyTravelLiveCheck = (nextForm) => {
    if (!travelPolicy.blockPastTravelTime) {
      setErrors((prev) => {
        const n = { ...prev }
        if (isPastTravelMessage(n.travelDate)) delete n.travelDate
        if (isPastTravelMessage(n.travelTime)) delete n.travelTime
        return n
      })
      travelToastRef.current = ''
      return
    }
    const travelTime = `${nextForm.timeHour}:${nextForm.timeMinute} ${nextForm.timePeriod}`
    const travelErr = validateTravelNotTooSoon({
      travelDate: nextForm.travelDate,
      travelTime,
      blockPastTravelTime: travelPolicy.blockPastTravelTime,
      leadTimeBufferMinutes: travelPolicy.leadTimeBufferMinutes,
      timezone: travelPolicy.timezone,
    })
    setErrors((prev) => {
      const n = { ...prev }
      if (travelErr) {
        n.travelDate = travelErr
        n.travelTime = travelErr
      } else {
        if (isPastTravelMessage(n.travelDate)) delete n.travelDate
        if (isPastTravelMessage(n.travelTime)) delete n.travelTime
      }
      return n
    })
    if (travelErr) {
      if (travelToastRef.current !== travelErr) {
        travelToastRef.current = travelErr
        addToast(travelErr, 'warning')
      }
    } else {
      travelToastRef.current = ''
    }
  }

  const setTravel = (key, value) => {
    setForm((f) => {
      let next = { ...f, [key]: value }
      // Date/time order: if combo is already past (e.g. time picked first, then today's date),
      // bump clock to earliest allowed — don't leave user stuck on AM needing manual PM.
      if (
        travelPolicy.blockPastTravelTime &&
        next.travelDate &&
        isTravelDateTimeTooSoon({
          travelDate: next.travelDate,
          timeHour: next.timeHour,
          timeMinute: next.timeMinute,
          timePeriod: next.timePeriod,
          blockPastTravelTime: travelPolicy.blockPastTravelTime,
          leadTimeBufferMinutes: travelPolicy.leadTimeBufferMinutes,
          timezone: travelPolicy.timezone,
        })
      ) {
        next = {
          ...next,
          ...minAllowedTravelTimeParts(
            travelPolicy.timezone,
            travelPolicy.leadTimeBufferMinutes
          ),
        }
        queueMicrotask(() =>
          addToast('Travel time updated to the next available slot', 'info')
        )
      }
      queueMicrotask(() => applyTravelLiveCheck(next))
      return next
    })
  }

  const nowParts = useMemo(
    () => nowPartsInTimeZone(travelPolicy.timezone),
    // recompute when date/time fields change so option disabled state stays fresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [travelPolicy.timezone, form.travelDate, form.timeHour, form.timeMinute, form.timePeriod]
  )

  const isTodayTravel =
    travelPolicy.blockPastTravelTime &&
    form.travelDate &&
    form.travelDate === nowParts.date

  const isTimeOptionDisabled = (hour, minute, period) => {
    if (!isTodayTravel) return false
    return isTravelDateTimeTooSoon({
      travelDate: form.travelDate,
      timeHour: hour,
      timeMinute: minute,
      timePeriod: period,
      blockPastTravelTime: travelPolicy.blockPastTravelTime,
      leadTimeBufferMinutes: travelPolicy.leadTimeBufferMinutes,
      timezone: travelPolicy.timezone,
    })
  }

  const isPeriodDisabled = (period) => {
    if (!isTodayTravel) return false
    // Disable AM/PM only if every hour:minute in that period is already too soon
    for (const h of HOURS) {
      for (const m of ['00', '30']) {
        if (
          !isTravelDateTimeTooSoon({
            travelDate: form.travelDate,
            timeHour: h,
            timeMinute: m,
            timePeriod: period,
            blockPastTravelTime: travelPolicy.blockPastTravelTime,
            leadTimeBufferMinutes: travelPolicy.leadTimeBufferMinutes,
            timezone: travelPolicy.timezone,
          })
        ) {
          return false
        }
      }
    }
    return true
  }

  const estimatedFare = useMemo(() => {
    const extras =
      (Number(form.tollCharges) || 0) +
      (Number(form.parkingCharges) || 0) +
      sumOtherChargeItems(form.otherChargeItems)
    if (!hasTripPrice && extras <= 0) return 0
    return calcQuotationTotals({
      baseFare: Number(form.tripPrice) || 0,
      gstPercent: form.gstPercent === '' ? 0 : Number(form.gstPercent) || 0,
      additionalCharges: extras,
    }).grandTotal
  }, [
    form.tripPrice,
    form.gstPercent,
    form.tollCharges,
    form.parkingCharges,
    form.otherCharges,
    form.otherChargeItems,
    hasTripPrice,
  ])

  const splitShares = useMemo(() => {
    if (!(estimatedFare > 0) || payConfig.paymentMode !== 'BOTH') {
      return { companyShare: 0, driverShare: 0, companyNow: 0 }
    }
    const companyShare =
      Math.round(((estimatedFare * (Number(payConfig.companyPercent) || 0)) / 100) * 100) / 100
    const driverShare =
      Math.round(((estimatedFare * (Number(payConfig.driverPercent) || 0)) / 100) * 100) / 100
    return { companyShare, driverShare, companyNow: companyShare }
  }, [estimatedFare, payConfig])

  const requiredAdvancePreview = useMemo(() => {
    if (!(estimatedFare > 0)) return 0
    if (payConfig.paymentMode === 'BOTH') return splitShares.companyNow
    if (payConfig.collectionType === 'HALF') {
      return (
        Math.round(
          ((estimatedFare * (Number(payConfig.advancePercent) || 50)) / 100) * 100
        ) / 100
      )
    }
    return estimatedFare
  }, [estimatedFare, payConfig, splitShares])

  useEffect(() => {
    if (isEdit) return
    setPayForm((f) => ({
      ...f,
      amount: requiredAdvancePreview > 0 ? String(requiredAdvancePreview) : '',
      paidTo: payConfig.paymentMode === 'DRIVER' ? 'DRIVER' : 'COMPANY',
    }))
  }, [isEdit, requiredAdvancePreview, payConfig.paymentMode])

  useEffect(() => {
    if (isEdit) return
    getRazorpayStatus('led_new')
      .then((j) => setRazorpayReady(Boolean(j.data?.configured)))
      .catch(() => setRazorpayReady(false))
  }, [isEdit])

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

  useEffect(() => {
    listZones({
      limit: 100,
      page: 1,
      status: 'ACTIVE',
      employeeId: isSuperAdmin ? undefined : myId,
    })
      .then((json) => setZones(Array.isArray(json.data) ? json.data : []))
      .catch(() => setZones([]))
      .finally(() => setZonesLoaded(true))
  }, [isSuperAdmin, myId])

  const zoneRequired = !isSuperAdmin && zones.length > 0
  const zoneOptions =
    isEdit && existingZone && !zones.some((z) => String(z._id) === String(existingZone._id))
      ? [existingZone, ...zones]
      : zones

  // New / repeat leads: drop unavailable zones and preselect a staff member's only zone
  useEffect(() => {
    if (isEdit || !zonesLoaded) return
    setForm((f) => {
      const valid = zones.some((z) => String(z._id) === String(f.zone))
      if (valid) return f
      const next = zoneRequired && zones.length === 1 ? String(zones[0]._id) : ''
      return next === f.zone ? f : { ...f, zone: next }
    })
  }, [isEdit, zonesLoaded, zones, zoneRequired, form.zone])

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
        setExistingZone(l.zone?.name ? { _id: l.zone.id || l.zone._id, name: l.zone.name } : null)
        setForm(leadToForm(l))
        if (l.convertedCustomer?.customerType || l.convertedCustomer?.code) {
          setLinkedCustomer({
            customerType: l.convertedCustomer.customerType || 'UNVERIFIED',
            code: l.convertedCustomer.code || '',
            uniqueId: l.convertedCustomer.uniqueId || '',
            name: l.convertedCustomer.name || l.name || '',
          })
        } else {
          setLinkedCustomer(null)
        }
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
        setForm({ ...leadToForm(l), bookingReference: '' })
        setRepeatSourceLabel(l.uniqueId || l.code || repeatFrom)
        if (l.convertedCustomer?.customerType || l.convertedCustomer?.code) {
          setLinkedCustomer({
            customerType: l.convertedCustomer.customerType || 'UNVERIFIED',
            code: l.convertedCustomer.code || '',
            uniqueId: l.convertedCustomer.uniqueId || '',
            name: l.convertedCustomer.name || l.name || '',
          })
        }
        addToast(
          `Repeat trip from ${l.uniqueId || 'lead'} — update pickup / date / time as needed`,
          'success',
          { toast: true }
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

  // Resolve existing customer by phone — badge + autofill; address only for Normal/new
  useEffect(() => {
    if (isEdit) return
    const phone = onlyDigits(form.phone, 10)
    if (phone.length !== 10) {
      setLinkedCustomer(null)
      setCustomerLookupDone(false)
      autofilledPhoneRef.current = ''
      return
    }
    setCustomerLookupDone(false)
    if (customerLookupTimer.current) clearTimeout(customerLookupTimer.current)
    customerLookupTimer.current = setTimeout(async () => {
      try {
        const json = await listCustomers({
          search: phone,
          limit: 10,
          page: 1,
          contactOnly: true,
        })
        const rows = Array.isArray(json.data) ? json.data : []
        const match =
          rows.find((c) => onlyDigits(c.phone, 10) === phone) ||
          rows.find((c) => onlyDigits(c.altPhone, 10) === phone) ||
          null
        if (match) {
          setLinkedCustomer({
            customerType: match.customerType || 'UNVERIFIED',
            code: match.code || '',
            uniqueId: match.uniqueId || '',
            name: match.name || '',
          })
          if (autofilledPhoneRef.current !== phone) {
            autofilledPhoneRef.current = phone
            setForm((f) => ({
              ...f,
              name: match.name || f.name,
              email: match.email || f.email,
              alternatePhone: match.altPhone
                ? onlyDigits(match.altPhone, 10)
                : f.alternatePhone,
            }))
            setCustAddr({
              locality: match.locality || '',
              city: match.city || '',
              state: match.state || '',
              pincode: match.pincode || '',
            })
          }
        } else {
          setLinkedCustomer(null)
          if (autofilledPhoneRef.current && autofilledPhoneRef.current !== phone) {
            autofilledPhoneRef.current = ''
            setCustAddr({ locality: '', city: '', state: '', pincode: '' })
          } else if (!autofilledPhoneRef.current) {
            /* keep user-typed address for brand-new number */
          } else {
            autofilledPhoneRef.current = ''
          }
        }
      } catch {
        setLinkedCustomer(null)
      } finally {
        setCustomerLookupDone(true)
      }
    }, 350)
    return () => {
      if (customerLookupTimer.current) clearTimeout(customerLookupTimer.current)
    }
  }, [form.phone, isEdit])

  /** Customer search pick: Contact only — no trip fields. */
  const applyContactFromCustomer = (c) => {
    if (!c) return
    const phone = onlyDigits(c.phone || '', 10)
    const alt = onlyDigits(c.altPhone || '', 10)
    autofilledPhoneRef.current = phone || autofilledPhoneRef.current
    setForm((f) => ({
      ...f,
      name: c.name || f.name,
      phone: phone || f.phone,
      alternatePhone: alt || f.alternatePhone,
      email: c.email || f.email,
    }))
    setLinkedCustomer({
      customerType: c.customerType || 'UNVERIFIED',
      code: c.code || '',
      uniqueId: c.uniqueId || '',
      name: c.name || '',
    })
    setCustAddr({
      locality: c.locality || '',
      city: c.city || '',
      state: c.state || '',
      pincode: c.pincode || '',
    })
    setCustomerLookupDone(true)
    setRepeatResults([])
    setRepeatSearch('')
    setRepeatSourceLabel(c.uniqueId || c.code || '')
    if (String(window.location.pathname).includes('/leads/new')) {
      navigate('/leads/new', { replace: true })
    }
    addToast(
      `${customerTypeLabel(c.customerType || 'UNVERIFIED')} contact filled — enter trip details`,
      'success',
      { toast: true }
    )
  }

  /** Enter on search: fill Contact phone (new lead stays open); existing customer autofills via phone lookup */
  const applySearchAsNewLeadPhone = async () => {
    const q = repeatSearch.trim()
    const digits = onlyDigits(q, 10)
    if (digits.length !== 10) {
      if (repeatResults.length === 1) {
        applyContactFromCustomer(repeatResults[0])
        return
      }
      if (repeatResults.length > 1) {
        addToast('Pick a customer from the list, or enter a 10-digit phone', 'warning')
        return
      }
      addToast('Enter a 10-digit phone to fill Contact', 'warning')
      return
    }

    setRepeatBusy(true)
    try {
      // Prefer customer match for name/type; always stay on new lead (no full trip prefill)
      const json = await listCustomers({
        search: digits,
        limit: 10,
        page: 1,
        contactOnly: true,
      })
      const rows = Array.isArray(json.data) ? json.data : []
      const match =
        rows.find((c) => onlyDigits(c.phone, 10) === digits) ||
        rows.find((c) => onlyDigits(c.altPhone, 10) === digits) ||
        null

      if (match) {
        applyContactFromCustomer(match)
        return
      }

      autofilledPhoneRef.current = digits
      setForm((f) => ({ ...f, phone: digits }))
      setLinkedCustomer(null)
      setCustAddr({ locality: '', city: '', state: '', pincode: '' })
      setCustomerLookupDone(true)
      setRepeatResults([])
      setRepeatSearch('')
      setRepeatSourceLabel('')
      if (String(window.location.pathname).includes('/leads/new')) {
        navigate('/leads/new', { replace: true })
      }
      addToast('New number — phone filled; continue new lead', 'success', { toast: true })
    } catch (err) {
      // Still fill phone so Contact lookup / typing flow works
      setForm((f) => ({ ...f, phone: digits }))
      setCustomerLookupDone(false)
      setRepeatResults([])
      setRepeatSearch('')
      addToast(err.message || 'Phone filled', 'warning')
    } finally {
      setRepeatBusy(false)
    }
  }

  const searchReqId = useRef(0)
  useEffect(() => {
    if (isEdit) return
    const q = repeatSearch.trim()
    if (searchTimer.current) clearTimeout(searchTimer.current)
    if (q.length < 2) {
      setRepeatResults([])
      setRepeatBusy(false)
      return
    }
    // Debounce customer search — contact only
    searchTimer.current = setTimeout(async () => {
      const reqId = ++searchReqId.current
      setRepeatBusy(true)
      try {
        const json = await listCustomers({
          search: q,
          limit: 20,
          page: 1,
          contactOnly: true,
        })
        if (reqId !== searchReqId.current) return
        const rows = Array.isArray(json.data) ? json.data : []
        rows.sort((a, b) => {
          const rank = (r) => {
            const t = String(r.customerType || '').toUpperCase()
            if (t === 'VERIFIED') return 0
            if (t === 'B2B') return 1
            return 2
          }
          return rank(a) - rank(b)
        })
        setRepeatResults(rows)
      } catch {
        if (reqId !== searchReqId.current) return
        setRepeatResults([])
      } finally {
        if (reqId === searchReqId.current) setRepeatBusy(false)
      }
    }, 450)
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
    }
  }, [repeatSearch, isEdit])

  const validate = () => {
    const e = {}
    if (!form.name.trim()) e.name = 'Required'
    if (onlyDigits(form.phone, 10).length !== 10) e.phone = '10-digit phone required'
    if (form.alternatePhone && onlyDigits(form.alternatePhone, 10).length !== 10) {
      e.alternatePhone = '10-digit phone required'
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      e.email = 'Invalid email'
    }
    if (!form.tripType) e.tripType = 'Select trip type'
    if (!form.pickupLocation.trim()) e.pickupLocation = 'Required'
    if (!form.dropLocation.trim()) e.dropLocation = 'Required'
    if (zoneRequired && !form.zone) e.zone = 'Select zone'
    if (form.passengers !== '' && Number(form.passengers) < 1) e.passengers = 'Must be ≥ 1'
    if (!form.travelDate) e.travelDate = 'Required'
    if (needsEndDate) {
      if (!form.travelEndDate) e.travelEndDate = 'Required for this trip type'
      else if (form.travelDate && form.travelEndDate < form.travelDate) {
        e.travelEndDate = 'Cannot be before travel date'
      }
    }
    if (!form.leadSource) e.leadSource = 'Required'
    if (form.tripPrice !== '' && Number(form.tripPrice) < 0) e.tripPrice = 'Must be ≥ 0'
    if (form.gstPercent !== '' && Number(form.gstPercent) < 0) e.gstPercent = 'Must be ≥ 0'
    if (form.tollCharges !== '' && Number(form.tollCharges) < 0) e.tollCharges = 'Must be ≥ 0'
    if (form.parkingCharges !== '' && Number(form.parkingCharges) < 0) {
      e.parkingCharges = 'Must be ≥ 0'
    }
    if (
      (form.otherChargeItems || []).some((row) => row.amount !== '' && Number(row.amount) < 0)
    ) {
      e.otherCharges = 'Must be ≥ 0'
    }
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

  const optionalMoney = (v) => (v === '' ? null : Number(v))

  const buildLeadBody = () => ({
    name: form.name.trim(),
    phone: onlyDigits(form.phone, 10),
    alternatePhone: form.alternatePhone ? onlyDigits(form.alternatePhone, 10) : '',
    email: form.email.trim(),
    tripType: form.tripType,
    vehicleCategory: form.vehicleCategory || null,
    tripPrice: optionalMoney(form.tripPrice),
    gstPercent: optionalMoney(form.gstPercent),
    tollCharges: optionalMoney(form.tollCharges),
    parkingCharges: optionalMoney(form.parkingCharges),
    otherCharges: (() => {
      const items = otherChargeItemsPayload(form.otherChargeItems)
      return items.length ? sumOtherChargeItems(items) : null
    })(),
    otherChargeItems: otherChargeItemsPayload(form.otherChargeItems),
    pickupLocation: form.pickupLocation.trim(),
    dropLocation: form.dropLocation.trim(),
    zone: form.zone || null,
    stoppages: stoppagesPayload(form.stoppages),
    passengers: optionalMoney(form.passengers),
    luggage: optionalMoney(form.luggage),
    bookingReference: form.bookingReference.trim(),
    travelDate: form.travelDate,
    travelEndDate: needsEndDate ? form.travelEndDate : null,
    totalDays: calcTotalDays(
      form.travelDate,
      needsEndDate ? form.travelEndDate : null,
      1
    ),
    travelTime: `${form.timeHour}:${form.timeMinute} ${form.timePeriod}`,
    leadSource: form.leadSource,
    remark: form.remark.trim(),
  })

  const extraChargesTotal = () =>
    (Number(form.tollCharges) || 0) +
    (Number(form.parkingCharges) || 0) +
    sumOtherChargeItems(otherChargeItemsPayload(form.otherChargeItems))

  const finishCreate = () => {
    if (repeatParam) navigate('/leads/new', { replace: true })
    resetForm()
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    if (!isEdit) {
      await handleCreateLead()
      return
    }
    if (!validate()) return
    setSaving(true)
    setSavingMode('lead')
    try {
      const body = buildLeadBody()
      const json = await updateLead(code, body)
      const zoneName = json.data?.zone?.name
      addToast(
        zoneName ? `Lead updated · zone ${zoneName}` : 'Lead updated',
        'success'
      )
      resetForm()
    } catch (err) {
      addToast(err.message || 'Save failed', 'error')
    } finally {
      setSaving(false)
      setSavingMode('')
    }
  }

  const paymentPayload = () => {
    if (!(estimatedFare > 0)) return {}
    const payload = {
      paymentTotalAmount: estimatedFare,
      paymentConfig: {
        paymentMode: payConfig.paymentMode,
        collectionType: payConfig.collectionType,
        advancePercent: payConfig.advancePercent,
        companyPercent: payConfig.companyPercent,
        driverPercent: payConfig.driverPercent,
      },
    }
    const amt = Number(payForm.amount) || 0
    if (amt > 0 && payForm.paymentMethod !== 'RAZORPAY') {
      payload.initialPayment = {
        amount: amt,
        paidTo: payConfig.paymentMode === 'DRIVER' ? 'DRIVER' : 'COMPANY',
        paymentMethod: payForm.paymentMethod,
        transactionReference: payForm.transactionReference.trim(),
        notes: 'Payment at lead create',
      }
    }
    return payload
  }

  const maybeCreateCustomer = async (leadCode) => {
    if (!canConvertCustomer || !leadCode || isEdit) return null
    const type = linkedType || 'UNVERIFIED'
    const payload = {
      customerType: type === 'VERIFIED' || type === 'B2B' ? type : 'UNVERIFIED',
      altPhone: form.alternatePhone.trim()
        ? onlyDigits(form.alternatePhone, 10)
        : '',
    }
    if (showCustomerAddress) {
      if (custAddr.pincode.trim() && onlyDigits(custAddr.pincode, 6).length !== 6) {
        throw new Error('Customer pincode must be 6 digits')
      }
      payload.locality = custAddr.locality.trim()
      payload.city = custAddr.city.trim()
      payload.state = custAddr.state.trim()
      payload.pincode = custAddr.pincode.trim()
        ? onlyDigits(custAddr.pincode, 6)
        : ''
    }
    const json = await convertLead(leadCode, payload)
    return json?.data || null
  }

  const afterLeadCreated = async (leadCode, leadJson) => {
    const email = form.email.trim()
    // Trip price → create quotation + mark SENT (no real email/WA/SMS)
    const shouldQuote = hasTripPrice
    const paidNote = !isConfirmLead
      ? ''
      : leadJson?.initialPayment?.amount
        ? ` · payment ${formatCurrency(leadJson.initialPayment.amount)} recorded`
        : estimatedFare > 0
          ? ' · payment plan saved'
          : ''
    const zoneNote = leadJson?.data?.zone?.name
      ? ` · zone ${leadJson.data.zone.name}`
      : ''

    let customerNote = ''
    try {
      const customer = await maybeCreateCustomer(leadCode)
      if (customer) {
        customerNote =
          ` · customer ${customer.uniqueId || ''} (${customerTypeLabel(customer.customerType || 'UNVERIFIED')})`.replace(
            '  ',
            ' '
          )
      }
    } catch (cerr) {
      addToast(
        cerr.message
          ? `Lead saved, but customer create failed: ${cerr.message}`
          : 'Lead saved, but customer create failed',
        'warning',
        { dialog: true }
      )
    }

    if (shouldQuote) {
      const extras = extraChargesTotal()
      const quoteJson = await createQuotation(leadCode, {
        baseFare: Number(form.tripPrice),
        gstPercent: form.gstPercent === '' ? 0 : Number(form.gstPercent) || 0,
        tollCharges: Number(form.tollCharges) || 0,
        parkingCharges: Number(form.parkingCharges) || 0,
        otherCharges: sumOtherChargeItems(otherChargeItemsPayload(form.otherChargeItems)),
        otherChargeItems: otherChargeItemsPayload(form.otherChargeItems),
        additionalCharges: extras,
        vehicleCategory: form.vehicleCategory || undefined,
        customerEmail: email || undefined,
        specialNotes: form.remark.trim(),
        travelDate: form.travelDate || undefined,
        travelEndDate: form.travelEndDate || null,
        totalDays: Number(form.totalDays) || undefined,
      })
      const quotationId = quoteJson.data?.id || quoteJson.data?._id
      if (!quotationId) throw new Error('Quotation created but id missing')

      const sendJson = await sendQuotation(leadCode, quotationId, {
        markAsSent: true,
        skipDelivery: true,
      })

      if (!sendJson?.data?.anySuccess) {
        throw new Error(sendJson?.message || 'Could not mark quotation as sent')
      }

      addToast(
        `Lead created · quotation marked as sent${zoneNote}${paidNote}${customerNote}`,
        'success'
      )
      finishCreate()
      return
    }

    addToast(
      `${repeatSourceLabel ? 'Repeat trip lead created' : 'Lead created'}${zoneNote}${paidNote}${customerNote}`,
      'success'
    )
    finishCreate()
  }

  /**
   * Create lead always.
   * If trip price present → create quotation and mark SENT (no real email/WA/SMS).
   * Payment block matches booking UI; paying is optional.
   */
  const handleCreateLead = async () => {
    if (isEdit || !canCreateLead) return
    if (!validate()) return
    setSaving(true)
    setSavingMode('lead')
    let leadCode = ''
    try {
      const body = isConfirmLead
        ? { ...buildLeadBody(), ...paymentPayload() }
        : buildLeadBody()
      const leadJson = await createLead(body)
      leadCode = leadJson.data?.code || ''
      if (!leadCode) throw new Error('Lead created but code missing')
      await afterLeadCreated(leadCode, leadJson)
    } catch (err) {
      if (leadCode) {
        addToast(
          err.message
            ? `Lead saved, but quotation/email failed: ${err.message}`
            : 'Lead saved, but quotation/email failed — open lead to retry',
          'warning',
          { dialog: true }
        )
        finishCreate()
      } else {
        addToast(err.message || 'Create lead failed', 'error')
      }
    } finally {
      setSaving(false)
      setSavingMode('')
    }
  }

  /** Skip gateway: create → quote → accept → final trip → payment config → confirm → Unassigned. */
  const handleConfirmSkipPayment = async () => {
    if (isEdit || !canCreateLead) return
    if (!validate()) return
    if (!(estimatedFare > 0) || !hasTripPrice) {
      addToast('Set trip price to confirm booking', 'warning')
      return
    }
    setPayBusy(true)
    let leadCode = ''
    try {
      const body = { ...buildLeadBody(), ...paymentPayload() }
      const leadJson = await createLead(body)
      leadCode = leadJson.data?.code || ''
      if (!leadCode) throw new Error('Lead created but code missing')

      const extras = extraChargesTotal()
      const quoteJson = await createQuotation(leadCode, {
        baseFare: Number(form.tripPrice),
        gstPercent: form.gstPercent === '' ? 0 : Number(form.gstPercent) || 0,
        tollCharges: Number(form.tollCharges) || 0,
        parkingCharges: Number(form.parkingCharges) || 0,
        otherCharges: sumOtherChargeItems(otherChargeItemsPayload(form.otherChargeItems)),
        otherChargeItems: otherChargeItemsPayload(form.otherChargeItems),
        additionalCharges: extras,
        vehicleCategory: form.vehicleCategory || undefined,
        customerEmail: form.email.trim() || undefined,
        specialNotes: form.remark.trim(),
        travelDate: form.travelDate || undefined,
        travelEndDate: form.travelEndDate || null,
        totalDays: Number(form.totalDays) || undefined,
      })
      const quotationId = quoteJson.data?.id || quoteJson.data?._id
      if (!quotationId) throw new Error('Quotation created but id missing')

      const sendJson = await sendQuotation(leadCode, quotationId, {
        markAsSent: true,
        skipDelivery: true,
      })
      if (!sendJson?.data?.anySuccess) {
        throw new Error(sendJson?.message || 'Could not mark quotation as sent')
      }

      await acceptQuotation(leadCode, quotationId)
      await saveFinalTrip(leadCode, {
        locationsSameAsLead: true,
        travelDate: form.travelDate,
        travelEndDate: needsEndDate ? form.travelEndDate : null,
        pickupTime: `${form.timeHour}:${form.timeMinute} ${form.timePeriod}`,
        travelType: selectedTripType?.name || '',
        vehicleType: form.vehicleCategory || '',
        totalDays: calcTotalDays(
          form.travelDate,
          needsEndDate ? form.travelEndDate : null,
          1
        ),
        specialNotes: form.remark.trim(),
      })
      await configurePayment(leadCode, {
        paymentMode: payConfig.paymentMode,
        collectionType: payConfig.collectionType,
        advancePercent: payConfig.advancePercent,
        companyPercent: payConfig.companyPercent,
        driverPercent: payConfig.driverPercent,
        paymentTotalAmount: estimatedFare,
      })
      const confirmed = await confirmBooking(leadCode)
      if (confirmed?.data?.confirmSms && !confirmed.data.confirmSms.queued) {
        addToast(confirmed.data.confirmSms.reason || 'Confirmation SMS was not queued', 'warning')
      }
      if (confirmed?.data?.confirmWhatsApp && !confirmed.data.confirmWhatsApp.queued) {
        addToast(confirmed.data.confirmWhatsApp.reason || 'Confirmation WhatsApp was not queued', 'warning')
      }

      let customerNote = ''
      try {
        const customer = await maybeCreateCustomer(leadCode)
        if (customer) {
          customerNote =
            ` · customer ${customer.uniqueId || ''} (${customerTypeLabel(customer.customerType || 'UNVERIFIED')})`.replace(
              '  ',
              ' '
            )
        }
      } catch (cerr) {
        addToast(
          cerr.message
            ? `Booking confirmed, but customer create failed: ${cerr.message}`
            : 'Booking confirmed, but customer create failed',
          'warning',
          { dialog: true }
        )
      }

      addToast(
        `Lead confirmed · moved to Unassigned${confirmed?.data?.confirmSms?.queued ? ' · SMS queued' : ''}${confirmed?.data?.confirmWhatsApp?.queued ? ' · WhatsApp queued' : ''}${customerNote}`,
        'success'
      )
      finishCreate()
    } catch (err) {
      if (leadCode) {
        addToast(
          `Lead created — confirm failed${err.message ? `: ${err.message}` : ''}. Open the lead to finish.`,
          'warning',
          { dialog: true }
        )
        finishCreate()
      } else {
        addToast(err.message || 'Create / confirm failed', 'error')
      }
    } finally {
      setPayBusy(false)
    }
  }

  const handlePayWithRazorpay = async () => {
    if (SKIP_RAZORPAY) {
      await handleConfirmSkipPayment()
      return
    }
    if (isEdit || !canCreateLead) return
    if (!validate()) return
    if (!(estimatedFare > 0) || !(Number(payForm.amount) > 0)) {
      addToast('Set trip price so amount can be calculated', 'warning')
      return
    }
    setPayBusy(true)
    let leadCode = ''
    try {
      const body = { ...buildLeadBody(), ...paymentPayload() }
      const leadJson = await createLead(body)
      leadCode = leadJson.data?.code || ''
      if (!leadCode) throw new Error('Lead created but code missing')

      let quoteSent = false
      if (hasTripPrice) {
        try {
          const extras = extraChargesTotal()
          const quoteJson = await createQuotation(leadCode, {
            baseFare: Number(form.tripPrice),
            gstPercent: form.gstPercent === '' ? 0 : Number(form.gstPercent) || 0,
            tollCharges: Number(form.tollCharges) || 0,
            parkingCharges: Number(form.parkingCharges) || 0,
            otherCharges: sumOtherChargeItems(otherChargeItemsPayload(form.otherChargeItems)),
            otherChargeItems: otherChargeItemsPayload(form.otherChargeItems),
            additionalCharges: extras,
            vehicleCategory: form.vehicleCategory || undefined,
            customerEmail: form.email.trim() || undefined,
            specialNotes: form.remark.trim(),
            travelDate: form.travelDate || undefined,
            travelEndDate: form.travelEndDate || null,
            totalDays: Number(form.totalDays) || undefined,
          })
          const quotationId = quoteJson.data?.id || quoteJson.data?._id
          if (quotationId) {
            const sendJson = await sendQuotation(leadCode, quotationId, {
              markAsSent: true,
              skipDelivery: true,
            })
            quoteSent = Boolean(sendJson?.data?.anySuccess)
            if (!quoteSent) {
              addToast(
                sendJson?.message ||
                  'Lead created — could not mark quotation sent. Continue payment.',
                'warning'
              )
            }
          }
        } catch (qerr) {
          addToast(
            qerr.message
              ? `Lead created — quotation failed: ${qerr.message}`
              : 'Lead created — quotation failed; continue payment',
            'warning'
          )
        }
      }

      await payWithRazorpay(leadCode, {
        amount: Number(payForm.amount),
        paidTo: payConfig.paymentMode === 'DRIVER' ? 'DRIVER' : 'COMPANY',
        paymentConfig: {
          ...payConfig,
          paymentTotalAmount: estimatedFare,
        },
        paymentTotalAmount: estimatedFare,
      })
      let customerNote = ''
      try {
        const customer = await maybeCreateCustomer(leadCode)
        if (customer) {
          customerNote =
            ` · customer ${customer.uniqueId || ''} (${customerTypeLabel(customer.customerType || 'UNVERIFIED')})`.replace(
              '  ',
              ' '
            )
        }
      } catch (cerr) {
        addToast(
          cerr.message
            ? `Payment ok, but customer create failed: ${cerr.message}`
            : 'Payment ok, but customer create failed',
          'warning',
          { dialog: true }
        )
      }
      addToast(
        `Lead created · Razorpay payment successful${quoteSent ? ' · quotation marked sent' : ''}${customerNote}`,
        'success'
      )
      finishCreate()
    } catch (err) {
      if (err.message === 'Razorpay checkout closed') {
        if (leadCode) {
          addToast('Lead created — Razorpay closed without payment', 'warning', { dialog: true })
          finishCreate()
        }
      } else if (leadCode) {
        addToast(`Lead created — ${err.message || 'payment failed'}`, 'warning', { dialog: true })
        finishCreate()
      } else {
        addToast(err.message || 'Create / Razorpay failed', 'error')
      }
    } finally {
      setPayBusy(false)
    }
  }

  const preparePaymentQrLead = async () => {
    if (qrLeadCode) return qrLeadCode
    if (isEdit || !canCreateLead) throw new Error('Cannot create lead')
    if (!validate()) throw new Error('Fix the lead form first')
    if (!(estimatedFare > 0) || !hasTripPrice) {
      throw new Error('Set trip price before sending payment QR')
    }
    const body = { ...buildLeadBody(), ...paymentPayload() }
    const leadJson = await createLead(body)
    const leadCode = leadJson.data?.code || ''
    if (!leadCode) throw new Error('Lead created but code missing')

    const extras = extraChargesTotal()
    const quoteJson = await createQuotation(leadCode, {
      baseFare: Number(form.tripPrice),
      gstPercent: form.gstPercent === '' ? 0 : Number(form.gstPercent) || 0,
      tollCharges: Number(form.tollCharges) || 0,
      parkingCharges: Number(form.parkingCharges) || 0,
      otherCharges: sumOtherChargeItems(otherChargeItemsPayload(form.otherChargeItems)),
      otherChargeItems: otherChargeItemsPayload(form.otherChargeItems),
      additionalCharges: extras,
      vehicleCategory: form.vehicleCategory || undefined,
      customerEmail: form.email.trim() || undefined,
      specialNotes: form.remark.trim(),
      travelDate: form.travelDate || undefined,
      travelEndDate: form.travelEndDate || null,
      totalDays: Number(form.totalDays) || undefined,
    })
    const quotationId = quoteJson.data?.id || quoteJson.data?._id
    if (!quotationId) throw new Error('Quotation created but id missing')
    await sendQuotation(leadCode, quotationId, {
      markAsSent: true,
      skipDelivery: true,
    })
    await acceptQuotation(leadCode, quotationId)
    await saveFinalTrip(leadCode, {
      locationsSameAsLead: true,
      travelDate: form.travelDate,
      travelEndDate: needsEndDate ? form.travelEndDate : null,
      pickupTime: `${form.timeHour}:${form.timeMinute} ${form.timePeriod}`,
      travelType: selectedTripType?.name || '',
      vehicleType: form.vehicleCategory || '',
      totalDays: calcTotalDays(
        form.travelDate,
        needsEndDate ? form.travelEndDate : null,
        1
      ),
      specialNotes: form.remark.trim(),
    })
    await configurePayment(leadCode, {
      paymentMode: payConfig.paymentMode,
      collectionType: payConfig.collectionType,
      advancePercent: payConfig.advancePercent,
      companyPercent: payConfig.companyPercent,
      driverPercent: payConfig.driverPercent,
      paymentTotalAmount: estimatedFare,
    })
    setQrLeadCode(leadCode)
    return leadCode
  }

  const confirmAfterQrPayment = async () => {
    if (!qrLeadCode) {
      addToast('Send payment QR first', 'warning')
      return
    }
    if (qrPayStatus !== 'PAID') {
      addToast('Wait until payment status is Paid, then confirm', 'warning')
      return
    }
    setPayBusy(true)
    try {
      const confirmed = await confirmBooking(qrLeadCode)
      try {
        await maybeCreateCustomer(qrLeadCode)
      } catch (cerr) {
        addToast(
          cerr.message
            ? `Booking confirmed, but customer create failed: ${cerr.message}`
            : 'Booking confirmed, but customer create failed',
          'warning',
          { dialog: true }
        )
      }
      if (confirmed?.data?.confirmSms && !confirmed.data.confirmSms.queued) {
        addToast(confirmed.data.confirmSms.reason || 'Confirmation SMS was not queued', 'warning')
      }
      if (confirmed?.data?.confirmWhatsApp && !confirmed.data.confirmWhatsApp.queued) {
        addToast(confirmed.data.confirmWhatsApp.reason || 'Confirmation WhatsApp was not queued', 'warning')
      }
      addToast(
        [
          'Booking confirmed — moved to Unassigned',
          confirmed?.data?.confirmSms?.queued ? 'SMS queued' : '',
          confirmed?.data?.confirmWhatsApp?.queued ? 'WhatsApp queued' : '',
        ]
          .filter(Boolean)
          .join(', '),
        'success'
      )
      finishCreate()
    } catch (err) {
      addToast(err.message || 'Confirm booking failed', 'error')
    } finally {
      setPayBusy(false)
    }
  }


  if (loading) {
    return <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
  }

  const cancelButton = (
    <button
      type="button"
      className="btn btn-secondary justify-center"
      disabled={saving || payBusy}
      onClick={() => navigate(-1)}
    >
      Cancel
    </button>
  )

  return (
    <div>
      <PageHeader
        title={isEdit ? 'Edit Lead' : 'Add Lead'}
        subtitle={
          isEdit
            ? 'Update enquiry details.'
            : 'Choose Inquiry or Confirm. Trip price still creates the quotation. Payment shows only for Confirm.'
        }
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>
            <ArrowLeft size={14} /> Back
          </button>
        }
      />

      <form
        onSubmit={handleSubmit}
        className={`w-full mx-auto ${
          isEdit || !isConfirmLead
            ? 'max-w-6xl'
            : 'grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start'
        }`}
        noValidate
      >
        <div className="@container min-w-0 space-y-4">
          {!isEdit ? (
            <div className="card p-4 space-y-2">
              <p className="text-[13px] font-semibold">Lead type</p>
              <div className="flex flex-wrap gap-2">
                {[
                  ['INQUIRY', 'Inquiry'],
                  ['CONFIRM', 'Confirm'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`btn btn-sm ${leadKind === value ? 'btn-primary' : 'btn-secondary'}`}
                    disabled={saving || payBusy || Boolean(qrLeadCode)}
                    onClick={() => setLeadKind(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-[12px] text-text-secondary">
                {isConfirmLead
                  ? 'Confirm keeps the payment options and booking flow. Quotation is still created.'
                  : 'Inquiry hides payment. Lead is created and quotation still goes.'}
              </p>
            </div>
          ) : null}
          <div
            className={`card p-4 relative grid gap-4 ${
              isEdit ? 'grid-cols-1 @md:grid-cols-2' : 'grid-cols-1 @xl:grid-cols-[minmax(0,1fr)_220px] @xl:items-end @3xl:grid-cols-[minmax(0,1fr)_280px]'
            }`}
          >
            {!isEdit ? (
              <div className="min-w-0 space-y-2">
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <RotateCcw size={14} className="text-primary" />
                  Find existing contact
                </div>
                <p className="text-[12px] text-text-secondary">
                  Search customers by phone / name / ID — only Contact fills (trip stays empty).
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
                      onChange={(e) => {
                        const raw = e.target.value
                        const noSpace = raw.replace(/[\s+-]/g, '')
                        if (noSpace === '' || /^\d+$/.test(noSpace)) {
                          setRepeatSearch(onlyDigits(raw, 10))
                          return
                        }
                        setRepeatSearch(raw.slice(0, 80))
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return
                        e.preventDefault()
                        e.stopPropagation()
                        if (!saving) applySearchAsNewLeadPhone()
                      }}
                      placeholder="Phone + Enter, or search customer…"
                      inputMode="search"
                      maxLength={80}
                      disabled={saving}
                    />
                  </div>
                  {repeatResults.length > 0 ? (
                    <ul className="absolute z-20 mt-1 w-full rounded-lg border border-border bg-white shadow-md max-h-56 overflow-auto">
                      {repeatResults.map((r) => {
                        const ctype = String(r.customerType || 'UNVERIFIED').toUpperCase()
                        return (
                          <li key={r.code || r.uniqueId || r.phone}>
                            <button
                              type="button"
                              className="w-full text-left px-3 py-2 text-[12px] hover:bg-surface-muted"
                              onClick={() => applyContactFromCustomer(r)}
                            >
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-primary">{r.uniqueId || '—'}</span>
                                <span className="text-text-secondary">·</span>
                                <span>{r.name}</span>
                                <span className="text-text-secondary">·</span>
                                <span>{r.phone}</span>
                                <CustomerTypeBadge
                                  type={ctype}
                                  label={customerTypeLabel(ctype)}
                                  size="xs"
                                />
                              </span>
                              {r.email ? (
                                <span className="block text-[11px] text-text-secondary truncate mt-0.5">
                                  {r.email}
                                </span>
                              ) : null}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  ) : null}
                </div>
                {repeatSourceLabel ? (
                  <p className="text-[12px] text-emerald-700">
                    Contact from <strong>{repeatSourceLabel}</strong> — enter trip details below.
                  </p>
                ) : null}
              </div>
            ) : null}
            <FormField
              label={zoneRequired ? 'Zone' : 'Zone (optional)'}
              required={zoneRequired}
              error={errors.zone}
              className="min-w-0"
            >
              <select
                className="form-input"
                value={form.zone}
                onChange={(e) => set('zone', e.target.value)}
                disabled={saving}
              >
                <option value="">Select zone</option>
                {zoneOptions.map((z) => (
                  <option key={z._id} value={z._id}>
                    {z.name}
                  </option>
                ))}
              </select>
              {zonesLoaded && !zoneOptions.length ? (
                <p className="text-[11px] text-text-secondary mt-1">
                  {isSuperAdmin ? (
                    <>
                      No zones yet.{' '}
                      <Link to="/zones" className="text-primary">
                        Add one
                      </Link>
                    </>
                  ) : (
                    'No zone assigned to you.'
                  )}
                </p>
              ) : null}
            </FormField>
          </div>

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

          <FormSection
            title="Contact"
            columns={1}
            aside={
              contactCustomerType ? (
                <CustomerTypeBadge
                  type={contactCustomerType.type}
                  to={
                    contactCustomerType.code
                      ? `/customers/${contactCustomerType.code}`
                      : undefined
                  }
                  title={
                    contactCustomerType.uniqueId
                      ? `${customerTypeLabel(contactCustomerType.type)} · ${contactCustomerType.uniqueId}`
                      : customerTypeLabel(contactCustomerType.type)
                  }
                />
              ) : null
            }
          >
            <div className="grid grid-cols-1 @md:grid-cols-2 @2xl:grid-cols-3 gap-4">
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
              <FormField label="Alternate phone" helper="Optional" error={errors.alternatePhone}>
                <input
                  className="form-input"
                  value={form.alternatePhone}
                  onChange={(e) => set('alternatePhone', onlyDigits(e.target.value, 10))}
                  placeholder="Optional 10-digit"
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
              <FormField label="Booking reference" helper="Optional">
                <input
                  className="form-input"
                  value={form.bookingReference}
                  onChange={(e) => set('bookingReference', e.target.value)}
                  placeholder="Reference / PNR / order ID"
                  disabled={saving}
                />
              </FormField>
              {showCustomerAddress ? (
                <>
                  <FormField label="Locality" helper="Area / colony">
                    <input
                      className="form-input"
                      value={custAddr.locality}
                      onChange={(e) => setCust('locality', e.target.value)}
                      placeholder="Locality"
                      disabled={saving || payBusy}
                    />
                  </FormField>
                  <FormField label="City">
                    <input
                      className="form-input"
                      value={custAddr.city}
                      onChange={(e) => setCust('city', e.target.value)}
                      placeholder="City"
                      disabled={saving || payBusy}
                    />
                  </FormField>
                  <FormField label="State">
                    <input
                      className="form-input"
                      value={custAddr.state}
                      onChange={(e) => setCust('state', e.target.value)}
                      placeholder="State"
                      disabled={saving || payBusy}
                    />
                  </FormField>
                  <FormField label="Pincode">
                    <input
                      className="form-input"
                      value={custAddr.pincode}
                      onChange={(e) => setCust('pincode', onlyDigits(e.target.value, 6))}
                      placeholder="6-digit"
                      inputMode="numeric"
                      maxLength={6}
                      disabled={saving || payBusy}
                    />
                  </FormField>
                </>
              ) : null}
            </div>
          </FormSection>

          <FormSection
            title="Trip"
            grid="grid-cols-1 @md:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-4"
          >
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
            <FormField label="Stoppages" helper="Optional stops between pickup and drop" className="col-span-full">
              <StoppagesEditor
                rows={form.stoppages}
                onChange={(rows) => set('stoppages', rows)}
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
                onChange={(e) => setTravel('travelDate', e.target.value)}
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
                  ? `12-hour · min ${travelPolicy.leadTimeBufferMinutes} min from now · past times disabled for today`
                  : '12-hour · AM/PM'
              }
              error={errors.travelTime}
            >
              <div className="flex flex-nowrap items-center gap-2 min-w-0">
                <select
                  className="form-input !w-[4.25rem] !min-w-[4.25rem] shrink-0"
                  value={form.timeHour}
                  onChange={(e) => setTravel('timeHour', e.target.value)}
                  disabled={saving}
                >
                  {HOURS.map((h) => {
                    const disabled = isTimeOptionDisabled(h, form.timeMinute, form.timePeriod)
                    return (
                      <option key={h} value={h} disabled={disabled}>
                        {h}
                      </option>
                    )
                  })}
                </select>
                <span className="shrink-0 text-text-secondary">:</span>
                <select
                  className="form-input !w-[4.25rem] !min-w-[4.25rem] shrink-0"
                  value={form.timeMinute}
                  onChange={(e) => setTravel('timeMinute', e.target.value)}
                  disabled={saving}
                >
                  {MINUTES.map((m) => {
                    const disabled = isTimeOptionDisabled(form.timeHour, m, form.timePeriod)
                    return (
                      <option key={m} value={m} disabled={disabled}>
                        {m}
                      </option>
                    )
                  })}
                </select>
                <select
                  className="form-input !w-[4.25rem] !min-w-[4.25rem] shrink-0"
                  value={form.timePeriod}
                  onChange={(e) => setTravel('timePeriod', e.target.value)}
                  disabled={saving}
                >
                  {['AM', 'PM'].map((p) => (
                    <option key={p} value={p} disabled={isPeriodDisabled(p)}>
                      {p}
                    </option>
                  ))}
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
            <FormField label="Number of passengers" helper="Optional" error={errors.passengers}>
              <input
                className="form-input"
                inputMode="numeric"
                value={form.passengers}
                onChange={(e) => set('passengers', onlyDigits(e.target.value, 3))}
                placeholder="e.g. 4"
                disabled={saving}
              />
            </FormField>
            <FormField label="Number of luggage" helper="Optional">
              <input
                className="form-input"
                inputMode="numeric"
                value={form.luggage}
                onChange={(e) => set('luggage', onlyDigits(e.target.value, 3))}
                placeholder="e.g. 2"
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
            <FormField label="Trip price" helper="Optional" error={errors.tripPrice}>
              <input
                type="number"
                min="0"
                step="1"
                className="form-input"
                value={form.tripPrice}
                onChange={(e) => set('tripPrice', e.target.value)}
                placeholder="Base fare"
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
            <FormField label="Toll charges" helper="Optional" error={errors.tollCharges}>
              <input
                type="number"
                min="0"
                step="1"
                className="form-input"
                value={form.tollCharges}
                onChange={(e) => set('tollCharges', e.target.value)}
                placeholder="0"
                disabled={saving}
              />
            </FormField>
            <FormField label="Parking charges" helper="Optional" error={errors.parkingCharges}>
              <input
                type="number"
                min="0"
                step="1"
                className="form-input"
                value={form.parkingCharges}
                onChange={(e) => set('parkingCharges', e.target.value)}
                placeholder="0"
                disabled={saving}
              />
            </FormField>
            <div className="col-span-full">
              <FormField label="Other charges" helper="Optional" error={errors.otherCharges}>
                <OtherChargesEditor
                  showTitle={false}
                  gridClass="grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-3"
                  items={form.otherChargeItems}
                  disabled={saving}
                  onChange={(rows) => {
                    const total = sumOtherChargeItems(rows)
                    setForm((f) => ({
                      ...f,
                      otherChargeItems: rows,
                      otherCharges: total > 0 ? String(total) : '',
                    }))
                  }}
                />
              </FormField>
            </div>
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

          {isEdit || !isConfirmLead ? (
            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
              {cancelButton}
              <button type="submit" className="btn btn-primary" disabled={saving || payBusy || (!isEdit && !canCreateLead)}>
                {isEdit
                  ? saving && savingMode === 'lead'
                    ? 'Saving…'
                    : 'Update lead'
                  : saving && savingMode === 'lead'
                    ? 'Creating…'
                    : 'Create lead'}
              </button>
            </div>
          ) : null}
        </div>

        {isConfirmLead ? (
          <aside className="card p-5 space-y-3 min-w-0">
            <h3 className="text-[14px] font-semibold flex items-center gap-2">
              <CreditCard size={15} className="text-primary" /> Payment
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
              <FormField label="Pay to">
                <select
                  className="form-input"
                  value={payConfig.paymentMode}
                  disabled={saving || payBusy}
                  onChange={(e) => {
                    const mode = e.target.value
                    const cp = Number(payConfig.companyPercent) || 50
                    let nextAmount = estimatedFare
                    if (mode === 'BOTH') {
                      nextAmount = Math.round(((estimatedFare * cp) / 100) * 100) / 100
                    } else if (payConfig.collectionType === 'HALF') {
                      nextAmount =
                        Math.round(
                          ((estimatedFare * (Number(payConfig.advancePercent) || 50)) / 100) *
                            100
                        ) / 100
                    }
                    setPayConfig((p) => ({ ...p, paymentMode: mode }))
                    setPayForm((f) => ({
                      ...f,
                      paidTo: mode === 'DRIVER' ? 'DRIVER' : 'COMPANY',
                      amount: String(nextAmount || ''),
                    }))
                  }}
                >
                  <option value="COMPANY">Company</option>
                  <option value="DRIVER">Driver</option>
                  <option value="BOTH">Both (split)</option>
                </select>
              </FormField>
              <FormField label="Method">
                <select
                  className="form-input"
                  value={payForm.paymentMethod}
                  disabled={saving || payBusy}
                  onChange={(e) => setPayForm((p) => ({ ...p, paymentMethod: e.target.value }))}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </FormField>
              {(payConfig.paymentMode === 'COMPANY' || payConfig.paymentMode === 'DRIVER') && (
                <FormField label="Collection">
                  <select
                    className="form-input"
                    value={payConfig.collectionType}
                    disabled={saving || payBusy}
                    onChange={(e) => {
                      const collectionType = e.target.value
                      setPayConfig((p) => ({ ...p, collectionType }))
                      const adv =
                        collectionType === 'HALF'
                          ? Math.round(
                              ((estimatedFare * (payConfig.advancePercent || 50)) / 100) * 100
                            ) / 100
                          : estimatedFare
                      setPayForm((f) => ({ ...f, amount: String(adv || '') }))
                    }}
                  >
                    <option value="FULL">Full payment</option>
                    <option value="HALF">Half / advance</option>
                  </select>
                </FormField>
              )}
              {payConfig.paymentMode === 'BOTH' ? (
                <>
                  <FormField label="Company % (pay now)">
                    <input
                      type="number"
                      className="form-input"
                      value={payConfig.companyPercent}
                      disabled={saving || payBusy}
                      onChange={(e) => {
                        const cp = Math.min(100, Math.max(0, Number(e.target.value) || 0))
                        const companyNow =
                          Math.round(((estimatedFare * cp) / 100) * 100) / 100
                        setPayConfig((p) => ({
                          ...p,
                          companyPercent: cp,
                          driverPercent: 100 - cp,
                        }))
                        setPayForm((f) => ({
                          ...f,
                          paidTo: 'COMPANY',
                          amount: String(companyNow || ''),
                        }))
                      }}
                    />
                  </FormField>
                  <FormField label="Driver % (pay later)">
                    <input
                      type="number"
                      className="form-input"
                      value={payConfig.driverPercent}
                      readOnly
                    />
                  </FormField>
                </>
              ) : null}
              <FormField
                label={
                  payConfig.paymentMode === 'BOTH'
                    ? 'Company amount now (auto)'
                    : payConfig.collectionType === 'HALF'
                      ? 'Amount received now (editable for advance)'
                      : 'Amount received now (full payment)'
                }
                helper={
                  payConfig.paymentMode !== 'BOTH' && payConfig.collectionType === 'FULL'
                    ? 'Full payment — amount locked to total'
                    : undefined
                }
              >
                <input
                  className="form-input font-semibold"
                  type="number"
                  min={0}
                  value={payForm.amount}
                  disabled={saving || payBusy}
                  readOnly={
                    payConfig.paymentMode !== 'BOTH' && payConfig.collectionType === 'FULL'
                  }
                  onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))}
                />
              </FormField>
              {payForm.paymentMethod !== 'RAZORPAY' ? (
                <FormField label="Txn reference (optional)">
                  <input
                    className="form-input"
                    value={payForm.transactionReference}
                    disabled={saving || payBusy}
                    onChange={(e) =>
                      setPayForm((p) => ({ ...p, transactionReference: e.target.value }))
                    }
                  />
                </FormField>
              ) : null}
            </div>

            {estimatedFare > 0 ? (
              <div className="rounded-lg border border-border bg-surface-muted px-3 py-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
                <span className="text-text-secondary">
                  Total{' '}
                  <span className="font-semibold text-text">{formatCurrency(estimatedFare)}</span>
                </span>
                <span className="text-text-secondary">
                  Paying now{' '}
                  <span className="font-semibold text-text">
                    {formatCurrency(Math.max(0, Number(payForm.amount) || 0))}
                  </span>
                </span>
                <span className="text-text-secondary">
                  Pending{' '}
                  <span className="font-semibold text-warning">
                    {formatCurrency(
                      Math.max(0, estimatedFare - (Number(payForm.amount) || 0))
                    )}
                  </span>
                </span>
              </div>
            ) : null}

            {payConfig.paymentMode === 'BOTH' && estimatedFare > 0 ? (
              <p className="text-[12px] text-text-secondary">
                Total {formatCurrency(estimatedFare)} · Company now{' '}
                {formatCurrency(splitShares.companyNow)} · Driver later{' '}
                {formatCurrency(splitShares.driverShare)}
              </p>
            ) : null}

            {payForm.paymentMethod === 'RAZORPAY' ? (
              <div className="space-y-2">
                {!razorpayReady ? (
                  <p className="text-[12px] text-text-secondary">
                    Razorpay keys missing. Add Key ID/Secret in API Keys settings (or .env).
                  </p>
                ) : null}
                <PaymentQrPanel
                  leadCode={qrLeadCode}
                  amount={Number(payForm.amount) || 0}
                  paidTo={payConfig.paymentMode === 'DRIVER' ? 'DRIVER' : 'COMPANY'}
                  disabled={saving || payBusy || !canCreateLead || !razorpayReady}
                  prepare={preparePaymentQrLead}
                  addToast={addToast}
                  onStatus={(req) => setQrPayStatus(String(req?.status || '').toUpperCase())}
                />
              </div>
            ) : null}

            <div className="grid gap-2 border-t border-border pt-3">
              <div className="flex gap-2 [&>button]:flex-1">
                {payForm.paymentMethod === 'RAZORPAY' ? (
                  <button
                    type="button"
                    className="btn btn-primary justify-center"
                    disabled={payBusy || saving || qrPayStatus !== 'PAID'}
                    onClick={confirmAfterQrPayment}
                  >
                    {payBusy ? 'Confirming…' : 'Confirm booking'}
                  </button>
                ) : null}
                <button
                  type="submit"
                  className="btn btn-primary justify-center"
                  disabled={saving || payBusy || !canCreateLead}
                >
                  {saving && savingMode === 'lead' ? 'Creating…' : 'Create lead'}
                </button>
              </div>
              <div className="flex gap-2 [&>button]:flex-1">
                {cancelButton}
              </div>
            </div>
          </aside>
        ) : null}
      </form>
    </div>
  )
}

export default withFormReset(LeadForm)
