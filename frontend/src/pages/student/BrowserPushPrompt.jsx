import { API_URL } from '../../config/apiUrl.js'
import { useEffect, useRef, useState } from 'react'
import { BellRing } from 'lucide-react'
import { Action } from '../../components/admin/ui.jsx'
import { request } from '../../services/api.js'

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

async function registerPush(endpoint, registration, publicKey, signal) {
  signal?.throwIfAborted()
  let subscription = await registration.pushManager.getSubscription()
  if (usesOldKey(subscription, publicKey)) {
    await subscription.unsubscribe()
    subscription = null
  }
  if (subscription) {
    const { enabled } = await request(`${endpoint}/status`, {
      method: 'post', data: { endpoint: subscription.endpoint }, signal,
    })
    if (enabled) return
  }
  signal?.throwIfAborted()
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(publicKey),
  })
  signal?.throwIfAborted()
  await request(endpoint, {
    method: 'put', data: { endpoint: subscription.endpoint, keys: subscription.toJSON().keys }, signal,
  })
}

export default function BrowserPushPrompt({ endpoint }) {
  const [setup, setSetup] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef(null)

  useEffect(() => {
    if (!endpoint || !window.isSecureContext || !('serviceWorker' in navigator) ||
      !('PushManager' in window) || !('Notification' in window) || Notification.permission === 'denied') return

    const controller = new AbortController()
    const { signal } = controller
    async function prepare() {
      const { publicKey } = await request(endpoint, { signal })
      if (!publicKey || signal.aborted) return
      const worker = new URL('/notification-sw.js', window.location.origin)
      worker.searchParams.set('api', API_URL)
      await navigator.serviceWorker.register(worker)
      const registration = await navigator.serviceWorker.ready
      if (signal.aborted) return
      if (Notification.permission === 'granted') {
        await registerPush(endpoint, registration, publicKey, signal)
      } else if (Notification.permission === 'default') {
        setSetup({ registration, publicKey, signal })
      }
    }
    prepare().catch((failure) => {
      if (!signal.aborted) {
        setError(failure.message)
        setSetup({ failed: true })
      }
    })
    return () => controller.abort()
  }, [endpoint])

  useEffect(() => {
    if (setup) dialog.current?.showModal()
  }, [setup])

  async function allow() {
    setBusy(true)
    setError('')
    try {
      const permission = await Notification.requestPermission()
      if (permission === 'granted') {
        await registerPush(endpoint, setup.registration, setup.publicKey, setup.signal)
      }
      dialog.current?.close()
    } catch (failure) {
      if (!setup.signal.aborted) setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  if (!setup) return null
  return <dialog ref={dialog} onClose={() => setSetup(null)} onCancel={(event) => { if (busy) event.preventDefault() }}
    aria-labelledby="push-prompt-title"
    className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border bg-surface p-5 text-heading shadow-xl backdrop:bg-black/50">
    <div className="space-y-3">
      <BellRing size={22} className="text-primary-dark" aria-hidden="true" />
      <h2 id="push-prompt-title" className="text-lg font-bold">System notifications</h2>
      {!setup.failed && <p className="text-sm text-secondary">Get updates on this device even when the site is closed.</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Action quiet disabled={busy} onClick={() => dialog.current?.close()}>{setup.failed ? 'Close' : 'Not now'}</Action>
        {!setup.failed && <Action disabled={busy} onClick={allow}>{busy ? 'Setting up…' : 'Allow notifications'}</Action>}
      </div>
    </div>
  </dialog>
}
