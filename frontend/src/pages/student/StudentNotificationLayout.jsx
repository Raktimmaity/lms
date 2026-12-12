import { useEffect, useReducer, useState } from 'react'
import { useSelector } from 'react-redux'
import { Outlet } from 'react-router-dom'
import toast from 'react-hot-toast'
import { io } from 'socket.io-client'
import { request } from '../../services/api.js'
import { StudentNotificationContext } from './StudentNotificationContext.js'

const endpoint = '/student/notifications'

export default function StudentNotificationLayout() {
  const csrfToken = useSelector((state) => state.auth.csrfToken)
  const [page, setPage] = useState(1)
  const [revision, retry] = useReducer((value) => value + 1, 0)
  const [result, setResult] = useState(null)
  const [markingAll, setMarkingAll] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    request(`${endpoint}?page=${page}`, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ page, data })
      },
      (error) => {
        if (!controller.signal.aborted) setResult({ page, error })
      },
    )
    return () => controller.abort()
  }, [page, revision, csrfToken])

  useEffect(() => {
    const api = new URL(import.meta.env.VITE_API_URL?.trim() || '/api', window.location.href)
    const socket = io(api.origin, {
      path: `${api.pathname.replace(/\/$/, '')}/socket.io`,
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      withCredentials: true,
    })
    let refreshTimer
    function scheduleRefresh() {
      clearTimeout(refreshTimer)
      refreshTimer = setTimeout(retry, 120)
    }
    function refreshWhenVisible() {
      if (document.visibilityState !== 'visible') return
      if (!socket.active) socket.connect()
      scheduleRefresh()
    }
    socket.on('notifications:ready', scheduleRefresh)
    socket.on('notifications:changed', (isNew) => {
      scheduleRefresh()
      if (isNew && document.visibilityState === 'visible') toast('New notification', { id: 'student-notification', icon: '🔔' })
    })
    document.addEventListener('visibilitychange', refreshWhenVisible)
    window.addEventListener('focus', refreshWhenVisible)
    window.addEventListener('pageshow', refreshWhenVisible)
    window.addEventListener('online', refreshWhenVisible)
    const fallback = setInterval(refreshWhenVisible, 60_000)
    return () => {
      clearTimeout(refreshTimer)
      clearInterval(fallback)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      window.removeEventListener('focus', refreshWhenVisible)
      window.removeEventListener('pageshow', refreshWhenVisible)
      window.removeEventListener('online', refreshWhenVisible)
      socket.disconnect()
    }
  }, [csrfToken])

  async function markRead(id, view) {
    const all = !id && !view
    if (all && markingAll) return
    if (all) setMarkingAll(true)
    try {
      const path = id ? `${endpoint}/${id}/read` : view ? `${endpoint}/views/${encodeURIComponent(view)}/read` : `${endpoint}/read-all`
      await request(path, { method: 'patch' })
      if (!id) {
        const readAt = new Date().toISOString()
        setResult((current) => {
          if (current !== result || !current?.data) return current
          const { data } = current
          return { ...current, data: {
            ...data,
            unread: all ? 0 : data.unread - (data.unreadByView?.[view] ?? 0),
            unreadByView: all ? {} : { ...data.unreadByView, [view]: 0 },
            items: data.items.map((item) => all || item.view === view ? { ...item, readAt: item.readAt ?? readAt } : item),
          } }
        })
      }
      retry()
    } catch (error) {
      toast.error(error.message)
    } finally {
      if (all) setMarkingAll(false)
    }
  }

  const current = result?.page === page ? result : null
  const notifications = {
    page, setPage, retry, markRead, markViewRead: (view) => markRead(undefined, view),
    data: current?.data, error: current?.error, loading: !current,
    unread: markingAll ? 0 : result?.data?.unread ?? 0,
    unreadByView: markingAll ? {} : result?.data?.unreadByView ?? {},
  }
  return <StudentNotificationContext.Provider value={notifications}><Outlet /></StudentNotificationContext.Provider>
}
