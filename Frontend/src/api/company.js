import { apiRequest } from './client'

export function buildCompanyFormData({
  name,
  phone,
  email,
  website,
  gstNumber,
  defaultVendorSharePercent,
  termsAndConditions,
  registeredAddress,
  bankDetails,
  logoFile,
  qrCodeFile,
  removeLogo,
  removeQrCode,
}) {
  const fd = new FormData()
  if (name != null) fd.append('name', name)
  if (phone != null) fd.append('phone', phone)
  if (email != null) fd.append('email', email)
  if (website != null) fd.append('website', website)
  if (gstNumber != null) fd.append('gstNumber', gstNumber)
  if (defaultVendorSharePercent != null && defaultVendorSharePercent !== '') {
    fd.append('defaultVendorSharePercent', String(defaultVendorSharePercent))
  }
  if (termsAndConditions != null) fd.append('termsAndConditions', termsAndConditions)
  if (registeredAddress) fd.append('registeredAddress', JSON.stringify(registeredAddress))
  if (bankDetails) fd.append('bankDetails', JSON.stringify(bankDetails))
  if (logoFile) fd.append('logo', logoFile)
  if (qrCodeFile) fd.append('qrCode', qrCodeFile)
  if (removeLogo) fd.append('removeLogo', '1')
  if (removeQrCode) fd.append('removeQrCode', '1')
  return fd
}

export const getCompany = () => apiRequest('/admin/company')

/** Sidebar / favicon — any authenticated admin */
export const getCompanyBrand = () => apiRequest('/admin/company/brand')

export const saveCompany = (payload) => {
  const body = payload instanceof FormData ? payload : buildCompanyFormData(payload)
  return apiRequest('/admin/company', { method: 'PUT', body })
}

export const deleteCompanyLogo = () =>
  apiRequest('/admin/company/logo', { method: 'DELETE' })

export const deleteCompanyQrCode = () =>
  apiRequest('/admin/company/qr-code', { method: 'DELETE' })
