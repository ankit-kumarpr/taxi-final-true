const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4500/api/v1'

let refreshPromise = null
/** Session marker for UI only — real auth is httpOnly cookies */
let sessionLive = false

const LEGACY_TOKEN_KEY = 'trueway_access_token'
const LEGACY_USER_KEY = 'trueway_auth_user'

export function scrubLegacyAuthStorage() {
  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY)
    localStorage.removeItem(LEGACY_USER_KEY)
    sessionStorage.removeItem(LEGACY_TOKEN_KEY)
    sessionStorage.removeItem(LEGACY_USER_KEY)
  } catch {
    /* private mode */
  }
}

export function getAccessToken() {
  return null
}

export function setAccessToken() {
  /* no-op — access token is httpOnly cookie */
}

export function clearAccessToken() {
  sessionLive = false
}

export function markSessionLive(live = true) {
  sessionLive = Boolean(live)
}

export function hasSessionMarker() {
  return sessionLive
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
    if (!res.ok || !json.success) {
      sessionLive = false
      const err = new Error(json.message || 'Session expired')
      err.status = res.status
      err.code = json.code || 'SESSION_EXPIRED'
      throw err
    }
    sessionLive = true
    return true
  })()

  try {
    return await refreshPromise
  } finally {
    refreshPromise = null
  }
}

/** Page reload: refresh cookie → new access cookie */
export async function bootstrapAccessToken() {
  scrubLegacyAuthStorage()
  try {
    await refreshAccessToken()
    return true
  } catch {
    sessionLive = false
    return null
  }
}

/**
 * Authenticated fetch with cookie session + one refresh retry.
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

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: payload,
    credentials: 'include',
    signal,
  })

  if (res.status === 401 && auth && retry) {
    const code = await peekErrorCode(res)
    const shouldRefresh =
      code === 'TOKEN_EXPIRED' ||
      code === 'TOKEN_INVALID' ||
      code === 'SESSION_REVOKED' ||
      code == null ||
      code === 'SESSION_EXPIRED'
    if (shouldRefresh) {
      try {
        await refreshAccessToken()
        return apiRequest(path, { ...options, retry: false })
      } catch {
        sessionLive = false
        try {
          window.dispatchEvent(new CustomEvent('auth:session-expired'))
        } catch {
          /* ignore */
        }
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

  if (auth) sessionLive = true
  return json
}

/** Binary download (PDF/XLSX) with same cookie + refresh behaviour */
export async function authFetch(url, options = {}) {
  const { retry = true, headers: customHeaders = {}, ...rest } = options
  const res = await fetch(url, {
    ...rest,
    credentials: 'include',
    headers: {
      ...customHeaders,
    },
  })

  if (res.status === 401 && retry) {
    try {
      await refreshAccessToken()
      return authFetch(url, { ...options, retry: false })
    } catch {
      sessionLive = false
      try {
        window.dispatchEvent(new CustomEvent('auth:session-expired'))
      } catch {
        /* ignore */
      }
      const err = new Error('Session expired. Please login again.')
      err.status = 401
      err.code = 'SESSION_EXPIRED'
      throw err
    }
  }

  return res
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
