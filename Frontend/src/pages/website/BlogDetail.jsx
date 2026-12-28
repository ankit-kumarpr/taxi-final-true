import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import ConfirmationDialog from '../../components/ui/ConfirmationDialog'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { deleteBlog, getBlog } from '../../api/blogs'
import { formatDateTime } from '../../utils/format'
import { sanitizeBlogHtml } from '../../utils/blog'

function Info({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">{label}</p>
      <p className="mt-1 text-[13px] text-text break-words whitespace-pre-line">{value || '—'}</p>
    </div>
  )
}

export default function BlogDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { addToast } = useToast()
  const [blog, setBlog] = useState(null)
  const [loading, setLoading] = useState(true)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const json = await getBlog(id)
        if (!cancelled) setBlog(json.data)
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
  }, [id, addToast, navigate])

  const html = useMemo(() => sanitizeBlogHtml(blog?.content), [blog?.content])

  if (loading || !blog) {
    return <div className="card p-10 text-center text-[13px] text-text-secondary">Loading…</div>
  }

  const faqs = Array.isArray(blog.faqs) ? blog.faqs : []

  return (
    <div>
      <PageHeader
        title={blog.mainHeading}
        subtitle={`/${blog.slug}`}
        actions={
          <>
            <Link to="/website/blogs" className="btn btn-secondary">
              <ArrowLeft size={14} /> Back
            </Link>
            {can('blogs.edit') ? (
              <Link to={`/website/blogs/${id}/edit`} className="btn btn-primary">
                <Pencil size={14} /> Edit
              </Link>
            ) : null}
            {can('blogs.delete') ? (
              <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={14} /> Delete
              </button>
            ) : null}
          </>
        }
      />

      <div className="space-y-4 max-w-6xl mx-auto w-full">
        <div className="card p-5">
          <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-border">
            <h3 className="text-[15px] font-semibold text-text">Overview</h3>
            <StatusBadge status={blog.status || 'ACTIVE'} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Info label="Main Heading" value={blog.mainHeading} />
            <Info label="Slug" value={blog.slug} />
            <div className="md:col-span-2">
              <Info label="Short Description" value={blog.shortDescription} />
            </div>
            <div className="md:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                Featured Image
              </p>
              {blog.featuredImage?.url ? (
                <a href={blog.featuredImage.url} target="_blank" rel="noreferrer" className="mt-2 block w-fit max-w-full">
                  <img
                    src={blog.featuredImage.url}
                    alt={blog.mainHeading}
                    className="max-h-80 max-w-full rounded-lg border border-border object-contain"
                  />
                </a>
              ) : (
                <p className="mt-1 text-[13px] text-text">—</p>
              )}
            </div>
            <Info label="Created" value={formatDateTime(blog.createdAt)} />
            <Info label="Last Updated" value={formatDateTime(blog.updatedAt)} />
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-[15px] font-semibold text-text mb-4 pb-3 border-b border-border">SEO Details</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Info label="Meta Title" value={blog.metaTitle} />
            <Info label="Canonical URL" value={blog.canonical} />
            <Info label="Meta Description" value={blog.metaDescription} />
            <Info label="Meta Keywords" value={blog.metaKeywords} />
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-[15px] font-semibold text-text mb-4 pb-3 border-b border-border">Content</h3>
          <div className="blog-content overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} />
        </div>

        <div className="card p-5">
          <h3 className="text-[15px] font-semibold text-text mb-4 pb-3 border-b border-border">
            FAQs ({faqs.length})
          </h3>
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
        </div>
      </div>

      <ConfirmationDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete Blog"
        message={`Delete "${blog.mainHeading}"?`}
        onConfirm={async () => {
          try {
            await deleteBlog(id)
            addToast('Blog deleted', 'success')
            navigate('/website/blogs', { replace: true })
          } catch (err) {
            addToast(err.message, 'error')
          }
        }}
      />
    </div>
  )
}
