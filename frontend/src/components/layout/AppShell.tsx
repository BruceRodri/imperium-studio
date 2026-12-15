import { useEffect, useState, type PropsWithChildren } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  BarChart3, CalendarDays, ClipboardList, Gift, KeyRound, LayoutDashboard,
  LogOut, Menu, Package, Receipt, Scissors, Settings, Users, Wallet, X,
} from 'lucide-react'
import { useAuth } from '../../features/auth/useAuth'
import type { AppRole } from '../../lib/supabase/types'
import { PwaUpdateNotice } from './PwaUpdateNotice'
import { dateKeyInTimeZone } from '../../features/shared/time-zone'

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
  { heading: 'CUENTA', links: [
    { to: '/perfil', label: 'Mi perfil', description: 'Datos y seguridad de tu cuenta', icon: Users },
    { to: '/configuracion', label: 'Configuración', description: 'Datos de la barbería', icon: Settings },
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
  const { client, session, membership, mustChangePassword, signOut } = useAuth()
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
  const [cashGate, setCashGate] = useState<'checking' | 'open' | 'closed' | 'overdue' | 'error'>('checking')
  const [cashGateError, setCashGateError] = useState('')
  const [liveNotice, setLiveNotice] = useState<{ message: string; to: string } | null>(null)

  useEffect(() => {
    if (!client || !membership || role !== 'admin' || preview) {
      setLiveNotice(null)
      return
    }
    let active = true
    let timeout: ReturnType<typeof setTimeout> | undefined
    const branchId = membership.branchId
    const onChange = (table: string, eventType: string) => {
      if (!active) return
      window.dispatchEvent(new CustomEvent('mercier:branch-data-changed', { detail: { table, eventType } }))
      if (table === 'sales' && eventType === 'INSERT') {
        setLiveNotice({ message: 'Se registró una venta o servicio.', to: '/ventas' })
      } else if (table === 'appointments') {
        setLiveNotice({ message: 'La agenda se actualizó.', to: '/agenda' })
      }
      if (timeout) clearTimeout(timeout)
      timeout = setTimeout(() => setLiveNotice(null), 9000)
    }
    const channel = client.channel(`admin-live-${branchId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sales', filter: `branch_id=eq.${branchId}` }, payload => onChange('sales', payload.eventType))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments', filter: `branch_id=eq.${branchId}` }, payload => onChange('appointments', payload.eventType))
      .subscribe()
    return () => {
      active = false
      if (timeout) clearTimeout(timeout)
      void client.removeChannel(channel)
    }
  }, [client, membership?.branchId, preview, role])

  useEffect(() => {
    if (!client || role !== 'admin' || preview || !membership) {
      setCashGate('open')
      setCashGateError('')
      return
    }
    let active = true
    setCashGate('checking')
    setCashGateError('')
    const refreshCashGate = () => {
      void client.from('cash_sessions').select('opened_at').eq('branch_id', membership.branchId).is('closed_at', null).maybeSingle().then(({ data, error }) => {
      if (!active) return
      if (error) {
        setCashGateError(error.message)
        setCashGate(current => current === 'checking' ? 'error' : current)
        return
      }
      if (!data) {
        setCashGate('closed')
        return
      }
      const today = dateKeyInTimeZone(new Date(), membership.timezone)
      const openedDay = dateKeyInTimeZone(new Date(data.opened_at), membership.timezone)
      setCashGate(openedDay === today ? 'open' : 'overdue')
      })
    }
    refreshCashGate()
    window.addEventListener('mercier:cash-session-updated', refreshCashGate)
    return () => { active = false; window.removeEventListener('mercier:cash-session-updated', refreshCashGate) }
  }, [client, membership?.branchId, membership?.timezone, preview, role])

  // Keep the selected section visible while the background check runs. Only
  // block navigation after we know the register is closed, overdue, or failed.
  const requiresCash = role === 'admin' && !preview && currentPath !== '/caja' && ['closed', 'overdue', 'error'].includes(cashGate)

  return (
    <div className="app-frame">
      {mobileOpen && <button className="mobile-scrim" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <img className="brand-logo" src="/mercier-logo.png" alt="" />
          <span className="brand-name">MERCIER <i>BARBERI</i><small>BARBERÍA</small></span>
          <button className="icon-button mobile-close" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú"><X size={19} /></button>
        </div>
        <div className="single-location">
          <span className="branch-dot" />
          <span><small>BARBERÍA</small><b>{membership?.branchName ?? 'Mercier Barberi'}</b></span>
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
          <div className="topbar-right"><span className="status-pill"><i /> Sistema en línea</span><div className="avatar avatar-small">{initials(displayName)}</div></div>
        </header>
        {role === 'barber' && mustChangePassword && <div className="password-reminder" role="status">
          <KeyRound size={17}/><span><b>Recuerda cambiar tu contraseña temporal</b><small>Puedes seguir usando la app. Cuando quieras, crea una contraseña personal desde tu perfil.</small></span><Link to="/perfil">Ir a mi perfil</Link>
        </div>}
        <main className="page-content">
          {requiresCash ? <section className="panel-card cash-start-gate" role="status">
            <div className="eyebrow">INICIO DEL DÍA</div>
            <h1>{cashGate === 'overdue' ? 'Cierra la caja del turno anterior' : cashGate === 'error' ? 'No pudimos verificar la caja' : cashGate === 'checking' ? 'Verificando caja…' : 'Inicia la caja para empezar'}</h1>
            <p>{cashGate === 'overdue' ? 'Hay un turno de otro día todavía abierto. Ciérralo y registra el efectivo inicial de hoy antes de continuar.' : cashGate === 'error' ? `No se pudo comprobar el estado de caja. ${cashGateError}` : cashGate === 'checking' ? 'Espera un momento mientras comprobamos si el efectivo de hoy ya fue registrado.' : 'Para comenzar el día registra el efectivo físico con el que inicia el turno. Después podrás usar las demás secciones.'}</p>
            {cashGate !== 'checking' && <Link className="button button-dark" to="/caja">{cashGate === 'overdue' ? 'Revisar y cerrar caja' : 'Ir a iniciar caja'} <Wallet size={16}/></Link>}
          </section> : children}
        </main>
      </div>
      {liveNotice && <div className="live-admin-notice" role="status" aria-live="polite"><span>{liveNotice.message}</span><Link to={liveNotice.to} onClick={() => setLiveNotice(null)}>Revisar</Link><button type="button" aria-label="Cerrar aviso" onClick={() => setLiveNotice(null)}><X size={15}/></button></div>}
      <PwaUpdateNotice />
    </div>
  )
}
