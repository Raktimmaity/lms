import { useEffect, useRef, useState } from 'react'
import { Copy, Download, Eye, EyeOff, KeyRound, Link2, MessageCircle, QrCode, RefreshCw, Shield } from 'lucide-react'
import QRCode from 'qrcode'
import toast from 'react-hot-toast'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import { Panel, Resource } from '../admin/ui.jsx'

function InvitationQr({ link }) {
  const [qr, setQr] = useState(null)
  useEffect(() => {
    let active = true
    QRCode.toDataURL(link, { width: 512, margin: 2 }).then(
      (src) => { if (active) setQr({ link, src }) },
      () => { if (active) setQr({ link, failed: true }) },
    )
    return () => { active = false }
  }, [link])
  if (qr?.link !== link) return <p className="text-sm text-secondary">Generating QR code…</p>
  if (qr.failed) return <p role="alert" className="text-sm text-secondary">Could not generate the QR code. You can still copy the link.</p>
  return <div className="grid justify-items-center gap-1 rounded-xl bg-background p-3">
    <img src={qr.src} width={224} height={224} alt="Private room invitation QR code" className="rounded-xl border border-border" />
    <a href={qr.src} download="lexora-room-invitation.png" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-dark">
      <Download size={16} aria-hidden="true" /> Download QR code
    </a>
  </div>
}
function InvitationQrDialog({ link, name, onClose }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])
  return <dialog ref={dialog} aria-labelledby="room-qr-title" onClose={onClose}
    className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-surface p-5 text-center text-heading shadow-xl backdrop:bg-slate-950/50">
    <h2 id="room-qr-title" className="text-lg font-bold">Room QR code</h2>
    <p className="mb-4 break-words text-sm text-secondary">{name}</p>
    <InvitationQr link={link} />
    <button type="button" onClick={() => dialog.current.close()}
      className="mt-4 min-h-11 w-full rounded-xl bg-primary font-semibold text-white">Close</button>
  </dialog>
}


function AccessSwitch({ label, checked, disabled, onChange, children }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled}
    onClick={onChange} className="group flex min-h-14 w-full items-center justify-between gap-3 py-3 text-left disabled:opacity-60">
    <span>
      <span className="block text-sm font-semibold">{label}</span>
      <span className="block text-xs text-secondary">{children}</span>
    </span>
    <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-500 transition-colors group-aria-checked:bg-green-600">
      <span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm motion-safe:transition-transform group-aria-checked:translate-x-5" />
    </span>
  </button>
}

function ReplaceDialog({ action, onClose, onConfirm, saving }) {
  const dialog = useRef(null)
  const link = action === 'regenerate'
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])
  return <dialog ref={dialog} aria-labelledby="replace-title" onClose={onClose}
    onCancel={(event) => { if (saving) event.preventDefault() }}
    className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm space-y-3 rounded-2xl bg-surface p-5 text-heading shadow-xl backdrop:bg-slate-950/50">
    <h3 id="replace-title" className="text-lg font-bold">{link ? 'Replace invitation link?' : 'Reset room passcode?'}</h3>
    <p className="text-sm text-secondary">{link
      ? 'The old link and QR code will stop working. Share the new invitation with your guests.'
      : 'The old passcode will stop working. Share the new passcode with your guests.'}</p>
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" disabled={saving} onClick={() => dialog.current.close()}
        className="min-h-11 rounded-xl border border-border px-3 text-sm font-semibold">Cancel</button>
      <button type="button" disabled={saving} onClick={() => onConfirm(action)}
        className="min-h-11 rounded-xl bg-primary px-3 text-sm font-semibold text-white disabled:opacity-60">
        {saving ? 'Updating…' : link ? 'Replace link' : 'Reset passcode'}
      </button>
    </div>
  </dialog>
}

export default function PrivateRoomInvitation({ path, onChanged, view = 'all' }) {
  const resource = useResource(path)
  const [updated, setUpdated] = useState(null)
  const [saving, setSaving] = useState(false)
  const [pending, setPending] = useState(null)
  const [showQr, setShowQr] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [error, setError] = useState('')
  const invitation = updated ?? resource.data
  const link = invitation ? new URL(`/r/${invitation.slug}`, window.location.origin).href : ''
  const message = invitation ? `Join ${invitation.name}\n${link}\nRoom passcode: ${invitation.passcode}` : ''

  async function copy(value, label) {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copied.`)
    } catch {
      toast.error('Clipboard unavailable. Select and copy the displayed value.')
    }
  }

  async function change(action) {
    if (saving) return
    setError('')
    setSaving(true)
    try {
      const next = await request(path, { method: 'patch', data: { action } })
      setUpdated(next)
      setPending(null)
      if (action === 'reset-passcode') setRevealed(false)
      onChanged?.({ status: next.status, enrollmentStatus: next.enrollmentStatus })
      toast.success('Room settings updated.')
    } catch (error) {
      setPending(null)
      setError(error.message)
    } finally {
      setSaving(false)
    }
  }

  const open = invitation?.enrollmentStatus === 'OPEN'
  const active = open && invitation?.status === 'ACTIVE'
  const tool = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-primary-dark hover:bg-primary-light disabled:opacity-50'

  return <Resource resource={resource}>
    {invitation && <div className="space-y-3">
      {view !== 'settings' && <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-bold"><Link2 size={19} className="text-primary-dark" aria-hidden="true" />Share room</h2>
          <button type="button" aria-haspopup="dialog" onClick={() => setShowQr(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary-light px-3 text-sm font-semibold text-primary-dark">
            <QrCode size={18} aria-hidden="true" /> Show QR
          </button>
        </div>
        {showQr && <InvitationQrDialog link={link} name={invitation.name} onClose={() => setShowQr(false)} />}
        {(!active || !open) && <p className="rounded-xl bg-background px-3 py-2 text-sm text-secondary">
          {!open ? 'Enrollment is closed. Open enrollment to activate this room.' :
            'This room is paused. Activate it in Room access to use the invitation.'}
          {view === 'share' && ' Go to Settings in the three-dot menu.'}
        </p>}
        <div className="space-y-1.5">
          <label htmlFor="room-invite-link" className="text-sm font-semibold">Invitation link</label>
          <div className="flex items-center gap-1 rounded-xl border border-border bg-background p-1">
            <input id="room-invite-link" readOnly value={link} onFocus={(event) => event.target.select()}
              className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-2 text-sm" />
            <button type="button" aria-label="Copy link" onClick={() => copy(link, 'Link')}
              className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary-light text-primary-dark">
              <Copy size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <label htmlFor="room-code" className="text-sm font-semibold">Room passcode</label>
            <div className="flex items-center">
              <input id="room-code" readOnly value={invitation.passcode} type={revealed ? 'text' : 'password'}
                onFocus={(event) => event.target.select()} className="w-20 bg-transparent font-mono text-xl font-bold tracking-[0.3em]" />
              <button type="button" aria-label={revealed ? 'Hide passcode' : 'Show passcode'} onClick={() => setRevealed(!revealed)}
                className="grid size-11 place-items-center rounded-xl text-secondary hover:bg-background">
                {revealed ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>
          <button type="button" className={tool} onClick={() => copy(invitation.passcode, 'Passcode')}>
            <Copy size={16} aria-hidden="true" /> Copy passcode
          </button>
        </div>
        <div className="grid gap-2 min-[420px]:grid-cols-2">
          <button type="button" onClick={() => copy(message, 'Invitation')}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-semibold text-white hover:bg-violet-700">
            <Copy size={16} aria-hidden="true" /> Copy invitation
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-green-700 px-3 text-sm font-semibold text-white hover:bg-green-800">
            <MessageCircle size={17} aria-hidden="true" /> WhatsApp
          </a>
        </div>

      </Panel>}
      {view !== 'share' && <Panel>
        {view === 'settings' && <p className="mb-1 break-words text-sm text-secondary">{invitation.name}</p>}
        <h2 className="flex items-center gap-2 font-bold"><Shield size={19} className="text-primary-dark" aria-hidden="true" />Room access</h2>
        <div className="mt-1 divide-y divide-border">
          <AccessSwitch label="Enrollment open" checked={open} disabled={saving} onChange={() => change(open ? 'close' : 'open')}>
            {open ? 'Closing enrollment also disables the room.' : 'Opening enrollment activates the room.'}
          </AccessSwitch>
          <AccessSwitch label="Room active" checked={active} disabled={saving || !open} onChange={() => change(active ? 'pause' : 'activate')}>
            {!open ? 'Open enrollment first.' : active ? 'Pause the room to stop access.' : 'Activate the room to allow access.'}
          </AccessSwitch>
        </div>
        <div className="grid gap-2 border-t border-border pt-3 min-[400px]:grid-cols-2">
          <button type="button" className={tool} disabled={saving} onClick={() => setPending('regenerate')}>
            <RefreshCw size={16} aria-hidden="true" /> Replace link
          </button>
          <button type="button" className={tool} disabled={saving} onClick={() => setPending('reset-passcode')}>
            <KeyRound size={16} aria-hidden="true" /> Reset passcode
          </button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      </Panel>}
      {pending && <ReplaceDialog action={pending} onClose={() => setPending(null)} onConfirm={change} saving={saving} />}
    </div>}
  </Resource>
}
