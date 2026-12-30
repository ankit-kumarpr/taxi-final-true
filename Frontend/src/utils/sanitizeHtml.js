import DOMPurify from 'dompurify'

/** Allow safe rich-text tags only (company terms, etc.). */
export function sanitizeHtml(dirty) {
  return DOMPurify.sanitize(String(dirty || ''), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'link'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'style'],
  })
}
