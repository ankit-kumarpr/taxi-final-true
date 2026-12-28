import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Pencil, Trash2, X } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import ConfirmationDialog from '../../components/ui/ConfirmationDialog'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { deletePackage, getPackage } from '../../api/packages'
import { formatCurrency, formatDateTime } from '../../utils/format'
import { sanitizeBlogHtml } from '../../utils/blog'

function Info({ label, value, className = '' }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">{label}</p>
      <p className="mt-1 text-[13px] text-text break-words whitespace-pre-line">{value || '—'}</p>
    </div>
  )
}

function Section({ title, aside, children }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-border">
        <h3 className="text-[15px] font-semibold text-text">{title}</h3>
        {aside}
      </div>
      {children}
    </div>
  )
}

function ItemList({ items, icon: Icon, tone }) {
  if (!items.length) return <p className="text-[13px] text-text-secondary">Nothing added.</p>
  return (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={`${index}-${item}`} className="flex items-start gap-2 text-[13px] text-text">
          <Icon size={15} className={`mt-0.5 shrink-0 ${tone}`} />
          <span className="break-words min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  )
}

const list = (value) => (Array.isArray(value) ? value : [])

export default function PackageDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { addToast } = useToast()
  const [pkg, setPkg] = useState(null)
  const [loading, setLoading] = useState(true)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const json = await getPackage(id)
        if (!cancelled) setPkg(json.data)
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
  }, [id, addToast, navigate])

  const html = useMemo(() => sanitizeBlogHtml(pkg?.content), [pkg?.content])

  if (loading || !pkg) {
    return <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
  }

  const faqs = list(pkg.faqs)
  const gallery = list(pkg.galleryImages)
  const destinations = list(pkg.destinations)

  return (
    <div>
      <PageHeader
        title={pkg.mainHeading}
        subtitle={`/${pkg.slug}`}
        actions={
          <>
            <Link to="/website/packages" className="btn btn-secondary">
              <ArrowLeft size={14} /> Back
            </Link>
            {can('packages.edit') ? (
              <Link to={`/website/packages/${id}/edit`} className="btn btn-primary">
                <Pencil size={14} /> Edit
              </Link>
            ) : null}
            {can('packages.delete') ? (
              <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={14} /> Delete
              </button>
            ) : null}
          </>
        }
      />

      <div className="space-y-4 max-w-6xl mx-auto w-full">
        <Section title="Overview" aside={<StatusBadge status={pkg.status || 'ACTIVE'} />}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Info label="Main Heading" value={pkg.mainHeading} />
            <Info label="Slug" value={pkg.slug} />
            <Info label="Starting Price" value={formatCurrency(pkg.priceFrom)} />
            <Info label="From" value={pkg.fromLocation} />
            <Info label="To" value={pkg.toLocation} />
            <Info label="Distance" value={pkg.distance} />
            <Info label="Duration" value={pkg.duration} />
            <Info label="Created" value={formatDateTime(pkg.createdAt)} />
            <Info label="Last Updated" value={formatDateTime(pkg.updatedAt)} />
            <Info label="Short Description" value={pkg.shortDescription} className="md:col-span-3" />
            <div className="md:col-span-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                Destinations
              </p>
              {destinations.length ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {destinations.map((d, i) => (
                    <span key={`${i}-${d}`} className="px-2.5 py-1 rounded-full bg-primary-light text-primary text-[12px] font-medium">
                      {d}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-[13px] text-text">—</p>
              )}
            </div>
          </div>
        </Section>

        <Section title="Images">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">Main Image</p>
          {pkg.mainImage?.url ? (
            <a href={pkg.mainImage.url} target="_blank" rel="noreferrer" className="mt-2 block w-fit max-w-full">
              <img
                src={pkg.mainImage.url}
                alt={pkg.mainHeading}
                className="max-h-80 max-w-full rounded-lg border border-border object-contain"
              />
            </a>
          ) : (
            <p className="mt-1 text-[13px] text-text">—</p>
          )}
          {gallery.length ? (
            <>
              <p className="mt-5 text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                Gallery Images
              </p>
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                {gallery.map((img, i) => (
                  <a key={img._id || `${i}-${img.url}`} href={img.url} target="_blank" rel="noreferrer">
                    <img
                      src={img.url}
                      alt={`${pkg.mainHeading} ${i + 1}`}
                      loading="lazy"
                      className="w-full aspect-square object-cover rounded-lg border border-border"
                    />
                  </a>
                ))}
              </div>
            </>
          ) : null}
        </Section>

        <Section title="SEO Details">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Info label="Meta Title" value={pkg.metaTitle} />
            <Info label="Canonical URL" value={pkg.canonical} />
            <Info label="Meta Description" value={pkg.metaDescription} />
            <Info label="Meta Keywords" value={pkg.metaKeywords} />
          </div>
        </Section>

        <Section title="Content">
          <div className="blog-content overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} />
        </Section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Section title="Include">
            <ItemList items={list(pkg.includes)} icon={Check} tone="text-success" />
          </Section>
          <Section title="Exclude">
            <ItemList items={list(pkg.excludes)} icon={X} tone="text-danger" />
          </Section>
        </div>

        <Section title={`FAQs (${faqs.length})`}>
          {faqs.length ? (
            <div className="space-y-3">
              {faqs.map((faq, index) => (
                <div key={faq._id || index} className="rounded-lg border border-border bg-surface-muted p-4">
                  <p className="text-[13px] font-semibold text-text">
                    {index + 1}. {faq.question}
                  </p>
                  <p className="mt-1 text-[13px] text-text-secondary whitespace-pre-line">{faq.answer}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-text-secondary">No FAQs added.</p>
          )}
        </Section>
      </div>

      <ConfirmationDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete Package"
        message={`Delete "${pkg.mainHeading}"?`}
        onConfirm={async () => {
          try {
            await deletePackage(id)
            addToast('Package deleted', 'success')
            navigate('/website/packages', { replace: true })
          } catch (err) {
            addToast(err.message, 'error')
          }
        }}
      />
    </div>
  )
}
