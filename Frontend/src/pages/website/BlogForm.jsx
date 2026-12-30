import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowDown, ArrowLeft, ArrowUp, ImagePlus, Plus, Trash2 } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import FormSection from '../../components/ui/FormSection'
import FormField from '../../components/ui/FormField'
import { useToast } from '../../context/ToastContext'
import withFormReset from '../../components/ui/withFormReset'
import { createBlog, getBlog, updateBlog, uploadBlogMedia } from '../../api/blogs'
import { hasBlogContent, isValidCanonical, slugify } from '../../utils/blog'

const BlogEditor = lazy(() => import('../../components/ui/BlogEditor'))

const EMPTY = {
  metaTitle: '',
  metaDescription: '',
  metaKeywords: '',
  canonical: '',
  slug: '',
  mainHeading: '',
  shortDescription: '',
  content: '',
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

let faqSeq = 0
const newFaq = (faq = {}) => ({
  key: `faq-${++faqSeq}`,
  _id: faq._id,
  question: faq.question || '',
  answer: faq.answer || '',
})

function BlogForm({ resetForm }) {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { addToast } = useToast()
  const editorRef = useRef(null)

  const [form, setForm] = useState(EMPTY)
  const [faqs, setFaqs] = useState([])
  const [featuredImage, setFeaturedImage] = useState(null)
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const imageInputRef = useRef(null)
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
        const json = await getBlog(id)
        if (cancelled) return
        const b = json.data || {}
        setForm(Object.fromEntries(Object.keys(EMPTY).map((k) => [k, b[k] || ''])))
        setFaqs(Array.isArray(b.faqs) ? b.faqs.map(newFaq) : [])
        setFeaturedImage(b.featuredImage?.url ? b.featuredImage : null)
        setImageFile(null)
      } catch (err) {
        if (cancelled) return
        addToast(err.message || 'Failed to load blog', 'error')
        navigate('/website/blogs', { replace: true })
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, isEdit, addToast, navigate])

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(featuredImage?.url || '')
      return undefined
    }
    const objectUrl = URL.createObjectURL(imageFile)
    setImagePreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [imageFile, featuredImage])

  const pickImage = (file) => {
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) {
      setErrors((e) => ({ ...e, featuredImage: 'Use a JPG, PNG, WEBP, AVIF or GIF image' }))
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setErrors((e) => ({ ...e, featuredImage: 'Image must be 5 MB or smaller' }))
      return
    }
    setErrors((e) => ({ ...e, featuredImage: undefined }))
    setImageFile(file)
  }

  const removeImage = () => {
    setImageFile(null)
    setFeaturedImage(null)
    setErrors((e) => ({ ...e, featuredImage: undefined }))
  }

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const onHeadingChange = (value) => {
    setForm((f) => ({ ...f, mainHeading: value, slug: slugTouched ? f.slug : slugify(value) }))
    setErrors((e) => ({ ...e, mainHeading: undefined, slug: slugTouched ? e.slug : undefined }))
  }

  const updateFaq = (key, patch) =>
    setFaqs((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const moveFaq = (index, delta) =>
    setFaqs((rows) => {
      const next = [...rows]
      const target = index + delta
      if (target < 0 || target >= next.length) return rows
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })

  const addFaq = () => setFaqs((rows) => [...rows, newFaq()])

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    if (saving) return
    const content = editorRef.current?.getValue() ?? form.content
    const slug = slugify(form.slug || form.mainHeading)

    const e = {}
    if (!form.mainHeading.trim()) e.mainHeading = 'Main heading is required'
    if (!slug) e.slug = 'Slug is required'
    if (!isValidCanonical(form.canonical)) {
      e.canonical = 'Enter a valid http(s) URL or a path starting with /'
    }
    if (!hasBlogContent(content)) e.content = 'Content is required'

    const faqErrors = {}
    faqs.forEach((f) => {
      const q = f.question.trim()
      const a = f.answer.trim()
      if ((q || a) && (!q || !a)) faqErrors[f.key] = 'Both question and answer are required'
    })
    if (Object.keys(faqErrors).length) e.faqs = faqErrors

    setErrors(e)
    if (Object.keys(e).length) {
      addToast('Please fix the highlighted fields', 'error')
      return
    }

    const payload = {
      metaTitle: form.metaTitle.trim(),
      metaDescription: form.metaDescription.trim(),
      metaKeywords: form.metaKeywords.trim(),
      canonical: form.canonical.trim(),
      slug,
      mainHeading: form.mainHeading.trim(),
      shortDescription: form.shortDescription.trim(),
      content,
      faqs: faqs
        .filter((f) => f.question.trim() && f.answer.trim())
        .map((f) => ({
          ...(f._id ? { _id: f._id } : {}),
          question: f.question.trim(),
          answer: f.answer.trim(),
        })),
    }

    setSaving(true)
    try {
      let image = featuredImage
      if (imageFile) {
        const uploaded = await uploadBlogMedia(imageFile)
        image = { url: uploaded.data.url, originalName: uploaded.data.name || imageFile.name }
        setFeaturedImage(image)
        setImageFile(null)
      }
      payload.featuredImage = image
        ? { url: image.url, originalName: image.originalName || '' }
        : null
      isEdit ? await updateBlog(id, payload) : await createBlog(payload)
      addToast(isEdit ? 'Blog updated' : 'Blog created', 'success')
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

  const backTo = isEdit ? `/website/blogs/${id}` : '/website/blogs'

  return (
    <div>
      <PageHeader
        title={isEdit ? 'Edit Blog' : 'Add Blog'}
        subtitle="Fill in the blog content, SEO details and FAQs."
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => navigate(backTo)}>
            <ArrowLeft size={14} /> Back
          </button>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-4 max-w-6xl mx-auto w-full" noValidate>
        <FormSection title="Blog Details" columns={2}>
          <FormField label="Main Heading" name="mainHeading" required error={errors.mainHeading}>
            <input
              id="mainHeading"
              className="form-input"
              maxLength={300}
              value={form.mainHeading}
              onChange={(e) => onHeadingChange(e.target.value)}
              placeholder="e.g. Best places to visit in Goa"
            />
          </FormField>
          <FormField
            label="Slug"
            name="slug"
            required
            error={errors.slug}
            helper="Used in the blog URL. Generated from the main heading."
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
              placeholder="best-places-to-visit-in-goa"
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
              placeholder="A brief summary shown on blog listings"
            />
          </FormField>
          <FormField
            label="Featured Image"
            className="md:col-span-2"
            error={errors.featuredImage}
            helper="JPG, PNG, WEBP, AVIF or GIF. Max 5 MB."
          >
            <input
              ref={imageInputRef}
              type="file"
              accept={IMAGE_TYPES.join(',')}
              className="hidden"
              aria-label="Featured Image"
              onChange={(e) => {
                pickImage(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            {imagePreview ? (
              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <img
                  src={imagePreview}
                  alt="Featured image preview"
                  className="w-full sm:w-72 aspect-video object-cover rounded-lg border border-border bg-surface-muted"
                />
                <div className="flex flex-col gap-2 min-w-0">
                  <p className="text-[12px] text-text-secondary truncate">
                    {imageFile?.name || featuredImage?.originalName || 'Featured image'}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={saving}
                      onClick={() => imageInputRef.current?.click()}
                    >
                      <ImagePlus size={14} /> Change
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm text-danger"
                      disabled={saving}
                      onClick={removeImage}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="w-full rounded-lg border-[1.5px] border-dashed border-[#9B9BB0] bg-surface-muted py-8 flex flex-col items-center gap-2 text-text-secondary hover:border-primary hover:text-primary transition-colors"
                onClick={() => imageInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  pickImage(e.dataTransfer.files?.[0])
                }}
              >
                <ImagePlus size={24} />
                <span className="text-[13px] font-medium">Click or drop an image to upload</span>
              </button>
            )}
          </FormField>
        </FormSection>

        <FormSection title="SEO Details" columns={2}>
          <FormField label="Meta Title" name="metaTitle" helper={`${form.metaTitle.length}/200`}>
            <input
              id="metaTitle"
              className="form-input"
              maxLength={200}
              value={form.metaTitle}
              onChange={(e) => setField('metaTitle', e.target.value)}
              placeholder="Title shown in search results"
            />
          </FormField>
          <FormField label="Canonical URL" name="canonical" error={errors.canonical}>
            <input
              id="canonical"
              className="form-input"
              maxLength={2000}
              value={form.canonical}
              onChange={(e) => setField('canonical', e.target.value)}
              placeholder="https://example.com/blog/your-slug"
            />
          </FormField>
          <FormField
            label="Meta Description"
            name="metaDescription"
            className="md:col-span-2"
            helper={`${form.metaDescription.length}/500`}
          >
            <textarea
              id="metaDescription"
              className="form-textarea"
              maxLength={500}
              value={form.metaDescription}
              onChange={(e) => setField('metaDescription', e.target.value)}
              placeholder="Description shown in search results"
            />
          </FormField>
          <FormField
            label="Meta Keywords"
            name="metaKeywords"
            className="md:col-span-2"
            helper="Separate keywords with commas"
          >
            <input
              id="metaKeywords"
              className="form-input"
              maxLength={1000}
              value={form.metaKeywords}
              onChange={(e) => setField('metaKeywords', e.target.value)}
              placeholder="taxi service, cab booking, outstation cabs"
            />
          </FormField>
        </FormSection>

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
              />
            </Suspense>
          </FormField>
        </FormSection>

        <div className="card p-5">
          <div className="flex items-center justify-between gap-3 mb-1 pb-3 border-b border-border">
            <div>
              <h3 className="text-[15px] font-semibold text-text">FAQs</h3>
              <p className="text-[12px] text-text-secondary mt-0.5">
                Add as many questions and answers as you need.
              </p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={addFaq}>
              <Plus size={14} /> Add FAQ
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {faqs.length === 0 ? (
              <p className="text-[13px] text-text-secondary">No FAQs yet. Click Add FAQ to create one.</p>
            ) : null}
            {faqs.map((faq, index) => (
              <div key={faq.key} className="rounded-lg border border-border bg-surface-muted p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-text">FAQ {index + 1}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm !px-2"
                      disabled={index === 0}
                      onClick={() => moveFaq(index, -1)}
                      aria-label={`Move FAQ ${index + 1} up`}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm !px-2"
                      disabled={index === faqs.length - 1}
                      onClick={() => moveFaq(index, 1)}
                      aria-label={`Move FAQ ${index + 1} down`}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm !px-2 text-danger"
                      onClick={() => setFaqs((rows) => rows.filter((r) => r.key !== faq.key))}
                      aria-label={`Remove FAQ ${index + 1}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <FormField label="Question" name={`${faq.key}-q`}>
                  <input
                    id={`${faq.key}-q`}
                    className="form-input"
                    maxLength={500}
                    value={faq.question}
                    onChange={(e) => updateFaq(faq.key, { question: e.target.value })}
                    placeholder="Enter the question"
                  />
                </FormField>
                <FormField label="Answer" name={`${faq.key}-a`} error={errors.faqs?.[faq.key]}>
                  <textarea
                    id={`${faq.key}-a`}
                    className="form-textarea"
                    maxLength={5000}
                    value={faq.answer}
                    onChange={(e) => updateFaq(faq.key, { answer: e.target.value })}
                    placeholder="Enter the answer"
                  />
                </FormField>
              </div>
            ))}
            {faqs.length > 0 ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={addFaq}>
                <Plus size={14} /> Add another FAQ
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => navigate(backTo)}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Update Blog' : 'Create Blog'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default withFormReset(BlogForm)
