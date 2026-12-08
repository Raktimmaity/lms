import { Copy } from 'lucide-react'
import { Action } from '../../../components/admin/ui.jsx'
import { organizationLoginPath } from '../../../store/auth.js'
import toast from 'react-hot-toast'

export default function OrganizationLoginLink({ code }) {
  if (!code) return null
  const url = new URL(organizationLoginPath(code), window.location.origin).href

  return <div className="space-y-1.5">
    <label className="block text-sm font-semibold" htmlFor="organization-login-link">Organization login link</label>
    <div className="flex flex-wrap items-center gap-2">
      <input id="organization-login-link" value={url} readOnly onFocus={(event) => event.currentTarget.select()}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-white px-3 text-sm" />
      <Action quiet onClick={async () => {
        try {
          await navigator.clipboard.writeText(url)
          toast.success('Login link copied.')
        } catch {
          document.getElementById('organization-login-link')?.focus()
        }
      }}><Copy size={16} aria-hidden="true" /> Copy link</Action>
    </div>
  </div>
}
