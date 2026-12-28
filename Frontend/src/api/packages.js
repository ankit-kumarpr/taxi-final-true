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

export const listPackages = (params = {}) => apiRequest(`/admin/packages/list${toQuery(params)}`)

export const getPackage = (id) => apiRequest(`/admin/packages/details/${id}`)

export const createPackage = (body) =>
  apiRequest('/admin/packages/create', { method: 'POST', body })

export const updatePackage = (id, body) =>
  apiRequest(`/admin/packages/update/${id}`, { method: 'PATCH', body })

export const changePackageStatus = (id, status) =>
  apiRequest(`/admin/packages/status/${id}`, { method: 'PATCH', body: { status } })

export const deletePackage = (id) => apiRequest(`/admin/packages/${id}`, { method: 'DELETE' })

export const uploadPackageMedia = (file) => {
  const fd = new FormData()
  fd.append('file', file)
  return apiRequest('/admin/packages/upload', { method: 'POST', body: fd })
}
