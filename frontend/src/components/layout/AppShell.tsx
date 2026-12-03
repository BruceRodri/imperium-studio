import { useState, type PropsWithChildren } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  BarChart3, CalendarDays, ChevronDown, ClipboardList, Eye, Gift, KeyRound, LayoutDashboard,
  LogOut, Menu, Package, Receipt, Scissors, Settings, Users, Wallet, X,
} from 'lucide-react'
import { useAuth } from '../../features/auth/useAuth'
import type { AppRole } from '../../lib/supabase/types'
import { PwaUpdateNotice } from './PwaUpdateNotice'

const adminGroups = [
  { heading: 'OPERACIÓN DIARIA', links: [
    { to: '/', label: 'Inicio', description: 'Resumen del negocio', icon: LayoutDashboard, end: true },
    { to: '/agenda', label: 'Agenda', description: 'Citas del equipo', icon: CalendarDays },
    { to: '/ventas', label: 'Ventas', description: 'Cobrar servicios y productos', icon: Receipt },
  ] },
  { heading: 'CATÁLOGO Y EQUIPO', links: [
    { to: '/productos', label: 'Productos', description: 'Precios y existencias', icon: Package },
    { to: '/servicios', label: 'Servicios', description: 'Tarifas del catálogo', icon: Scissors },
    { to: '/barberos', label: 'Barberos', description: 'Accesos del equipo', icon: Users },
    { to: '/promociones', label: 'Promociones', description: 'Ofertas y membresías', icon: Gift },
  ] },
  { heading: 'FINANZAS', links: [
    { to: '/caja', label: 'Caja', description: 'Abrir y cerrar turnos', icon: Wallet },
    { to: '/gastos', label: 'Gastos', description: 'Registrar egresos', icon: ClipboardList },
    { to: '/arriendos', label: 'Arriendos', description: 'Espacios y cobros', icon: KeyRound },
    { to: '/reportes', label: 'Reportes', description: 'Ingresos y resultados', icon: BarChart3 },
  ] },
]

const barberLinks = [
  { to: '/', label: 'Mi resumen', icon: LayoutDashboard, end: true },
  { to: '/agenda', label: 'Mi agenda', icon: CalendarDays },
  { to: '/ventas', label: 'Mis servicios y ventas', icon: Receipt },
  { to: '/productos', label: 'Productos disponibles', icon: Package },
  { to: '/perfil', label: 'Mi perfil', icon: Users },
]

function initials(name: string | undefined) {
  return (name || 'IS').split(/[\s@]+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('')
}

export function AppShell({ children }: PropsWithChildren) {
  const { session, membership, signOut } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const role: AppRole = membership?.role ?? 'barber'
  const links = role === 'admin' ? adminGroups.flatMap(group => group.links) : barberLinks
  const preview = location.pathname === '/preview' || location.pathname.startsWith('/preview/')
  const currentPath = preview ? (location.pathname.slice('/preview'.length) || '/') : location.pathname
  const demoQuery = preview ? `?role=${role}` : ''
  const linkTo = (to: string) => preview ? `/preview${to === '/' ? '' : to}${demoQuery}` : to
  const title = currentPath === '/configuracion' ? 'Configuración' : links.find(link => link.to === currentPath)?.label ?? 'Mercier Barberi'
  const displayName = session?.user.user_metadata?.full_name || session?.user.email?.split('@')[0] || (role === 'admin' ? 'Administrador' : 'Mateo Rivera')

  return (
    <div className="app-frame">
      {mobileOpen && <button className="mobile-scrim" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <img className="brand-logo" src="/mercier-logo.png" alt="" />
          <span className="brand-name">MERCIER <i>BARBERI</i><small>BARBERÍA</small></span>
          <button className="icon-button mobile-close" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú"><X size={19} /></button>
        </div>
        <div className="branch-switcher">
          <span className="branch-dot" />
          <span><small>SUCURSAL</small><b>{membership?.branchName ?? 'Local principal'}</b></span>
          <ChevronDown size={15} />
        </div>
        <div className="nav-label">MENÚ PRINCIPAL</div>
        <nav className="side-nav">
          {role === 'admin' ? adminGroups.map(group => <section className="nav-group" key={group.heading}>
            <div className="nav-group-title">{group.heading}</div>
            {group.links.map(({ to, label, description, icon: Icon, end }) => <NavLink key={to} to={linkTo(to)} end={end} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link nav-link-admin ${isActive ? 'nav-link-active' : ''}`}>
              <Icon size={17} strokeWidth={1.8} /><span className="nav-link-copy"><b>{label}</b><small>{description}</small></span>
            </NavLink>)}
          </section>) : links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={linkTo(to)} end={end} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        {role === 'admin' && <div className="sidebar-bottom"><NavLink to={linkTo('/configuracion')} className={({ isActive }) => `nav-link nav-link-admin ${isActive ? 'nav-link-active' : ''}`}><Settings size={18} /><span className="nav-link-copy"><b>Configuración</b><small>Datos de la sucursal</small></span></NavLink></div>}
        <div className="sidebar-user">
          <div className="avatar">{initials(displayName)}</div>
          <div className="user-copy"><b>{displayName}</b><small>{role === 'admin' ? 'Administrador' : 'Barbero'}</small></div>
          <button className="icon-button signout" title="Cerrar sesión" onClick={() => void signOut()}><LogOut size={17} /></button>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Abrir menú"><Menu size={21} /></button>
          <div className="breadcrumb">Mercier Barberi <span>/</span> <b>{title}</b></div>
          <div className="topbar-right"><Link className="client-preview-link" to="/preview?role=client"><Eye size={15}/>Vista cliente</Link><span className="status-pill"><i /> Sistema en línea</span><div className="avatar avatar-small">{initials(displayName)}</div></div>
        </header>
        <main className="page-content">{children}</main>
      </div>
      <PwaUpdateNotice />
    </div>
  )
}
