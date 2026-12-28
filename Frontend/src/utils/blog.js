import DOMPurify from 'dompurify'

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200)
    .replace(/-+$/g, '')
}

export function isValidCanonical(value) {
  const v = String(value || '').trim()
  if (!v) return true
  if (v.startsWith('/') && !v.startsWith('//')) return !/\s/.test(v)
  try {
    const url = new URL(v)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

const EMBED_SRC =
  /^(https?:)?\/\/(((www|m|music)\.)?youtube(-nocookie)?\.com\/embed\/|player\.vimeo\.com\/video\/)/i

const purifier = DOMPurify(window)
purifier.addHook('uponSanitizeElement', (node, data) => {
  if (data.tagName === 'iframe' && !EMBED_SRC.test(node.getAttribute('src') || '')) {
    node.parentNode?.removeChild(node)
  }
})

export function sanitizeBlogHtml(dirty) {
  return purifier.sanitize(String(dirty || ''), {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['iframe'],
    ADD_ATTR: ['target', 'allowfullscreen', 'frameborder', 'allow'],
    FORBID_TAGS: ['script', 'object', 'embed', 'form', 'input', 'link', 'style'],
  })
}

export function hasBlogContent(html) {
  const value = String(html || '')
  if (/<(img|video|audio|iframe|hr|table)\b/i.test(value)) return true
  const doc = new DOMParser().parseFromString(value, 'text/html')
  return Boolean((doc.body.textContent || '').replace(/\u00a0/g, ' ').trim())
}
