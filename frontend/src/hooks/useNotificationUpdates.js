import { API_URL } from '../config/apiUrl.js'
import { useEffect, useEffectEvent } from 'react'
import toast from 'react-hot-toast'
import { io } from 'socket.io-client'

const connections = new Map()
const supportMessages = {
  bug: 'New bug report',
  feedback: 'New app feedback',
  suggestion: 'New feature suggestion',
  status: 'Your support submission was updated',
}

function connect(sessionKey) {
  let connection = connections.get(sessionKey)
  if (!connection) {
    const api = new URL(API_URL, window.location.href)
    const socket = io(api.origin, {
      path: `${api.pathname.replace(/\/$/, '')}/socket.io`,
      // Render's static-site rewrite does not proxy WebSockets, so production uses HTTP long-polling.
      transports: import.meta.env.DEV ? ['websocket', 'polling'] : ['polling'],
      tryAllTransports: true,
      withCredentials: true,
    })
    connection = { socket, listeners: 0 }
    connections.set(sessionKey, connection)
  }
  connection.listeners++
  return connection
}

export function useNotificationUpdates(sessionKey, retry, channel = 'notifications') {
  const refresh = useEffectEvent(retry)
  useEffect(() => {
    if (!sessionKey) return
    const connection = connect(sessionKey)
    const { socket } = connection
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
    function onChange(event) {
      scheduleRefresh()
      const message = channel === 'support' ? supportMessages[event]
        : channel === 'announcements' ? event && 'New announcement' : event && 'New notification'
      if (message && document.visibilityState === 'visible') toast(message, { id: `${channel}-notification`, icon: '🔔' })
    }
    socket.on(`${channel}:changed`, onChange)
    if (socket.connected) scheduleRefresh()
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
      socket.off('notifications:ready', scheduleRefresh)
      socket.off(`${channel}:changed`, onChange)
      if (--connection.listeners === 0) {
        connections.delete(sessionKey)
        socket.disconnect()
      }
    }
  }, [sessionKey, channel])
}
