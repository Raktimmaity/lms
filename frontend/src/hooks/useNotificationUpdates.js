import { useEffect, useEffectEvent } from 'react'
import toast from 'react-hot-toast'
import { io } from 'socket.io-client'

export function useNotificationUpdates(sessionKey, retry) {
  const refresh = useEffectEvent(retry)
  useEffect(() => {
    if (!sessionKey) return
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
      refreshTimer = setTimeout(refresh, 120)
    }
    function refreshWhenVisible() {
      if (document.visibilityState !== 'visible') return
      if (!socket.active) socket.connect()
      scheduleRefresh()
    }
    socket.on('notifications:ready', scheduleRefresh)
    socket.on('notifications:changed', (isNew) => {
      scheduleRefresh()
      if (isNew && document.visibilityState === 'visible') toast('New notification', { id: 'portal-notification', icon: '🔔' })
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
  }, [sessionKey])
}
