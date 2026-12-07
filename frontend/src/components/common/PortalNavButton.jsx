import './portalNav.css'

export default function PortalNavButton({ icon: Icon, label, active, ...props }) {
  return <button type="button" className="portal-nav-button" aria-current={active ? 'page' : undefined} {...props}>
    <span className="portal-nav-icon"><Icon size={22} strokeWidth={active ? 2.25 : 1.85} aria-hidden="true" /></span>
    <span>{label}</span>
  </button>
}
