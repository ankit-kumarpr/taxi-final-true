import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAuth } from './AuthContext'
import {
  listNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification as apiDeleteNotification,
} from '../api/notifications'

const NotificationContext = createContext(null)

export function NotificationProvider({ children }) {
  const { isAuthenticated, bootstrapping } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (bootstrapping) return
    if (!isAuthenticated) {
      setNotifications([])
      setUnreadCount(0)
      return
    }
    setLoading(true)
    try {
      const [listJson, countJson] = await Promise.all([
        listNotifications({ limit: 30, page: 1 }),
        getUnreadCount(),
      ])
      setNotifications(Array.isArray(listJson.data) ? listJson.data : [])
      setUnreadCount(
        countJson.data?.unreadCount ?? listJson.unreadCount ?? 0
      )
    } catch {
      // keep last known
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated, bootstrapping])

  useEffect(() => {
    refresh()
    if (!isAuthenticated || bootstrapping) return undefined
    const id = setInterval(refresh, 45000)
    return () => clearInterval(id)
  }, [isAuthenticated, bootstrapping, refresh])

  const markRead = useCallback(async (id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    )
    setUnreadCount((c) => Math.max(0, c - 1))
    try {
      await markNotificationRead(id)
    } catch {
      refresh()
    }
  }, [refresh])

  const markAllRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    try {
      await markAllNotificationsRead()
    } catch {
      refresh()
    }
  }, [refresh])

  const remove = useCallback(async (id) => {
    const wasUnread = notifications.find((n) => n.id === id && !n.read)
    setNotifications((prev) => prev.filter((n) => n.id !== id))
    if (wasUnread) setUnreadCount((c) => Math.max(0, c - 1))
    try {
      await apiDeleteNotification(id)
    } catch {
      refresh()
    }
  }, [notifications, refresh])

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      refresh,
      markRead,
      markAllRead,
      remove,
    }),
    [notifications, unreadCount, loading, refresh, markRead, markAllRead, remove]
  )

  return (
    <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
  )
}

export function useNotifications() {
  const ctx = useContext(NotificationContext)
  return (
    ctx || {
      notifications: [],
      unreadCount: 0,
      loading: false,
      refresh: async () => {},
      markRead: async () => {},
      markAllRead: async () => {},
      remove: async () => {},
    }
  )
}
