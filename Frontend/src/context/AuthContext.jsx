import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { loginApi, logoutApi, getMeApi } from '../api/auth'
import { clearAccessToken, getAccessToken } from '../api/client'
import { hasPermission, hasAllPermissions } from '../auth/permissions'

const AuthContext = createContext(null)
const USER_KEY = 'trueway_auth_user'

function loadUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveUser(user) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
  else localStorage.removeItem(USER_KEY)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (getAccessToken() ? loadUser() : null))
  const [bootstrapping, setBootstrapping] = useState(() => Boolean(getAccessToken()))
  const [authError, setAuthError] = useState(null)

  const applySession = useCallback((nextUser) => {
    setUser(nextUser)
    saveUser(nextUser)
  }, [])

  const clearSession = useCallback(() => {
    clearAccessToken()
    saveUser(null)
    setUser(null)
  }, [])

  // Rehydrate / validate session on boot
  useEffect(() => {
    let cancelled = false
    const token = getAccessToken()
    if (!token) {
      setBootstrapping(false)
      return undefined
    }

    ;(async () => {
      try {
        const me = await getMeApi()
        if (!cancelled) {
          applySession(me)
          setAuthError(null)
        }
      } catch {
        if (!cancelled) clearSession()
      } finally {
        if (!cancelled) setBootstrapping(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [applySession, clearSession])

  const login = useCallback(async (email, password) => {
    setAuthError(null)
    const { user: nextUser } = await loginApi(email, password)
    applySession(nextUser)
    return nextUser
  }, [applySession])

  const logout = useCallback(async () => {
    await logoutApi()
    clearSession()
  }, [clearSession])

  const refreshUser = useCallback(async () => {
    const me = await getMeApi()
    applySession(me)
    return me
  }, [applySession])

  const value = useMemo(
    () => ({
      user,
      bootstrapping,
      authError,
      isAuthenticated: Boolean(user && getAccessToken()),
      isSuperAdmin: Boolean(user?.isSuperAdmin),
      permissions: user?.permissions || [],
      login,
      logout,
      refreshUser,
      can: (keys) => hasPermission(user, keys),
      canAll: (keys) => hasAllPermissions(user, keys),
      setAuthError,
    }),
    [user, bootstrapping, authError, login, logout, refreshUser]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
