import { Building2, ChevronDown, GraduationCap, Layers3, LayoutDashboard, LifeBuoy, LogOut, MoreHorizontal, UserRound, UsersRound } from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import toast from 'react-hot-toast'
import { signOut } from '../services/api.js'
import { useSupport } from '../hooks/SupportContext.js'

const root = '/super-admin'
const links = [
  { path: 'dashboard', label: 'Home', title: 'Dashboard', icon: LayoutDashboard },
  { path: 'organizations', label: 'Organizations', title: 'Organizations', icon: Building2 },
  { path: 'batches', label: 'Batches', title: 'Batches', icon: Layers3 },
  { path: 'teachers', label: 'Teachers', title: 'Teachers', icon: UsersRound },
  { path: 'support', label: 'Announcements', title: 'Announcements & Support', icon: LifeBuoy },
]
const handleLogout = () => signOut().catch((error) => toast.error(error.message))

function ProfileLinks() {
  return (
    <>
      <Link to={`${root}/profile`} className="flex min-h-11 items-center gap-2 rounded-lg px-3 hover:bg-primary-light"><UserRound size={17} aria-hidden="true" /> Profile</Link>
      <button type="button" onClick={handleLogout} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 hover:bg-primary-light"><LogOut size={17} aria-hidden="true" /> Logout</button>
    </>
  )
}

function NavigationLink({ item, mobile = false }) {
  const Icon = item.icon
  const { unread } = useSupport()
  const badge = item.path === 'support' && unread > 0
  return (
    <NavLink to={`${root}/${item.path}`} className={({ isActive }) => [
      mobile ? 'flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px]' : 'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm',
      isActive ? 'bg-primary-light font-semibold text-primary-dark' : 'text-secondary hover:bg-slate-50',
    ].join(' ')}>
      <Icon size={19} aria-hidden="true" />{mobile ? item.label : item.title}
      {badge && <span className="ml-auto rounded-full bg-red-700 px-1.5 py-0.5 text-xs font-semibold text-white">{unread > 99 ? '99+' : unread}</span>}
    </NavLink>
  )
}

export default function SuperAdminLayout() {
  const user = useSelector((state) => state.auth.user)
  const { pathname } = useLocation()
  const [, , section, detail, edit] = pathname.split('/')
  const current = links.find((item) => item.path === section)?.title ?? 'Profile'
  const subpage = detail === 'new' ? 'Create' : edit === 'edit' ? 'Edit' : detail ? 'Details' : null

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-border bg-white p-5 lg:flex">
        <Link to={`${root}/dashboard`} className="mb-8 flex min-h-11 items-center gap-3 font-bold">
          <span className="grid size-10 place-items-center rounded-xl bg-primary-dark text-white"><GraduationCap aria-hidden="true" size={23} /></span>
          Lexora
        </Link>
        <nav aria-label="Administration" className="space-y-1">{links.map((item) => <NavigationLink key={item.path} item={item} />)}</nav>
      </aside>
      <header className="sticky top-0 z-20 border-b border-border bg-white/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 py-2">
          <nav aria-label="Breadcrumb" className="min-w-0 text-sm font-semibold">
            <span className="hidden text-secondary sm:inline">Super Admin / </span>
            {subpage ? <Link to={`${root}/${section}`} className="text-primary-dark">{current}</Link> : current}
            {subpage && <span className="text-secondary"> / {subpage}</span>}
          </nav>
          <details key={pathname} className="relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-1 text-sm font-semibold">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-light text-primary-dark">{user.name.slice(0, 1).toUpperCase()}</span>
              <span className="hidden max-w-40 truncate sm:inline">{user.name}</span><ChevronDown size={15} aria-hidden="true" />
            </summary>
            <div className="absolute right-0 mt-1 w-44 rounded-xl border border-border bg-white p-1 text-sm shadow-lg"><ProfileLinks /></div>
          </details>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-3 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:pb-10"><Outlet /></main>
      <nav aria-label="Mobile administration" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 gap-1 border-t border-border bg-white px-1 pt-1 pb-[calc(.25rem+env(safe-area-inset-bottom))] lg:hidden">
        {links.slice(0, 3).map((item) => <NavigationLink key={item.path} item={item} mobile />)}
        <details key={pathname} className="relative">
          <summary className="flex min-h-12 cursor-pointer list-none flex-col items-center justify-center gap-1 rounded-xl text-[11px] text-secondary"><MoreHorizontal size={19} aria-hidden="true" />More</summary>
          <div className="absolute right-0 bottom-full mb-2 w-44 rounded-xl border border-border bg-white p-1 text-sm shadow-lg">
            {links.slice(3).map((item) => <NavigationLink key={item.path} item={item} />)}<ProfileLinks />
          </div>
        </details>
      </nav>
    </div>
  )
}
