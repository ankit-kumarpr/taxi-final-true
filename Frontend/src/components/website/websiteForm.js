export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export function validateImage(file) {
  if (!IMAGE_TYPES.includes(file.type)) return 'Use a JPG, PNG, WEBP, AVIF or GIF image'
  if (file.size > MAX_IMAGE_BYTES) return 'Image must be 5 MB or smaller'
  return ''
}

export const toImagePayload = (image) =>
  image?.url ? { url: image.url, originalName: image.originalName || '' } : null

export async function uploadImage(upload, file) {
  const json = await upload(file)
  return { url: json.data.url, originalName: json.data.name || file.name }
}

let seq = 0
export const rowKey = (prefix = 'row') => `${prefix}-${++seq}`

export const toGalleryItems = (images) =>
  (Array.isArray(images) ? images : [])
    .filter((img) => img?.url)
    .map((img) => ({ key: rowKey('img'), url: img.url, originalName: img.originalName || '' }))

export const newFaq = (faq = {}) => ({
  key: rowKey('faq'),
  _id: faq._id,
  question: faq.question || '',
  answer: faq.answer || '',
})

export function validateFaqs(faqs) {
  const errors = {}
  faqs.forEach((f) => {
    const q = f.question.trim()
    const a = f.answer.trim()
    if ((q || a) && (!q || !a)) errors[f.key] = 'Both question and answer are required'
  })
  return Object.keys(errors).length ? errors : null
}

export const toFaqPayload = (faqs) =>
  faqs
    .filter((f) => f.question.trim() && f.answer.trim())
    .map((f) => ({
      ...(f._id ? { _id: f._id } : {}),
      question: f.question.trim(),
      answer: f.answer.trim(),
    }))

export const toRows = (list) =>
  (Array.isArray(list) ? list : []).map((value) => ({ key: rowKey(), value: value || '' }))

export const fromRows = (rows) => rows.map((r) => r.value.trim()).filter(Boolean)
