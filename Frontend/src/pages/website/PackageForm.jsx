import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, MapPin, XCircle } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormSection from '../../components/ui/FormSection'
import FormField from '../../components/ui/FormField'
import ImageField from '../../components/website/ImageField'
import GalleryField from '../../components/website/GalleryField'
import ListEditor from '../../components/website/ListEditor'
import FaqEditor from '../../components/website/FaqEditor'
import SeoFields from '../../components/website/SeoFields'
import {
  fromRows,
  newFaq,
  toFaqPayload,
  toGalleryItems,
  toImagePayload,
  toRows,
  uploadImage,
  validateFaqs,
} from '../../components/website/websiteForm'
import { useToast } from '../../context/ToastContext'
import withFormReset from '../../components/ui/withFormReset'
import { createPackage, getPackage, updatePackage, uploadPackageMedia } from '../../api/packages'
import { hasBlogContent, isValidCanonical, slugify } from '../../utils/blog'

const BlogEditor = lazy(() => import('../../components/ui/BlogEditor'))

const EMPTY = {
  mainHeading: '',
  slug: '',
  shortDescription: '',
  fromLocation: '',
  toLocation: '',
  distance: '',
  duration: '',
  priceFrom: '',
  content: '',
  metaTitle: '',
  metaDescription: '',
  metaKeywords: '',
  canonical: '',
}

const ROUTE_FIELDS = [
  ['fromLocation', 'From', 'e.g. Mussoorie', 150],
  ['toLocation', 'To', 'e.g. Delhi', 150],
  ['distance', 'Distance', 'e.g. 290 km', 100],
  ['duration', 'Duration', 'e.g. 7 hours or 2N/3D', 100],
]

function PackageForm({ resetForm }) {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { addToast } = useToast()
  const editorRef = useRef(null)

  const [form, setForm] = useState(EMPTY)
  const [mainImage, setMainImage] = useState({ image: null, file: null })
  const [gallery, setGallery] = useState([])
  const [destinations, setDestinations] = useState([])
  const [includes, setIncludes] = useState([])
  const [excludes, setExcludes] = useState([])
  const [faqs, setFaqs] = useState([])
  const [slugTouched, setSlugTouched] = useState(isEdit)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isEdit) return undefined
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const json = await getPackage(id)
        if (cancelled) return
        const p = json.data || {}
        setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, p[k] ?? ''])))
        setMainImage({ image: p.mainImage?.url ? p.mainImage : null, file: null })
        setGallery(toGalleryItems(p.galleryImages))
        setDestinations(toRows(p.destinations))
        setIncludes(toRows(p.includes))
        setExcludes(toRows(p.excludes))
        setFaqs(Array.isArray(p.faqs) ? p.faqs.map(newFaq) : [])
      } catch (err) {
        if (cancelled) return
        addToast(err.message || 'Failed to load package', 'error')
        navigate('/website/packages', { replace: true })
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, isEdit, addToast, navigate])

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const onHeadingChange = (value) => {
    setForm((f) => ({ ...f, mainHeading: value, slug: slugTouched ? f.slug : slugify(value) }))
    setErrors((e) => ({ ...e, mainHeading: undefined, slug: slugTouched ? e.slug : undefined }))
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    if (saving) return
    const content = editorRef.current?.getValue() ?? form.content
    const slug = slugify(form.slug || form.mainHeading)
    const priceRaw = String(form.priceFrom).trim()

    const e = {}
    if (!form.mainHeading.trim()) e.mainHeading = 'Main heading is required'
    if (!slug) e.slug = 'Slug is required'
    if (priceRaw && (!Number.isFinite(Number(priceRaw)) || Number(priceRaw) < 0)) {
      e.priceFrom = 'Enter a valid amount'
    }
    if (!isValidCanonical(form.canonical)) {
      e.canonical = 'Enter a valid http(s) URL or a path starting with /'
    }
    if (!hasBlogContent(content)) e.content = 'Content is required'
    const faqErrors = validateFaqs(faqs)
    if (faqErrors) e.faqs = faqErrors

    setErrors(e)
    if (Object.keys(e).length) {
      addToast('Please fix the highlighted fields', 'error')
      return
    }

    setSaving(true)
    try {
      let image = mainImage.image
      if (mainImage.file) {
        image = await uploadImage(uploadPackageMedia, mainImage.file)
        setMainImage({ image, file: null })
      }

      const uploadedGallery = [...gallery]
      for (let i = 0; i < uploadedGallery.length; i += 1) {
        const item = uploadedGallery[i]
        if (!item.file) continue
        const uploaded = await uploadImage(uploadPackageMedia, item.file)
        uploadedGallery[i] = { key: item.key, ...uploaded }
        setGallery([...uploadedGallery])
      }

      const payload = {
        ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, String(form[k]).trim()])),
        slug,
        content,
        priceFrom: priceRaw ? Number(priceRaw) : null,
        mainImage: toImagePayload(image),
        galleryImages: uploadedGallery.map(toImagePayload).filter(Boolean),
        destinations: fromRows(destinations),
        includes: fromRows(includes),
        excludes: fromRows(excludes),
        faqs: toFaqPayload(faqs),
      }

      isEdit ? await updatePackage(id, payload) : await createPackage(payload)
      addToast(isEdit ? 'Package updated' : 'Package created', 'success')
      resetForm()
    } catch (err) {
      if (err.status === 409) setErrors({ slug: err.message })
      addToast(err.message || 'Save failed', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
  }

  const backTo = isEdit ? `/website/packages/${id}` : '/website/packages'

  return (
    <div>
      <PageHeader
        title={isEdit ? 'Edit Package' : 'Add Package'}
        subtitle="Fill in the package details, images, inclusions and SEO."
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => navigate(backTo)}>
            <ArrowLeft size={14} /> Back
          </button>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-4 max-w-6xl mx-auto w-full" noValidate>
        <FormSection title="Package Details" columns={2}>
          <FormField label="Main Heading" name="mainHeading" required error={errors.mainHeading}>
            <input
              id="mainHeading"
              className="form-input"
              maxLength={300}
              value={form.mainHeading}
              onChange={(e) => onHeadingChange(e.target.value)}
              placeholder="e.g. Mussoorie to Delhi Taxi"
            />
          </FormField>
          <FormField
            label="Slug"
            name="slug"
            required
            error={errors.slug}
            helper="Used in the package URL. Generated from the main heading."
          >
            <input
              id="slug"
              className="form-input"
              maxLength={200}
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(Boolean(e.target.value))
                setField('slug', e.target.value)
              }}
              onBlur={() => setField('slug', slugify(form.slug))}
              placeholder="mussoorie-to-delhi-taxi"
            />
          </FormField>
          <FormField
            label="Short Description"
            name="shortDescription"
            className="md:col-span-2"
            helper={`${form.shortDescription.length}/1000`}
          >
            <textarea
              id="shortDescription"
              className="form-textarea"
              maxLength={1000}
              value={form.shortDescription}
              onChange={(e) => setField('shortDescription', e.target.value)}
              placeholder="A brief summary shown on package listings"
            />
          </FormField>
        </FormSection>

        <FormSection title="Route & Pricing" columns={3}>
          {ROUTE_FIELDS.map(([key, label, placeholder, max]) => (
            <FormField key={key} label={label} name={key}>
              <input
                id={key}
                className="form-input"
                maxLength={max}
                value={form[key]}
                onChange={(e) => setField(key, e.target.value)}
                placeholder={placeholder}
              />
            </FormField>
          ))}
          <FormField label="Starting Price (₹)" name="priceFrom" error={errors.priceFrom}>
            <input
              id="priceFrom"
              type="number"
              min="0"
              step="any"
              className="form-input"
              value={form.priceFrom}
              onChange={(e) => setField('priceFrom', e.target.value)}
              placeholder="e.g. 4500"
            />
          </FormField>
        </FormSection>

        <FormSection title="Images" columns={1}>
          <ImageField label="Main Image" value={mainImage} onChange={setMainImage} disabled={saving} />
          <GalleryField items={gallery} onChange={setGallery} disabled={saving} />
        </FormSection>

        <SeoFields form={form} onChange={setField} errors={errors} />

        <FormSection title="Content" columns={1}>
          <FormField label="Complete Content" required error={errors.content} className="min-w-0">
            <Suspense
              fallback={
                <div className="rounded-lg border border-border p-10 text-center text-[13px] text-text-secondary">
                  Loading editor…
                </div>
              }
            >
              <BlogEditor
                ref={editorRef}
                value={form.content}
                onChange={(html) => setField('content', html)}
                placeholder="Write the complete package details…"
                upload={uploadPackageMedia}
              />
            </Suspense>
          </FormField>
        </FormSection>

        <ListEditor
          title="Destinations"
          description="Places or stops covered in this package."
          rows={destinations}
          onChange={setDestinations}
          placeholder="e.g. Dehradun"
          icon={MapPin}
          tone="text-primary"
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <ListEditor
            title="Include"
            description="What is included in the package."
            rows={includes}
            onChange={setIncludes}
            placeholder="e.g. Toll and parking"
            icon={CheckCircle2}
            tone="text-success"
          />
          <ListEditor
            title="Exclude"
            description="What is not included in the package."
            rows={excludes}
            onChange={setExcludes}
            placeholder="e.g. Meals"
            icon={XCircle}
            tone="text-danger"
          />
        </div>

        <FaqEditor faqs={faqs} onChange={setFaqs} errors={errors.faqs} />

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => navigate(backTo)}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Update Package' : 'Create Package'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default withFormReset(PackageForm)
