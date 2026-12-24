self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('push', (event) => {
  let notification = {}
  try {
    notification = event.data?.json() ?? {}
  } catch {
    // A malformed payload can still show a generic inbox notification.
  }
  const api = new URL(self.location.href).searchParams.get('api') || '/api'
  const icon = /^[a-f\d]{24}$/i.test(notification.organizationId ?? '')
    ? new URL(`${api.replace(/\/+$/, '')}/organizations/${notification.organizationId}/notification-logo`, self.location.origin).href
    : undefined
  event.waitUntil(self.registration.showNotification(notification.organizationName || 'Student notifications', {
    body: [notification.title, notification.detail].filter(Boolean).join('\n') || 'You have a new notification.',
    ...(icon && { icon }),
    data: { audience: notification.audience },
    ...(notification.id && { tag: `lexora-${notification.id}` }),
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const portal = event.notification.data?.audience === 'teacher' ? '/organization/dashboard' : '/student'
  const inbox = new URL(`${portal}?view=notifications`, self.location.origin)
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const portalWindow = windows.find((client) => {
      const url = new URL(client.url)
      return url.origin === inbox.origin && url.pathname === portal
    })
    if (portalWindow) {
      if (portalWindow.url === inbox.href) return portalWindow.focus()
      const opened = await portalWindow.navigate(inbox.href).catch(() => null)
      if (opened) return opened.focus()
    }
    return self.clients.openWindow(inbox.href)
  })())
})
