self.addEventListener('push', (event) => {
  let notification = {}
  try {
    notification = event.data?.json() ?? {}
  } catch {
    // A malformed payload can still show a generic inbox notification.
  }
  event.waitUntil(self.registration.showNotification(notification.title || 'New LMS notification', {
    body: 'Open Lexora to view your notification.',
    icon: '/app-icon-192.png',
    ...(notification.id && { tag: `lexora-${notification.id}` }),
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const inbox = new URL('/student?view=notifications', self.location.origin)
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const studentPortal = windows.find((client) => {
      const url = new URL(client.url)
      return url.origin === inbox.origin && url.pathname === '/student'
    })
    if (studentPortal) {
      const opened = await studentPortal.navigate(inbox.href)
      if (opened) return opened.focus()
    }
    return self.clients.openWindow(inbox.href)
  })())
})
