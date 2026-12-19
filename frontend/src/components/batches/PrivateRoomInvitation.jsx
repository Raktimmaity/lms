import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Download, Eye, EyeOff, KeyRound, Link2, QrCode, RefreshCw, Shield } from 'lucide-react'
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
  const [copied, setCopied] = useState(null)
  const [error, setError] = useState('')
  const invitation = updated ?? resource.data
  const link = invitation ? new URL(`/r/${invitation.slug}`, window.location.origin).href : ''
  const message = invitation ? `Join ${invitation.name}\n${link}\nRoom passcode: ${invitation.passcode}` : ''

  useEffect(() => {
    if (!copied) return
    const timeout = window.setTimeout(() => setCopied(null), 2000)
    return () => window.clearTimeout(timeout)
  }, [copied])

  async function copy(value, label) {
    try {
      await navigator.clipboard.writeText(value)
      if (label !== 'Invitation') setCopied({ label, value })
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
  const linkCopied = copied?.label === 'Link' && copied.value === link
  const passcodeCopied = copied?.label === 'Passcode' && copied.value === invitation?.passcode
  const copyButton = 'grid size-11 shrink-0 place-items-center rounded-xl text-white'
  const tool = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-primary-dark hover:bg-primary-light disabled:opacity-50'

  return <div className="space-y-3">
    {view !== 'settings' && <Panel className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-600 text-white"><Link2 size={20} aria-hidden="true" /></span>
          <div>
            <h2 className="font-bold">Share room</h2>
            <p className="text-xs text-secondary">Send guests the link and passcode.</p>
          </div>
        </div>
        <button type="button" aria-label="Show QR code" aria-haspopup="dialog" disabled={!invitation} onClick={() => setShowQr(true)}
          className="grid size-11 shrink-0 place-items-center rounded-xl border border-border text-primary-dark hover:bg-primary-light disabled:opacity-50">
          <QrCode size={19} aria-hidden="true" />
        </button>
      </div>
      {resource.loading ? <div aria-busy="true" role="status" className="space-y-2">
        <p className="text-sm text-secondary">Loading invitation link and passcode…</p>
        <div aria-hidden="true" className="h-24 rounded-2xl bg-background motion-safe:animate-pulse" />
      </div> : <Resource resource={resource}>
        {invitation && <>
          {showQr && <InvitationQrDialog link={link} name={invitation.name} onClose={() => setShowQr(false)} />}
          {(!active || !open) && <p className="rounded-xl bg-background px-3 py-2 text-sm text-secondary">
            {!open ? 'Enrollment is closed. Open enrollment to activate this room.' :
              'This room is paused. Activate it in Room access to use the invitation.'}
            {view === 'share' && ' Go to Settings in the three-dot menu.'}
          </p>}
          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-background">
            <div className="flex items-center gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="room-invite-link" className="block text-xs font-semibold text-secondary">Invitation link</label>
                <input id="room-invite-link" readOnly value={link} onFocus={(event) => event.target.select()}
                  className="w-full rounded-md bg-transparent py-1 text-sm font-medium text-heading" />
              </div>
              <button type="button" aria-label="Copy invitation link" onClick={() => copy(link, 'Link')}
                className={`${copyButton} ${linkCopied ? 'bg-green-500' : 'bg-violet-600 hover:bg-violet-700'}`}>
                {linkCopied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
              </button>
            </div>
            <div className="flex items-center gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="room-code" className="block text-xs font-semibold text-secondary">Room passcode</label>
                <input id="room-code" readOnly value={invitation.passcode} type={revealed ? 'text' : 'password'}
                  onFocus={(event) => event.target.select()} className="w-24 max-w-full rounded-md bg-transparent py-1 font-mono text-lg font-bold tracking-[0.25em]" />
              </div>
              <button type="button" aria-label={revealed ? 'Hide passcode' : 'Show passcode'} onClick={() => setRevealed(!revealed)}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-secondary hover:bg-surface">
                {revealed ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
              <button type="button" aria-label="Copy passcode" onClick={() => copy(invitation.passcode, 'Passcode')}
                className={`${copyButton} ${passcodeCopied ? 'bg-green-500' : 'bg-violet-600 hover:bg-violet-700'}`}>
                {passcodeCopied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
              </button>
            </div>
          </div>
          <div className="grid gap-2 min-[420px]:grid-cols-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#075e54] px-3 text-sm font-semibold text-white hover:bg-[#064e46]">
              <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.966h.004c4.368 0 7.926-3.558 7.93-7.93a7.9 7.9 0 0 0-2.327-5.608M7.994 14.521a6.6 6.6 0 0 1-3.356-.919l-.24-.143-2.495.655.667-2.434-.157-.25a6.55 6.55 0 0 1-1.008-3.504 6.59 6.59 0 0 1 6.593-6.583 6.59 6.59 0 0 1 6.587 6.591 6.59 6.59 0 0 1-6.59 6.587m3.615-4.92c-.198-.1-1.17-.578-1.352-.645-.182-.066-.314-.1-.446.1-.132.198-.512.644-.627.776-.116.132-.231.149-.43.05-.198-.1-.837-.31-1.595-.985-.59-.526-.988-1.176-1.104-1.374-.116-.198-.012-.305.087-.404.09-.088.199-.23.298-.346.1-.115.132-.198.199-.33.066-.132.033-.248-.017-.347-.05-.1-.446-1.074-.611-1.47-.161-.386-.325-.334-.446-.34l-.38-.007a.73.73 0 0 0-.529.248c-.182.198-.694.677-.694 1.652 0 .974.71 1.915.81 2.047.099.132 1.396 2.132 3.381 2.99.473.204.842.326 1.129.418.474.15.905.129 1.246.078.38-.057 1.17-.479 1.336-.941.165-.462.165-.859.115-.941-.05-.083-.182-.132-.38-.231" />
              </svg> WhatsApp
            </a>
            <button type="button" onClick={() => copy(message, 'Invitation')}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-semibold text-white hover:bg-violet-700">
              <Copy size={16} aria-hidden="true" /> Copy invitation
            </button>
          </div>
        </>}
      </Resource>}
    </Panel>}
    {view !== 'share' && <Resource resource={resource}>
      {invitation && <Panel>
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
    </Resource>}
    {pending && <ReplaceDialog action={pending} onClose={() => setPending(null)} onConfirm={change} saving={saving} />}
  </div>
}
