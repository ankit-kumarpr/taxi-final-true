import { useCallback, useEffect, useState } from 'react'
import { Eye, EyeOff, Hash, KeyRound, Mail, MessageSquare, Pencil, Shield, Car } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormField from '../../components/ui/FormField'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { getApiSettings, updateApiSettings } from '../../api/apiSettings'

function SecretInput({
  label,
  value,
  onChange,
  placeholder,
  helper,
  disabled,
  required,
}) {
  const [show, setShow] = useState(false)
  return (
    <FormField label={label} required={required} helper={helper}>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          className="form-input pr-10"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="new-password"
        />
        <button
          type="button"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'Hide' : 'Show'}
        >
          {show ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
    </FormField>
  )
}

function previewId(prefix, middle, nextNumber, padLength = 4) {
  const mid = String(middle || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12)
  const n = Math.max(1, Number(nextNumber) || 1)
  const pad = Math.min(Math.max(Number(padLength) || 4, 3), 8)
  return `${prefix || 'TW'}${mid}${String(n).padStart(pad, '0')}`
}

const emptySeries = {
  employee: { prefix: 'TW', middle: 'EMP', nextNumber: 1, padLength: 4 },
  vendor: { prefix: 'TW', middle: 'VEN', nextNumber: 1, padLength: 4 },
  driver: { prefix: 'TW', middle: 'DRV', nextNumber: 1, padLength: 4 },
  vehicle: { prefix: 'TW', middle: 'VEH', nextNumber: 1, padLength: 4 },
  lead: { prefix: 'TW', middle: 'LED', nextNumber: 1, padLength: 4 },
  customer: { prefix: 'TW', middle: 'CUS', nextNumber: 1, padLength: 4 },
}

export default function ApiKeys() {
  const { can, isSuperAdmin } = useAuth()
  const { addToast } = useToast()
  const canEdit = isSuperAdmin || can('api_keys.edit')

  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)

  const [senderEmail, setSenderEmail] = useState('')
  const [senderPassword, setSenderPassword] = useState('')
  const [hasPassword, setHasPassword] = useState(false)
  const [passwordHint, setPasswordHint] = useState('')

  const [keyId, setKeyId] = useState('')
  const [keySecret, setKeySecret] = useState('')
  const [hasSecret, setHasSecret] = useState(false)
  const [secretHint, setSecretHint] = useState('')

  const [regUsername, setRegUsername] = useState('')
  const [regBaseUrl, setRegBaseUrl] = useState('https://www.regcheck.org.uk/api/reg.asmx')

  const [msg91AuthKey, setMsg91AuthKey] = useState('')
  const [hasMsg91AuthKey, setHasMsg91AuthKey] = useState(false)
  const [msg91AuthKeyHint, setMsg91AuthKeyHint] = useState('')
  const [bookingConfirmationTemplateId, setBookingConfirmationTemplateId] = useState('6b2cd9e8f5f484915a09b992')
  const [driverDetailsTemplateId, setDriverDetailsTemplateId] = useState('6b2ce424b0d1c85f8b0ac792')
  const [customerDetailsTemplateId, setCustomerDetailsTemplateId] = useState('6b2ce500709c61264e02c384')
  const [bookingCancellationTemplateId, setBookingCancellationTemplateId] = useState('6b2cd05c86244d30dd0ffdc2')

  const [whatsappToken, setWhatsappToken] = useState('')
  const [hasWhatsappToken, setHasWhatsappToken] = useState(false)
  const [whatsappTokenHint, setWhatsappTokenHint] = useState('')
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState('')
  const [whatsappLanguage, setWhatsappLanguage] = useState('en')
  const [bookingConfirmedTemplate, setBookingConfirmedTemplate] = useState('bkn_msg_confirmation')
  const [enquiryTemplate, setEnquiryTemplate] = useState('bkn_enquiry_msg')
  const [whatsappDriverDetailsTemplate, setWhatsappDriverDetailsTemplate] = useState('driver_details')
  const [bookingCancelledTemplate, setBookingCancelledTemplate] = useState('booking_cancelled')
  const [tripCancelledTemplate, setTripCancelledTemplate] = useState('trip_cancelled')
  const [tripCompletedTemplate, setTripCompletedTemplate] = useState('trip_completed')

  const [idSeries, setIdSeries] = useState(emptySeries)
  const [snapshot, setSnapshot] = useState(null)

  const applyData = useCallback((data) => {
    setSenderEmail(data?.email?.senderEmail || '')
    setHasPassword(Boolean(data?.email?.hasPassword))
    setPasswordHint(data?.email?.passwordHint || '')
    setSenderPassword('')
    setKeyId(data?.razorpay?.keyId || '')
    setHasSecret(Boolean(data?.razorpay?.hasSecret))
    setSecretHint(data?.razorpay?.secretHint || '')
    setKeySecret('')
    setRegUsername(data?.regCheck?.username || '')
    setRegBaseUrl(data?.regCheck?.baseUrl || 'https://www.regcheck.org.uk/api/reg.asmx')
    setHasMsg91AuthKey(Boolean(data?.msg91?.hasAuthKey))
    setMsg91AuthKeyHint(data?.msg91?.authKeyHint || '')
    setMsg91AuthKey('')
    setBookingConfirmationTemplateId(data?.msg91?.bookingConfirmationTemplateId || '6b2cd9e8f5f484915a09b992')
    setDriverDetailsTemplateId(data?.msg91?.driverDetailsTemplateId || '6b2ce424b0d1c85f8b0ac792')
    setCustomerDetailsTemplateId(data?.msg91?.customerDetailsTemplateId || '6b2ce500709c61264e02c384')
    setBookingCancellationTemplateId(data?.msg91?.bookingCancellationTemplateId || '6b2cd05c86244d30dd0ffdc2')
    setHasWhatsappToken(Boolean(data?.whatsapp?.hasToken))
    setWhatsappTokenHint(data?.whatsapp?.tokenHint || '')
    setWhatsappToken('')
    setWhatsappPhoneNumberId(data?.whatsapp?.phoneNumberId || '')
    setWhatsappLanguage(data?.whatsapp?.language || 'en')
    setBookingConfirmedTemplate(data?.whatsapp?.bookingConfirmedTemplate || 'bkn_msg_confirmation')
    setEnquiryTemplate(data?.whatsapp?.enquiryTemplate || 'bkn_enquiry_msg')
    setWhatsappDriverDetailsTemplate(data?.whatsapp?.driverDetailsTemplate || 'driver_details')
    setBookingCancelledTemplate(data?.whatsapp?.bookingCancelledTemplate || 'booking_cancelled')
    setTripCancelledTemplate(data?.whatsapp?.tripCancelledTemplate || 'trip_cancelled')
    setTripCompletedTemplate(data?.whatsapp?.tripCompletedTemplate || 'trip_completed')
    setIdSeries({
      employee: {
        prefix: 'TW',
        middle: data?.idSeries?.employee?.middle || 'EMP',
        nextNumber: data?.idSeries?.employee?.nextNumber || 1,
        padLength: data?.idSeries?.employee?.padLength || 4,
      },
      vendor: {
        prefix: 'TW',
        middle: data?.idSeries?.vendor?.middle || 'VEN',
        nextNumber: data?.idSeries?.vendor?.nextNumber || 1,
        padLength: data?.idSeries?.vendor?.padLength || 4,
      },
      driver: {
        prefix: 'TW',
        middle: data?.idSeries?.driver?.middle || 'DRV',
        nextNumber: data?.idSeries?.driver?.nextNumber || 1,
        padLength: data?.idSeries?.driver?.padLength || 4,
      },
      vehicle: {
        prefix: 'TW',
        middle: data?.idSeries?.vehicle?.middle || 'VEH',
        nextNumber: data?.idSeries?.vehicle?.nextNumber || 1,
        padLength: data?.idSeries?.vehicle?.padLength || 4,
      },
      lead: {
        prefix: 'TW',
        middle: data?.idSeries?.lead?.middle || 'LED',
        nextNumber: data?.idSeries?.lead?.nextNumber || 1,
        padLength: data?.idSeries?.lead?.padLength || 4,
      },
      customer: {
        prefix: 'TW',
        middle: data?.idSeries?.customer?.middle || 'CUS',
        nextNumber: data?.idSeries?.customer?.nextNumber || 1,
        padLength: data?.idSeries?.customer?.padLength || 4,
      },
    })
    setSnapshot(data || null)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const json = await getApiSettings()
      applyData(json.data)
    } catch (err) {
      addToast(err.message || 'Failed to load API settings', 'error')
    } finally {
      setLoading(false)
    }
  }, [addToast, applyData])

  useEffect(() => {
    load()
  }, [load])

  const cancelEdit = () => {
    applyData(snapshot)
    setEditing(false)
  }

  const setSeriesField = (kind, key, value) => {
    setIdSeries((prev) => ({
      ...prev,
      [kind]: { ...prev[kind], [key]: value },
    }))
  }

  const handleSave = async (e) => {
    e?.preventDefault?.()
    if (!senderEmail.trim()) {
      addToast('Sender email is required', 'error')
      return
    }
    if (
      !idSeries.employee.middle.trim() ||
      !idSeries.vendor.middle.trim() ||
      !idSeries.driver.middle.trim() ||
      !idSeries.vehicle.middle.trim() ||
      !idSeries.lead.middle.trim() ||
      !idSeries.customer.middle.trim()
    ) {
      addToast('All ID series middle codes are required', 'error')
      return
    }
    setSaving(true)
    try {
      const body = {
        email: {
          senderEmail: senderEmail.trim(),
        },
        razorpay: {
          keyId: keyId.trim(),
        },
        regCheck: {
          username: regUsername.trim(),
          baseUrl: regBaseUrl.trim() || 'https://www.regcheck.org.uk/api/reg.asmx',
        },
        msg91: {
          bookingConfirmationTemplateId: bookingConfirmationTemplateId.trim(),
          driverDetailsTemplateId: driverDetailsTemplateId.trim(),
          customerDetailsTemplateId: customerDetailsTemplateId.trim(),
          bookingCancellationTemplateId: bookingCancellationTemplateId.trim(),
        },
        whatsapp: {
          phoneNumberId: whatsappPhoneNumberId.trim(),
          language: whatsappLanguage.trim() || 'en',
          bookingConfirmedTemplate: bookingConfirmedTemplate.trim(),
          enquiryTemplate: enquiryTemplate.trim(),
          driverDetailsTemplate: whatsappDriverDetailsTemplate.trim(),
          bookingCancelledTemplate: bookingCancelledTemplate.trim(),
          tripCancelledTemplate: tripCancelledTemplate.trim(),
          tripCompletedTemplate: tripCompletedTemplate.trim(),
        },
        idSeries: {
          employee: {
            middle: idSeries.employee.middle.trim(),
            nextNumber: Number(idSeries.employee.nextNumber) || 1,
            padLength: Number(idSeries.employee.padLength) || 4,
          },
          vendor: {
            middle: idSeries.vendor.middle.trim(),
            nextNumber: Number(idSeries.vendor.nextNumber) || 1,
            padLength: Number(idSeries.vendor.padLength) || 4,
          },
          driver: {
            middle: idSeries.driver.middle.trim(),
            nextNumber: Number(idSeries.driver.nextNumber) || 1,
            padLength: Number(idSeries.driver.padLength) || 4,
          },
          vehicle: {
            middle: idSeries.vehicle.middle.trim(),
            nextNumber: Number(idSeries.vehicle.nextNumber) || 1,
            padLength: Number(idSeries.vehicle.padLength) || 4,
          },
          lead: {
            middle: idSeries.lead.middle.trim(),
            nextNumber: Number(idSeries.lead.nextNumber) || 1,
            padLength: Number(idSeries.lead.padLength) || 4,
          },
          customer: {
            middle: idSeries.customer.middle.trim(),
            nextNumber: Number(idSeries.customer.nextNumber) || 1,
            padLength: Number(idSeries.customer.padLength) || 4,
          },
        },
      }
      if (senderPassword.trim()) {
        body.email.senderPassword = senderPassword.trim()
      }
      if (keySecret.trim()) {
        body.razorpay.keySecret = keySecret.trim()
      }
      if (msg91AuthKey.trim()) {
        body.msg91.authKey = msg91AuthKey.trim()
      }
      if (whatsappToken.trim()) {
        body.whatsapp.token = whatsappToken.trim()
      }

      const json = await updateApiSettings(body)
      applyData(json.data)
      setEditing(false)
      addToast('API settings saved', 'success')
    } catch (err) {
      addToast(err.message || 'Save failed', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
  }

  const empPreview = previewId(
    'TW',
    idSeries.employee.middle,
    idSeries.employee.nextNumber,
    idSeries.employee.padLength
  )
  const venPreview = previewId(
    'TW',
    idSeries.vendor.middle,
    idSeries.vendor.nextNumber,
    idSeries.vendor.padLength
  )
  const drvPreview = previewId(
    'TW',
    idSeries.driver.middle,
    idSeries.driver.nextNumber,
    idSeries.driver.padLength
  )
  const vehPreview = previewId(
    'TW',
    idSeries.vehicle.middle,
    idSeries.vehicle.nextNumber,
    idSeries.vehicle.padLength
  )
  const ledPreview = previewId(
    'TW',
    idSeries.lead.middle,
    idSeries.lead.nextNumber,
    idSeries.lead.padLength
  )
  const cusPreview = previewId(
    'TW',
    idSeries.customer.middle,
    idSeries.customer.nextNumber,
    idSeries.customer.padLength
  )

  return (
    <div>
      <PageHeader
        title="API Keys"
        subtitle="Email, Razorpay, MSG91 SMS, WhatsApp, RegCheck, and unique ID series."
        actions={
          canEdit && !editing ? (
            <button type="button" className="btn btn-primary" onClick={() => setEditing(true)}>
              <Pencil size={14} /> Edit
            </button>
          ) : null
        }
      />

      {!editing && (
        <div className="space-y-4 max-w-5xl mx-auto w-full">
          <div className="card p-5">
            <h3 className="text-[14px] font-semibold text-text mb-4 flex items-center gap-2">
              <Mail size={15} className="text-primary" /> Email
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Sender email</p>
                <p className="text-[13px] font-medium break-all">{senderEmail || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Sender password</p>
                <p className="text-[13px] font-medium tracking-wider">
                  {hasPassword ? passwordHint || '••••••••••••' : 'Not set'}
                </p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[14px] font-semibold text-text mb-4 flex items-center gap-2">
              <KeyRound size={15} className="text-primary" /> Razorpay
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Key ID</p>
                <p className="text-[13px] font-medium break-all">{keyId || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Key secret</p>
                <p className="text-[13px] font-medium tracking-wider">
                  {hasSecret ? secretHint || '••••••••••••' : 'Not set'}
                </p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[14px] font-semibold text-text mb-4 flex items-center gap-2">
              <MessageSquare size={15} className="text-primary" /> MSG91 SMS
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Authkey</p>
                <p className="text-[13px] font-medium tracking-wider">
                  {hasMsg91AuthKey ? msg91AuthKeyHint || '••••••••••••' : 'Not set'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Booking confirmation</p>
                <p className="text-[13px] font-medium break-all">{bookingConfirmationTemplateId || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Driver details</p>
                <p className="text-[13px] font-medium break-all">{driverDetailsTemplateId || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Customer details</p>
                <p className="text-[13px] font-medium break-all">{customerDetailsTemplateId || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Booking cancellation</p>
                <p className="text-[13px] font-medium break-all">{bookingCancellationTemplateId || '—'}</p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[14px] font-semibold text-text mb-4 flex items-center gap-2">
              <MessageSquare size={15} className="text-primary" /> WhatsApp
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Access token</p>
                <p className="text-[13px] font-medium tracking-wider">
                  {hasWhatsappToken ? whatsappTokenHint || '••••••••••••' : 'Not set'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Phone number ID</p>
                <p className="text-[13px] font-medium break-all">{whatsappPhoneNumberId || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Language</p>
                <p className="text-[13px] font-medium">{whatsappLanguage || 'en'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Booking confirmed</p>
                <p className="text-[13px] font-medium break-all">{bookingConfirmedTemplate || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Driver details</p>
                <p className="text-[13px] font-medium break-all">{whatsappDriverDetailsTemplate || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Booking cancelled</p>
                <p className="text-[13px] font-medium break-all">{bookingCancelledTemplate || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Trip cancelled</p>
                <p className="text-[13px] font-medium break-all">{tripCancelledTemplate || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Trip completed</p>
                <p className="text-[13px] font-medium break-all">{tripCompletedTemplate || '—'}</p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[14px] font-semibold text-text mb-4 flex items-center gap-2">
              <Car size={15} className="text-primary" /> RegCheck (India RC)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Username</p>
                <p className="text-[13px] font-medium break-all">{regUsername || '—'}</p>
              </div>
              <div>
                <p className="text-[11px] text-text-secondary mb-0.5">Base URL</p>
                <p className="text-[13px] font-medium break-all">{regBaseUrl || '—'}</p>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[14px] font-semibold text-text mb-1 flex items-center gap-2">
              <Hash size={15} className="text-primary" /> Unique ID series
            </h3>
            <p className="text-[12px] text-text-secondary mb-4">
              Format: <span className="font-medium text-text">TW</span> + middle + number (from 0001)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              <div className="rounded-lg border border-border bg-surface-muted px-3 py-3">
                <p className="text-[11px] text-text-secondary mb-1">Employee</p>
                <p className="text-[15px] font-semibold tracking-wide">{empPreview}</p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Middle: {idSeries.employee.middle || '—'} · Next: {idSeries.employee.nextNumber}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface-muted px-3 py-3">
                <p className="text-[11px] text-text-secondary mb-1">Vendor</p>
                <p className="text-[15px] font-semibold tracking-wide">{venPreview}</p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Middle: {idSeries.vendor.middle || '—'} · Next: {idSeries.vendor.nextNumber}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface-muted px-3 py-3">
                <p className="text-[11px] text-text-secondary mb-1">Driver</p>
                <p className="text-[15px] font-semibold tracking-wide">{drvPreview}</p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Middle: {idSeries.driver.middle || '—'} · Next: {idSeries.driver.nextNumber}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface-muted px-3 py-3">
                <p className="text-[11px] text-text-secondary mb-1">Vehicle</p>
                <p className="text-[15px] font-semibold tracking-wide">{vehPreview}</p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Middle: {idSeries.vehicle.middle || '—'} · Next: {idSeries.vehicle.nextNumber}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface-muted px-3 py-3">
                <p className="text-[11px] text-text-secondary mb-1">Lead</p>
                <p className="text-[15px] font-semibold tracking-wide">{ledPreview}</p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Middle: {idSeries.lead.middle || '—'} · Next: {idSeries.lead.nextNumber}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface-muted px-3 py-3">
                <p className="text-[11px] text-text-secondary mb-1">Customer</p>
                <p className="text-[15px] font-semibold tracking-wide">{cusPreview}</p>
                <p className="text-[11px] text-text-secondary mt-1">
                  Middle: {idSeries.customer.middle || '—'} · Next: {idSeries.customer.nextNumber}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-primary-light/40 px-4 py-3 flex items-start gap-2 text-[12px] text-text-secondary">
            <Shield size={14} className="text-primary mt-0.5 shrink-0" />
            Secrets are encrypted. Unique IDs auto-assign on create.
          </div>
        </div>
      )}

      {editing && canEdit && (
        <form onSubmit={handleSave} className="space-y-4 max-w-5xl mx-auto w-full pb-8" noValidate>
          <div className="card p-5">
            <h3 className="text-[15px] font-semibold text-text mb-4 pb-3 border-b border-border flex items-center gap-2">
              <Mail size={15} className="text-primary" /> Email
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              <FormField label="Sender email" required className="sm:col-span-2">
                <input
                  type="email"
                  className="form-input"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="noreply@company.com"
                  autoComplete="off"
                />
              </FormField>
              <SecretInput
                label="Sender password"
                value={senderPassword}
                onChange={setSenderPassword}
                placeholder={hasPassword ? 'Leave blank to keep current' : 'App password / SMTP password'}
                helper={hasPassword ? 'Saved password is set. Enter a new one only to replace it.' : 'Gmail: use an App Password'}
                disabled={saving}
              />
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[15px] font-semibold text-text mb-4 pb-3 border-b border-border flex items-center gap-2">
              <KeyRound size={15} className="text-primary" /> Razorpay
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              <FormField label="Razorpay Key ID" className="sm:col-span-2">
                <input
                  className="form-input"
                  value={keyId}
                  onChange={(e) => setKeyId(e.target.value)}
                  placeholder="rzp_live_xxxxx or rzp_test_xxxxx"
                  autoComplete="off"
                />
              </FormField>
              <SecretInput
                label="Razorpay Key Secret"
                value={keySecret}
                onChange={setKeySecret}
                placeholder={hasSecret ? 'Leave blank to keep current' : 'Razorpay secret'}
                helper={hasSecret ? 'Secret is set. Enter a new value only to replace it.' : undefined}
                disabled={saving}
              />
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[15px] font-semibold text-text mb-1 pb-3 border-b border-border flex items-center gap-2">
              <MessageSquare size={15} className="text-primary" /> MSG91 SMS
            </h3>
            <p className="text-[12px] text-text-secondary mt-3 mb-4">
              Approved template IDs are filled in. Change an ID only when MSG91 shows a different flow ID.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SecretInput
                label="MSG91 authkey"
                value={msg91AuthKey}
                onChange={setMsg91AuthKey}
                placeholder={hasMsg91AuthKey ? 'Leave blank to keep current' : 'MSG91 authkey'}
                helper={hasMsg91AuthKey ? 'Authkey is set. Enter a new value only to replace it.' : 'Required before SMS can be sent'}
                disabled={saving}
              />
              <FormField label="Booking confirmation template ID">
                <input
                  className="form-input"
                  value={bookingConfirmationTemplateId}
                  onChange={(e) => setBookingConfirmationTemplateId(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Driver details template ID">
                <input
                  className="form-input"
                  value={driverDetailsTemplateId}
                  onChange={(e) => setDriverDetailsTemplateId(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Customer details template ID">
                <input
                  className="form-input"
                  value={customerDetailsTemplateId}
                  onChange={(e) => setCustomerDetailsTemplateId(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Booking cancellation template ID">
                <input
                  className="form-input"
                  value={bookingCancellationTemplateId}
                  onChange={(e) => setBookingCancellationTemplateId(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[15px] font-semibold text-text mb-1 pb-3 border-b border-border flex items-center gap-2">
              <MessageSquare size={15} className="text-primary" /> WhatsApp
            </h3>
            <p className="text-[12px] text-text-secondary mt-3 mb-4">
              Token and phone number ID stay encrypted in settings. Template names match the approved WhatsApp templates.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SecretInput
                label="WhatsApp access token"
                value={whatsappToken}
                onChange={setWhatsappToken}
                placeholder={hasWhatsappToken ? 'Leave blank to keep current' : 'WhatsApp access token'}
                helper={hasWhatsappToken ? 'Token is set. Enter a new value only to replace it.' : 'Required before WhatsApp can be sent'}
                disabled={saving}
              />
              <FormField label="Phone number ID">
                <input
                  className="form-input"
                  value={whatsappPhoneNumberId}
                  onChange={(e) => setWhatsappPhoneNumberId(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Template language">
                <input
                  className="form-input"
                  value={whatsappLanguage}
                  onChange={(e) => setWhatsappLanguage(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Booking confirmed template">
                <input
                  className="form-input"
                  value={bookingConfirmedTemplate}
                  onChange={(e) => setBookingConfirmedTemplate(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Quotation enquiry template">
                <input
                  className="form-input"
                  value={enquiryTemplate}
                  onChange={(e) => setEnquiryTemplate(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Driver details template">
                <input
                  className="form-input"
                  value={whatsappDriverDetailsTemplate}
                  onChange={(e) => setWhatsappDriverDetailsTemplate(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Booking cancelled template">
                <input
                  className="form-input"
                  value={bookingCancelledTemplate}
                  onChange={(e) => setBookingCancelledTemplate(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Trip cancelled template">
                <input
                  className="form-input"
                  value={tripCancelledTemplate}
                  onChange={(e) => setTripCancelledTemplate(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
              <FormField label="Trip completed template">
                <input
                  className="form-input"
                  value={tripCompletedTemplate}
                  onChange={(e) => setTripCompletedTemplate(e.target.value)}
                  disabled={saving}
                  autoComplete="off"
                />
              </FormField>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[15px] font-semibold text-text mb-1 pb-3 border-b border-border flex items-center gap-2">
              <Car size={15} className="text-primary" /> RegCheck (India RC)
            </h3>
            <p className="text-[12px] text-text-secondary mt-3 mb-4">
              From regcheck.org.uk — used when staff enter a vehicle number (CheckIndia).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              <FormField label="Username" required helper="RegCheck account username">
                <input
                  className="form-input"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="YourRegCheckUsername"
                  autoComplete="off"
                  disabled={saving}
                />
              </FormField>
              <FormField
                label="Base URL"
                className="sm:col-span-2"
                helper="Default: https://www.regcheck.org.uk/api/reg.asmx"
              >
                <input
                  className="form-input"
                  value={regBaseUrl}
                  onChange={(e) => setRegBaseUrl(e.target.value.trim())}
                  placeholder="https://www.regcheck.org.uk/api/reg.asmx"
                  autoComplete="off"
                  disabled={saving}
                />
              </FormField>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[15px] font-semibold text-text mb-1 pb-3 border-b border-border flex items-center gap-2">
              <Hash size={15} className="text-primary" /> Unique ID series
            </h3>
            <p className="text-[12px] text-text-secondary mt-3 mb-4">
              Prefix always <strong>TW</strong>. Set the middle code; numbers start from your next value (0001 default).
            </p>

            <div className="space-y-5">
              <div>
                <p className="text-[13px] font-semibold text-text mb-3">Employee</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <FormField label="Prefix">
                    <input className="form-input bg-surface-muted" value="TW" disabled />
                  </FormField>
                  <FormField label="Middle code" required helper="Letters/numbers only">
                    <input
                      className="form-input uppercase"
                      value={idSeries.employee.middle}
                      onChange={(e) =>
                        setSeriesField(
                          'employee',
                          'middle',
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
                        )
                      }
                      placeholder="EMP"
                      maxLength={12}
                    />
                  </FormField>
                  <FormField label="Next number" helper="Starts from 1 → 0001">
                    <input
                      type="number"
                      min={1}
                      className="form-input"
                      value={idSeries.employee.nextNumber}
                      onChange={(e) => setSeriesField('employee', 'nextNumber', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Preview">
                    <div className="form-input flex items-center font-semibold tracking-wide bg-surface-muted">
                      {empPreview}
                    </div>
                  </FormField>
                </div>
              </div>

              <div>
                <p className="text-[13px] font-semibold text-text mb-3">Vendor</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <FormField label="Prefix">
                    <input className="form-input bg-surface-muted" value="TW" disabled />
                  </FormField>
                  <FormField label="Middle code" required helper="Letters/numbers only">
                    <input
                      className="form-input uppercase"
                      value={idSeries.vendor.middle}
                      onChange={(e) =>
                        setSeriesField(
                          'vendor',
                          'middle',
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
                        )
                      }
                      placeholder="VEN"
                      maxLength={12}
                    />
                  </FormField>
                  <FormField label="Next number" helper="Starts from 1 → 0001">
                    <input
                      type="number"
                      min={1}
                      className="form-input"
                      value={idSeries.vendor.nextNumber}
                      onChange={(e) => setSeriesField('vendor', 'nextNumber', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Preview">
                    <div className="form-input flex items-center font-semibold tracking-wide bg-surface-muted">
                      {venPreview}
                    </div>
                  </FormField>
                </div>
              </div>

              <div>
                <p className="text-[13px] font-semibold text-text mb-3">Driver</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <FormField label="Prefix">
                    <input className="form-input bg-surface-muted" value="TW" disabled />
                  </FormField>
                  <FormField label="Middle code" required helper="Letters/numbers only">
                    <input
                      className="form-input uppercase"
                      value={idSeries.driver.middle}
                      onChange={(e) =>
                        setSeriesField(
                          'driver',
                          'middle',
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
                        )
                      }
                      placeholder="DRV"
                      maxLength={12}
                    />
                  </FormField>
                  <FormField label="Next number" helper="Starts from 1 → 0001">
                    <input
                      type="number"
                      min={1}
                      className="form-input"
                      value={idSeries.driver.nextNumber}
                      onChange={(e) => setSeriesField('driver', 'nextNumber', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Preview">
                    <div className="form-input flex items-center font-semibold tracking-wide bg-surface-muted">
                      {drvPreview}
                    </div>
                  </FormField>
                </div>
              </div>

              <div>
                <p className="text-[13px] font-semibold text-text mb-3">Vehicle</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <FormField label="Prefix">
                    <input className="form-input bg-surface-muted" value="TW" disabled />
                  </FormField>
                  <FormField label="Middle code" required helper="Letters/numbers only">
                    <input
                      className="form-input uppercase"
                      value={idSeries.vehicle.middle}
                      onChange={(e) =>
                        setSeriesField(
                          'vehicle',
                          'middle',
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
                        )
                      }
                      placeholder="VEH"
                      maxLength={12}
                    />
                  </FormField>
                  <FormField label="Next number" helper="Starts from 1 → 0001">
                    <input
                      type="number"
                      min={1}
                      className="form-input"
                      value={idSeries.vehicle.nextNumber}
                      onChange={(e) => setSeriesField('vehicle', 'nextNumber', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Preview">
                    <div className="form-input flex items-center font-semibold tracking-wide bg-surface-muted">
                      {vehPreview}
                    </div>
                  </FormField>
                </div>
              </div>

              <div>
                <p className="text-[13px] font-semibold text-text mb-3">Lead</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <FormField label="Prefix">
                    <input className="form-input bg-surface-muted" value="TW" disabled />
                  </FormField>
                  <FormField label="Middle code" required helper="Letters/numbers only">
                    <input
                      className="form-input uppercase"
                      value={idSeries.lead.middle}
                      onChange={(e) =>
                        setSeriesField(
                          'lead',
                          'middle',
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
                        )
                      }
                      placeholder="LED"
                      maxLength={12}
                    />
                  </FormField>
                  <FormField label="Next number" helper="Starts from 1 → 0001">
                    <input
                      type="number"
                      min={1}
                      className="form-input"
                      value={idSeries.lead.nextNumber}
                      onChange={(e) => setSeriesField('lead', 'nextNumber', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Preview">
                    <div className="form-input flex items-center font-semibold tracking-wide bg-surface-muted">
                      {ledPreview}
                    </div>
                  </FormField>
                </div>
              </div>

              <div>
                <p className="text-[13px] font-semibold text-text mb-3">Customer</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <FormField label="Prefix">
                    <input className="form-input bg-surface-muted" value="TW" disabled />
                  </FormField>
                  <FormField label="Middle code" required helper="Letters/numbers only">
                    <input
                      className="form-input uppercase"
                      value={idSeries.customer.middle}
                      onChange={(e) =>
                        setSeriesField(
                          'customer',
                          'middle',
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
                        )
                      }
                      placeholder="CUS"
                      maxLength={12}
                    />
                  </FormField>
                  <FormField label="Next number" helper="Starts from 1 → 0001">
                    <input
                      type="number"
                      min={1}
                      className="form-input"
                      value={idSeries.customer.nextNumber}
                      onChange={(e) => setSeriesField('customer', 'nextNumber', e.target.value)}
                    />
                  </FormField>
                  <FormField label="Preview">
                    <div className="form-input flex items-center font-semibold tracking-wide bg-surface-muted">
                      {cusPreview}
                    </div>
                  </FormField>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={cancelEdit}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save settings'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
