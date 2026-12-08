const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4500/api/v1'
const TOKEN_KEY = 'trueway_access_token'

let accessToken = localStorage.getItem(TOKEN_KEY) || null
let refreshPromise = null

export function getAccessToken() {
  return accessToken
}

export function setAccessToken(token) {
  accessToken = token || null
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export function clearAccessToken() {
  setAccessToken(null)
}

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const res = await fetch(`${API_URL}/auth/refresh-token`, {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success || !json.data?.accessToken) {
      clearAccessToken()
      const err = new Error(json.message || 'Session expired')
      err.status = res.status
      err.code = json.code || 'SESSION_EXPIRED'
      throw err
    }
    setAccessToken(json.data.accessToken)
    return json.data.accessToken
  })()

  try {
    return await refreshPromise
  } finally {
    refreshPromise = null
  }
}

/**
 * Secure fetch wrapper — JWT + cookie refresh, no axios.
 */
export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    auth = true,
    headers: customHeaders = {},
    retry = true,
    signal,
  } = options

  const headers = {
    Accept: 'application/json',
    ...customHeaders,
  }

  let payload = body
  if (body != null && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  if (auth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: payload,
    credentials: 'include',
    signal,
  })

  if (res.status === 401 && auth && retry) {
    const code = await peekErrorCode(res)
    // Refresh once for expired/missing-token style 401s (not upstream SMTP/Cloudinary)
    const shouldRefresh =
      code === 'TOKEN_EXPIRED' ||
      code === 'TOKEN_INVALID' ||
      code == null ||
      code === 'SESSION_EXPIRED'
    if (shouldRefresh) {
      try {
        await refreshAccessToken()
        return apiRequest(path, { ...options, retry: false })
      } catch {
        clearAccessToken()
        throwObject({
          message: 'Session expired. Please login again.',
          status: 401,
          code: 'SESSION_EXPIRED',
        })
      }
    }
  }

  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.success === false) {
    throwObject({
      message: json.message || `Request failed (${res.status})`,
      status: res.status,
      code: json.code,
      data: json,
    })
  }

  return json
}

async function peekErrorCode(res) {
  try {
    const clone = res.clone()
    const json = await clone.json()
    return json?.code
  } catch {
    return null
  }
}

function throwObject({ message, status, code, data }) {
  const err = new Error(message)
  err.status = status
  err.code = code
  err.data = data
  throw err
}

export { API_URL }
