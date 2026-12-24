import { useEffect, useState } from 'react'
import { BellRing } from 'lucide-react'
import { Action } from '../../components/admin/ui.jsx'
import { request } from '../../services/api.js'

const compactAction = 'min-h-10 rounded-lg border border-border px-2.5 text-xs font-semibold hover:bg-primary-light disabled:opacity-50'

function applicationServerKey(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))
}

function usesOldKey(subscription, publicKey) {
  const previous = subscription?.options?.applicationServerKey
  if (!previous) return false
  const supplied = new Uint8Array(previous)
  const expected = applicationServerKey(publicKey)
  return supplied.length !== expected.length || supplied.some((byte, index) => byte !== expected[index])
}

export default function BrowserPushControls({ endpoint = '/student/notifications/push' }) {
  const [setup, setSetup] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [testAccepted, setTestAccepted] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const supported = window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

  useEffect(() => {
    if (!supported) return
    const controller = new AbortController()
    async function prepare() {
      const { publicKey } = await request(endpoint, { signal: controller.signal })
      if (!publicKey) {
        if (!controller.signal.aborted) setSetup({ unavailable: true })
        return
      }
      const worker = new URL('/notification-sw.js', window.location.origin)
      worker.searchParams.set('api', import.meta.env.VITE_API_URL?.trim() || '/api')
      await navigator.serviceWorker.register(worker)
      const registration = await navigator.serviceWorker.ready
      if (controller.signal.aborted) return
      const subscription = await registration.pushManager.getSubscription()
      const staleKey = usesOldKey(subscription, publicKey)
      const status = subscription && !staleKey ? await request(`${endpoint}/status`, {
        method: 'post', data: { endpoint: subscription.endpoint }, signal: controller.signal,
      }) : { enabled: false }
      if (!controller.signal.aborted) setSetup({ publicKey, registration, subscription, enabled: status.enabled, staleKey })
    }
    prepare().catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message)
    })
    return () => controller.abort()
  }, [supported, attempt, endpoint])

  async function toggle() {
    setBusy(true)
    setError('')
    setTestAccepted(false)
    try {
      if (setup.enabled || setup.staleKey || setup.needsReconnect) {
        await request(endpoint, { method: 'delete', data: { endpoint: setup.subscription.endpoint } })
        setSetup({ ...setup, enabled: false })
        await setup.subscription.unsubscribe()
        const subscription = await setup.registration.pushManager.getSubscription()
        setSetup({
          ...setup, enabled: false, subscription,
          staleKey: usesOldKey(subscription, setup.publicKey), needsReconnect: Boolean(subscription),
        })
      } else {
        const permission = Notification.permission === 'default'
          ? await Notification.requestPermission()
          : Notification.permission
        if (permission !== 'granted') {
          setError(permission === 'denied'
            ? 'Browser notifications are blocked. You can allow them in your browser’s site settings.'
            : 'Allow the browser’s notification prompt to enable system alerts.')
          return
        }
        const subscription = setup.subscription ?? await setup.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey(setup.publicKey),
        })
        setSetup({ ...setup, subscription })
        const { keys } = subscription.toJSON()
        await request(endpoint, { method: 'put', data: { endpoint: subscription.endpoint, keys } })
        setSetup({ ...setup, subscription, enabled: true })
      }
    } catch (failure) {
      setError(Notification.permission === 'denied'
        ? 'Browser notifications are blocked. You can allow them in your browser’s site settings.'
        : failure.message)
    } finally {
      setBusy(false)
    }
  }

  async function sendTest() {
    setBusy(true)
    setError('')
    setTestAccepted(false)
    try {
      await request(`${endpoint}/test`, { method: 'post', data: { endpoint: setup.subscription.endpoint } })
      setTestAccepted(true)
    } catch (failure) {
      if (failure.status === 404 || failure.status === 409) {
        setSetup({ ...setup, enabled: false, needsReconnect: true })
      }
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  if (!supported) return null
  if (setup?.unavailable) return <p className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-secondary">
    Browser push hasn’t been configured for this site.
  </p>
  if (!setup && !error) return null

  return <div className="rounded-xl border border-border bg-surface px-2.5 py-1.5">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <BellRing size={16} className="shrink-0 text-primary-dark" aria-hidden="true" />
      <p className="mr-auto text-sm font-semibold">System notifications</p>
      {setup?.enabled && <Action quiet className={compactAction} disabled={busy} onClick={sendTest}>Send test</Action>}
      {setup ? <Action quiet className={compactAction} disabled={busy} onClick={toggle}>
        {setup.staleKey || setup.needsReconnect ? 'Reset subscription' : setup.enabled ? 'Turn off' : 'Enable'}
      </Action> : <Action quiet className={compactAction} onClick={() => { setError(''); setAttempt((value) => value + 1) }}>Retry</Action>}
    </div>
    {setup?.staleKey && <p className="mt-2 text-sm text-secondary">
      The server key changed. Reset this subscription, then enable browser notifications again.
    </p>}
    {testAccepted && <p role="status" className="mt-2 text-sm text-secondary">
      The push provider accepted the test. Check this device’s notifications.
    </p>}
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
  </div>
}
