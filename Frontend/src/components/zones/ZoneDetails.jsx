import { useEffect, useRef, useState } from 'react'
import { Building2, ImagePlus, Landmark, X } from 'lucide-react'
import FormField from '../ui/FormField'
import Modal from '../ui/Modal'

export const COMPANY_FIELDS = [
  {
    key: 'name',
    label: 'Display name',
    placeholder: 'Zone name',
    helper: 'Defaults to the zone name',
  },
  {
    key: 'gstNumber',
    label: 'GST number',
    placeholder: '15-character GSTIN',
    maxLength: 15,
    format: (v) => v.toUpperCase().replace(/[^0-9A-Z]/g, ''),
  },
  {
    key: 'phone',
    label: 'Phone',
    placeholder: 'Company phone',
    inputMode: 'tel',
    maxLength: 15,
    format: (v) => v.replace(/[^0-9+\- ]/g, ''),
  },
  { key: 'email', label: 'Email', placeholder: 'company@example.com', inputMode: 'email' },
  { key: 'website', label: 'Website', placeholder: 'https://example.com', wide: true },
  { key: 'address', label: 'Address', placeholder: 'Full company address', area: true },
]

export const BANK_FIELDS = [
  { key: 'bankName', label: 'Bank name', placeholder: 'e.g. State Bank of India' },
  { key: 'accountHolder', label: 'Account holder name', placeholder: 'Name on the account' },
  {
    key: 'accountNumber',
    label: 'Account number',
    placeholder: 'Bank account number',
    inputMode: 'numeric',
    maxLength: 18,
    format: (v) => v.replace(/\D/g, ''),
  },
  {
    key: 'ifscCode',
    label: 'IFSC code',
    placeholder: 'e.g. SBIN0001234',
    maxLength: 11,
    format: (v) => v.toUpperCase().replace(/[^0-9A-Z]/g, ''),
  },
  { key: 'branch', label: 'Branch', placeholder: 'Branch name' },
  { key: 'upiId', label: 'UPI ID', placeholder: 'name@bank' },
]

const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

const pickFields = (fields, source) =>
  Object.fromEntries(fields.map(({ key }) => [key, source?.[key] || '']))

const trimFields = (values) =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v || '').trim()]))

export function zoneToForm(zone) {
  const companyDetails = pickFields(COMPANY_FIELDS, zone?.companyDetails)
  if (!companyDetails.name) companyDetails.name = zone?.name || ''
  return {
    name: zone?.name || '',
    companyDetails,
    bankDetails: pickFields(BANK_FIELDS, zone?.bankDetails),
    logoFile: null,
    removeLogo: false,
    quotationHeaderFile: null,
    removeQuotationHeader: false,
  }
}

export function zonePayload(form) {
  return {
    name: form.name.trim(),
    companyDetails: trimFields(form.companyDetails),
    bankDetails: trimFields(form.bankDetails),
    logoFile: form.logoFile,
    removeLogo: form.removeLogo,
    quotationHeaderFile: form.quotationHeaderFile,
    removeQuotationHeader: form.removeQuotationHeader,
  }
}

export function validateZoneForm(form) {
  const { name, companyDetails: c, bankDetails: b } = zonePayload(form)
  const errors = {}
  if (!name) errors.name = 'Required'
  if (c.gstNumber && !/^[0-9]{2}[A-Z0-9]{13}$/.test(c.gstNumber)) {
    errors['companyDetails.gstNumber'] = 'Enter a valid 15-character GST number'
  }
  if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) {
    errors['companyDetails.email'] = 'Enter a valid email'
  }
  if (b.accountNumber && !/^\d{6,18}$/.test(b.accountNumber)) {
    errors['bankDetails.accountNumber'] = 'Account number must be 6 to 18 digits'
  }
  if (b.ifscCode && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(b.ifscCode)) {
    errors['bankDetails.ifscCode'] = 'Enter a valid 11-character IFSC code'
  }
  return errors
}

export function ZoneLogo({ src, size = 36 }) {
  const style = { width: size, height: size }
  if (src) {
    return (
      <img
        src={src}
        alt=""
        style={style}
        className="rounded-lg border border-border bg-white object-contain shrink-0"
      />
    )
  }
  return (
    <span
      style={style}
      className="rounded-lg border border-border bg-surface-muted flex items-center justify-center shrink-0 text-text-secondary"
    >
      <Building2 size={Math.round(size / 2.2)} />
    </span>
  )
}

function SectionTitle({ icon: Icon, children }) {
  return (
    <h3 className="flex items-center gap-2 text-[13px] font-semibold text-text mb-3">
      <Icon size={15} className="text-primary" /> {children}
    </h3>
  )
}

export function ZoneForm({
  form,
  setForm,
  errors,
  setErrors,
  existingLogo,
  existingQuotationHeader,
  disabled,
  onSubmit,
}) {
  const fileRef = useRef(null)
  const headerRef = useRef(null)
  const [preview, setPreview] = useState('')
  const [headerPreview, setHeaderPreview] = useState('')
  const [logoError, setLogoError] = useState('')
  const [headerError, setHeaderError] = useState('')

  useEffect(() => {
    if (!form.logoFile) {
      setPreview('')
      return undefined
    }
    const url = URL.createObjectURL(form.logoFile)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [form.logoFile])

  useEffect(() => {
    if (!form.quotationHeaderFile) {
      setHeaderPreview('')
      return undefined
    }
    const url = URL.createObjectURL(form.quotationHeaderFile)
    setHeaderPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [form.quotationHeaderFile])

  const logoSrc = preview || (form.removeLogo ? '' : existingLogo || '')
  const headerSrc = headerPreview || (form.removeQuotationHeader ? '' : existingQuotationHeader || '')

  const clearError = (key) => {
    if (!errors[key]) return
    setErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const onPickLogo = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!LOGO_TYPES.includes(file.type)) {
      setLogoError('Only jpg, png, webp or avif images are allowed')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Logo must be 2 MB or smaller')
      return
    }
    setLogoError('')
    setForm((f) => ({ ...f, logoFile: file, removeLogo: false }))
  }

  const onPickHeader = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!LOGO_TYPES.includes(file.type)) {
      setHeaderError('Only jpg, png, webp or avif images are allowed')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setHeaderError('Quotation header must be 2 MB or smaller')
      return
    }
    setHeaderError('')
    setForm((f) => ({ ...f, quotationHeaderFile: file, removeQuotationHeader: false }))
  }

  const renderFields = (group, fields) =>
    fields.map((field) => {
      const id = `${group}.${field.key}`
      const Tag = field.area ? 'textarea' : 'input'
      return (
        <FormField
          key={id}
          name={id}
          label={field.label}
          helper={field.helper}
          error={errors[id]}
          className={field.area || field.wide ? 'sm:col-span-2' : ''}
        >
          <Tag
            id={id}
            className={`form-input ${field.area ? 'min-h-[64px]' : ''}`}
            rows={field.area ? 2 : undefined}
            value={form[group][field.key]}
            placeholder={field.placeholder}
            inputMode={field.inputMode}
            maxLength={field.maxLength}
            disabled={disabled}
            onChange={(e) => {
              const value = field.format ? field.format(e.target.value) : e.target.value
              clearError(id)
              setForm((f) => ({ ...f, [group]: { ...f[group], [field.key]: value } }))
            }}
          />
        </FormField>
      )
    })

  return (
    <form id="zone-form" onSubmit={onSubmit} noValidate className="space-y-5">
      <FormField name="zone-name" label="Zone name" required error={errors.name}>
        <input
          id="zone-name"
          className="form-input"
          value={form.name}
          onChange={(e) => {
            clearError('name')
            const nextName = e.target.value
            setForm((f) => {
              const currentDisplay = String(f.companyDetails?.name || '')
              const followsZoneName = !currentDisplay.trim() || currentDisplay === f.name
              return {
                ...f,
                name: nextName,
                companyDetails: followsZoneName
                  ? { ...f.companyDetails, name: nextName }
                  : f.companyDetails,
              }
            })
          }}
          placeholder="e.g. Dehradun North"
          disabled={disabled}
          autoFocus
        />
      </FormField>

      <section className="border-t border-border pt-4">
        <SectionTitle icon={Building2}>Company details</SectionTitle>
        <FormField label="Logo" helper="JPG, PNG, WebP or AVIF · max 2 MB" error={logoError} className="mb-4">
          <div className="flex items-center gap-3">
            <ZoneLogo src={logoSrc} size={56} />
            <input
              ref={fileRef}
              type="file"
              accept={LOGO_TYPES.join(',')}
              className="hidden"
              onChange={onPickLogo}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={disabled}
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus size={14} /> {logoSrc ? 'Change logo' : 'Upload logo'}
            </button>
            {logoSrc ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm text-danger"
                disabled={disabled}
                onClick={() => setForm((f) => ({ ...f, logoFile: null, removeLogo: Boolean(existingLogo) }))}
              >
                <X size={14} /> Remove
              </button>
            ) : null}
          </div>
        </FormField>
        <FormField
          label="Quotation header"
          helper="Wide image for the quotation PDF. JPG, PNG, WebP or AVIF · max 2 MB. Logo is used when this is empty."
          error={headerError}
          className="mb-4"
        >
          <div className="space-y-2">
            {headerSrc ? (
              <img
                src={headerSrc}
                alt="Quotation header"
                className="w-full max-h-28 rounded-lg border border-border bg-white object-contain"
              />
            ) : (
              <div className="h-16 rounded-lg border border-dashed border-border bg-surface-muted flex items-center justify-center text-[12px] text-text-secondary">
                No quotation header
              </div>
            )}
            <div className="flex items-center gap-3">
              <input
                ref={headerRef}
                type="file"
                accept={LOGO_TYPES.join(',')}
                className="hidden"
                onChange={onPickHeader}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={disabled}
                onClick={() => headerRef.current?.click()}
              >
                <ImagePlus size={14} /> {headerSrc ? 'Change header' : 'Upload header'}
              </button>
              {headerSrc ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm text-danger"
                  disabled={disabled}
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      quotationHeaderFile: null,
                      removeQuotationHeader: Boolean(existingQuotationHeader),
                    }))
                  }
                >
                  <X size={14} /> Remove
                </button>
              ) : null}
            </div>
          </div>
        </FormField>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {renderFields('companyDetails', COMPANY_FIELDS)}
        </div>
      </section>

      <section className="border-t border-border pt-4">
        <SectionTitle icon={Landmark}>Bank details</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {renderFields('bankDetails', BANK_FIELDS)}
        </div>
      </section>
    </form>
  )
}

function DetailGrid({ fields, values }) {
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
      {fields.map((f) => (
        <div key={f.key} className={`min-w-0 ${f.area || f.wide ? 'sm:col-span-2' : ''}`}>
          <dt className="text-[11px] text-text-secondary">{f.label}</dt>
          <dd className="text-[13px] text-text font-medium break-words whitespace-pre-line">
            {values?.[f.key] || '—'}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function ZoneDetailsModal({ zone, onClose, onEdit }) {
  const employees = Array.isArray(zone?.assignedEmployees) ? zone.assignedEmployees : []
  return (
    <Modal
      open={Boolean(zone)}
      onClose={onClose}
      title={zone?.name || 'Zone'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          {onEdit ? (
            <button type="button" className="btn btn-primary" onClick={() => onEdit(zone)}>
              Edit
            </button>
          ) : null}
        </>
      }
    >
      {zone ? (
        <div className="space-y-5">
          <section>
            <SectionTitle icon={Building2}>Company details</SectionTitle>
            {zone.logo?.url ? (
              <div className="mb-3">
                <ZoneLogo src={zone.logo.url} size={64} />
              </div>
            ) : null}
            <div className="mb-3">
              <p className="text-[11px] text-text-secondary mb-1">Quotation header</p>
              {zone.quotationHeader?.url ? (
                <img
                  src={zone.quotationHeader.url}
                  alt="Quotation header"
                  className="w-full max-h-28 rounded-lg border border-border bg-white object-contain"
                />
              ) : (
                <p className="text-[13px] text-text font-medium">—</p>
              )}
            </div>
            <DetailGrid fields={COMPANY_FIELDS} values={zone.companyDetails} />
          </section>
          <section className="border-t border-border pt-4">
            <SectionTitle icon={Landmark}>Bank details</SectionTitle>
            <DetailGrid fields={BANK_FIELDS} values={zone.bankDetails} />
          </section>
          <section className="border-t border-border pt-4">
            <p className="text-[11px] text-text-secondary mb-1">Assigned employees</p>
            <p className="text-[13px] text-text">
              {employees.length ? employees.map((e) => e.name || e.email).join(', ') : 'None'}
            </p>
          </section>
        </div>
      ) : null}
    </Modal>
  )
}
