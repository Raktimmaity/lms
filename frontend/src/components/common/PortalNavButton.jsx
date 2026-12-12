import './portalNav.css'

export default function PortalNavButton({ icon: Icon, label, active, badge, ...props }) {
  return <button type="button" className="portal-nav-button" aria-current={active ? 'page' : undefined} {...props}>
    <span className="portal-nav-icon relative">
      <Icon size={22} strokeWidth={active ? 2.25 : 1.85} aria-hidden="true" />
      {badge && <span aria-hidden="true" className="absolute -top-1 -right-2 min-w-4 rounded-full bg-red-700 px-0.5 text-center text-[0.6rem] leading-4 font-bold text-white">{badge}</span>}
    </span>
    <span>{label}</span>
  </button>
}
