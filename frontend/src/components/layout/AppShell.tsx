import { useState, type PropsWithChildren } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  BarChart3, CalendarDays, ChevronDown, ClipboardList, KeyRound, LayoutDashboard,
  LogOut, Menu, Package, Receipt, Scissors, Settings, Users, Wallet, X,
} from 'lucide-react'
import { useAuth } from '../../features/auth/useAuth'
import type { AppRole } from '../../lib/supabase/types'
import { PwaUpdateNotice } from './PwaUpdateNotice'

const adminLinks = [
  { to: '/', label: 'Inicio', icon: LayoutDashboard, end: true },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/ventas', label: 'Ventas', icon: Receipt },
  { to: '/productos', label: 'Productos', icon: Package },
  { to: '/servicios', label: 'Servicios', icon: Scissors },
  { to: '/barberos', label: 'Barberos', icon: Users },
  { to: '/caja', label: 'Caja', icon: Wallet },
  { to: '/gastos', label: 'Gastos', icon: ClipboardList },
  { to: '/arriendos', label: 'Arriendos', icon: KeyRound },
  { to: '/reportes', label: 'Reportes', icon: BarChart3 },
]

const barberLinks = [
  { to: '/', label: 'Mi resumen', icon: LayoutDashboard, end: true },
  { to: '/agenda', label: 'Mi agenda', icon: CalendarDays },
  { to: '/ventas', label: 'Mis servicios y ventas', icon: Receipt },
  { to: '/productos', label: 'Productos disponibles', icon: Package },
]

function initials(name: string | undefined) {
  return (name || 'IS').split(/[\s@]+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('')
}

export function AppShell({ children }: PropsWithChildren) {
  const { session, membership, signOut } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const role: AppRole = membership?.role ?? 'barber'
  const links = role === 'admin' ? adminLinks : barberLinks
  const preview = location.pathname === '/preview' || location.pathname.startsWith('/preview/')
  const currentPath = preview ? (location.pathname.slice('/preview'.length) || '/') : location.pathname
  const demoQuery = preview ? `?role=${role}` : ''
  const linkTo = (to: string) => preview ? `/preview${to === '/' ? '' : to}${demoQuery}` : to
  const title = links.find(link => link.to === currentPath)?.label ?? 'Imperium Studio'
  const displayName = session?.user.user_metadata?.full_name || session?.user.email?.split('@')[0] || (role === 'admin' ? 'Administrador' : 'Mateo Rivera')

  return (
    <div className="app-frame">
      {mobileOpen && <button className="mobile-scrim" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <span className="brand-mark"><Scissors size={21} /></span>
          <span className="brand-name">IMPERIUM <i>STUDIO</i><small>BARBERÍA · UÑAS</small></span>
          <button className="icon-button mobile-close" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú"><X size={19} /></button>
        </div>
        <div className="branch-switcher">
          <span className="branch-dot" />
          <span><small>SUCURSAL</small><b>{membership?.branchName ?? 'Local principal'}</b></span>
          <ChevronDown size={15} />
        </div>
        <div className="nav-label">MENÚ PRINCIPAL</div>
        <nav className="side-nav">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={linkTo(to)} end={end} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {to === '/productos' && role === 'admin' && <span className="nav-indicator" />}
            </NavLink>
          ))}
        </nav>
        {role === 'admin' && <div className="sidebar-bottom"><NavLink to={linkTo('/configuracion')} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}><Settings size={18} /><span>Configuración</span></NavLink></div>}
        <div className="sidebar-user">
          <div className="avatar">{initials(displayName)}</div>
          <div className="user-copy"><b>{displayName}</b><small>{role === 'admin' ? 'Administrador' : 'Barbero'}</small></div>
          <button className="icon-button signout" title="Cerrar sesión" onClick={() => void signOut()}><LogOut size={17} /></button>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Abrir menú"><Menu size={21} /></button>
          <div className="breadcrumb">Imperium Studio <span>/</span> <b>{title}</b></div>
          <div className="topbar-right"><span className="status-pill"><i /> Sistema en línea</span><div className="avatar avatar-small">{initials(displayName)}</div></div>
        </header>
        <main className="page-content">{children}</main>
      </div>
      <PwaUpdateNotice />
    </div>
  )
}
