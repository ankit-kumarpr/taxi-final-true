import { apiRequest } from './client'

function toQuery(params = {}) {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    q.set(key, String(value))
  })
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const listBlogs = (params = {}) => apiRequest(`/admin/blogs/list${toQuery(params)}`)

export const getBlog = (id) => apiRequest(`/admin/blogs/details/${id}`)

export const createBlog = (body) => apiRequest('/admin/blogs/create', { method: 'POST', body })

export const updateBlog = (id, body) =>
  apiRequest(`/admin/blogs/update/${id}`, { method: 'PATCH', body })

export const changeBlogStatus = (id, status) =>
  apiRequest(`/admin/blogs/status/${id}`, { method: 'PATCH', body: { status } })

export const deleteBlog = (id) => apiRequest(`/admin/blogs/${id}`, { method: 'DELETE' })

export const uploadBlogMedia = (file) => {
  const fd = new FormData()
  fd.append('file', file)
  return apiRequest('/admin/blogs/upload', { method: 'POST', body: fd })
}
