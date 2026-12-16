import { useEffect, useState } from 'react'
import { Copy, Download, MessageCircle, Shield } from 'lucide-react'
import QRCode from 'qrcode'
import toast from 'react-hot-toast'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import { Action, Panel, Resource } from '../admin/ui.jsx'

function InvitationQr({ link }) {
  const [qr, setQr] = useState(null)
  useEffect(() => {
    let active = true
    QRCode.toDataURL(link, { width: 256, margin: 2 }).then(
      (src) => { if (active) setQr({ link, src }) },
      () => { if (active) setQr({ link, failed: true }) },
    )
    return () => { active = false }
  }, [link])
  if (qr?.link !== link) return <p className="text-sm text-secondary">Generating QR code…</p>
  if (qr.failed) return <p role="alert" className="text-sm text-secondary">Could not generate the QR code. You can still copy the link.</p>
  return <div className="grid justify-items-start gap-2">
    <img src={qr.src} width={144} height={144} alt="Private room invitation QR code" className="rounded-xl border border-border" />
    <a href={qr.src} download="lexora-room-invitation.png" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-dark">
      <Download size={16} aria-hidden="true" /> Download QR code
    </a>
  </div>
}

export default function PrivateRoomInvitation({ path, onChanged }) {
  const resource = useResource(path)
  const [updated, setUpdated] = useState(null)
  const [saving, setSaving] = useState(false)
  const invitation = updated ?? resource.data
  const link = invitation ? new URL(`/r/${invitation.slug}`, window.location.origin).href : ''
  const message = invitation ? `Join ${invitation.name} on Lexora: ${link}\nRoom passcode: ${invitation.passcode}` : ''

  async function copy(value, label) {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copied.`)
    } catch {
      toast.error('Clipboard unavailable. Select and copy the displayed value.')
    }
  }

  async function change(action) {
    if ((action === 'regenerate' || action === 'reset-passcode') &&
      !window.confirm(action === 'regenerate' ? 'Replace the invitation link? The previous link will stop working.' : 'Replace the room passcode?')) return
    setSaving(true)
    try {
      setUpdated(await request(path, { method: 'patch', data: { action } }))
      onChanged?.()
      toast.success('Room settings updated.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  return <Panel className="space-y-4">
    <h2 className="text-lg font-bold">Share Room</h2>
    <Resource resource={resource}>
      {invitation && <>
        <div className="space-y-2">
          <label className="block text-sm font-semibold">Invitation link
            <input readOnly value={link} onFocus={(event) => event.target.select()} className="mt-1 block w-full rounded-lg border border-border bg-background p-2 text-sm" />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold">Room passcode
            <input readOnly value={invitation.passcode} onFocus={(event) => event.target.select()}
              className="w-20 rounded-lg border border-border bg-background p-2 text-center font-mono text-lg tracking-widest" />
          </label>
          <div className="flex flex-wrap gap-2">
            <Action quiet onClick={() => copy(link, 'Link')}><Copy size={16} className="mr-2" aria-hidden="true" /> Copy link</Action>
            <Action quiet onClick={() => copy(invitation.passcode, 'Passcode')}>Copy passcode</Action>
            <Action quiet onClick={() => copy(message, 'Invitation')}>Copy invitation message</Action>
            <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold">
              <MessageCircle size={16} aria-hidden="true" /> Share via WhatsApp
            </a>
          </div>
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-semibold">Invitation message</summary>
          <textarea readOnly aria-label="Invitation message" value={message} rows={3} onFocus={(event) => event.target.select()}
            className="mt-2 w-full rounded-lg border border-border bg-background p-2 text-sm" />
        </details>
        <InvitationQr link={link} />
        <section className="space-y-2 border-t border-border pt-3">
          <h2 className="font-bold">Participants</h2>
          <p className="text-sm text-secondary">No participants yet. School eligibility verification is required before guests can join.</p>
        </section>
        <section className="space-y-2 border-t border-border pt-3">
          <h2 className="flex items-center gap-2 font-bold"><Shield size={17} aria-hidden="true" /> Security Settings</h2>
          <p className="text-sm">Enrollment {invitation.enrollmentStatus.toLowerCase()} · Room {invitation.status === 'ACTIVE' ? 'active' : 'paused'}</p>
          <div className="flex flex-wrap gap-2">
            <Action quiet disabled={saving} onClick={() => change('regenerate')}>Regenerate link</Action>
            <Action quiet disabled={saving} onClick={() => change('reset-passcode')}>Reset passcode</Action>
            <Action quiet disabled={saving} onClick={() => change(invitation.enrollmentStatus === 'OPEN' ? 'close' : 'open')}>
              {invitation.enrollmentStatus === 'OPEN' ? 'Close enrollment' : 'Open enrollment'}
            </Action>
            <Action quiet disabled={saving} onClick={() => change(invitation.status === 'ACTIVE' ? 'pause' : 'activate')}>
              {invitation.status === 'ACTIVE' ? 'Pause room' : 'Activate room'}
            </Action>
          </div>
        </section>
      </>}
    </Resource>
  </Panel>
}
