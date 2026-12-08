import { apiRequest, API_URL, getAccessToken } from './client'

function toQuery(params = {}) {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    q.set(key, String(value))
  })
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const PAID_TO_OPTIONS = [
  { value: 'COMPANY', label: 'Company' },
  { value: 'DRIVER', label: 'Driver' },
]

export const PAYMENT_METHOD_OPTIONS = [
  { value: 'RAZORPAY', label: 'Razorpay' },
  { value: 'UPI', label: 'UPI' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
  { value: 'CASH', label: 'Cash' },
  { value: 'CARD', label: 'Card' },
  { value: 'OTHER', label: 'Other' },
]

export const EXPENSE_CATEGORY_OPTIONS = [
  { value: 'FUEL', label: 'Fuel' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'SALARY', label: 'Salary' },
  { value: 'VENDOR_PAYOUT', label: 'Vendor payout' },
  { value: 'OFFICE', label: 'Office' },
  { value: 'RENT', label: 'Rent' },
  { value: 'REFUND', label: 'Refund' },
  { value: 'OTHER', label: 'Other' },
]

export const RECEIPT_CATEGORY_OPTIONS = [
  { value: 'DRIVER_DEPOSIT', label: 'Driver deposit / cash in' },
  { value: 'CUSTOMER_RECEIPT', label: 'Customer receipt (manual)' },
  { value: 'OTHER', label: 'Other receipt' },
]

export const getDayBook = (params = {}) =>
  apiRequest(`/admin/accounts/day-book${toQuery(params)}`)

export const setDayBookOpening = (body) =>
  apiRequest(`/admin/accounts/day-book/opening`, { method: 'POST', body })

export const createDayBookReceipt = (body) =>
  apiRequest(`/admin/accounts/day-book/receipt`, { method: 'POST', body })

export const createDayBookExpense = (body) =>
  apiRequest(`/admin/accounts/day-book/expense`, { method: 'POST', body })

export const updateDayBookEntry = (id, body = {}) =>
  apiRequest(`/admin/accounts/day-book/entries/${id}`, { method: 'PATCH', body })

export const deleteDayBookEntry = (id) =>
  apiRequest(`/admin/accounts/day-book/entries/${id}`, { method: 'DELETE' })

export const voidDayBookEntry = (id, body = {}) =>
  apiRequest(`/admin/accounts/day-book/entries/${id}/void`, { method: 'POST', body })

export const syncDayBook = () =>
  apiRequest(`/admin/accounts/day-book/sync`, { method: 'POST', body: {} })

export const listAllPayments = (params = {}) =>
  apiRequest(`/admin/payments${toQuery(params)}`)

export const voidPayment = (id, body = {}) =>
  apiRequest(`/admin/payments/${id}/void`, { method: 'POST', body })

export const getAccountsDashboard = (params = {}) =>
  apiRequest(`/admin/accounts/dashboard${toQuery(params)}`)

export const listOutstanding = (params = {}) =>
  apiRequest(`/admin/accounts/outstanding${toQuery(params)}`)

export const getSplitSummary = (params = {}) =>
  apiRequest(`/admin/accounts/split-summary${toQuery(params)}`)

export const getAccountsReports = (params = {}) =>
  apiRequest(`/admin/accounts/reports${toQuery(params)}`)

export async function exportPaymentsCsv(params = {}) {
  const token = getAccessToken()
  const res = await fetch(`${API_URL}/admin/accounts/export/payments.csv${toQuery(params)}`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'text/csv',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  if (!res.ok) {
    const json = await res.json().catch(() => ({}))
    const err = new Error(json.message || 'Export failed')
    err.status = res.status
    throw err
  }

  const blob = await res.blob()
  const disposition = res.headers.get('Content-Disposition') || ''
  const match = disposition.match(/filename="?([^"]+)"?/i)
  const filename = match?.[1] || `payments-${new Date().toISOString().slice(0, 10)}.csv`

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return filename
}
