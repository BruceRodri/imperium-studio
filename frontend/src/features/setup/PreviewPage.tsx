import { useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { AppRole } from '../../lib/supabase/types'
import { AuthContext, type AuthContextValue } from '../auth/auth-context'
import { AppShell } from '../../components/layout/AppShell'
import { DashboardPage } from '../dashboard/DashboardPage'
import { DemoStoreProvider } from '../shared/demo-store'
import { ServicesPage } from '../services/ServicesPage'
import { SalesPage } from '../sales/SalesPage'
import { ProductsPage } from '../products/ProductsPage'
import { BarbersPage } from '../barbers/BarbersPage'
import { AgendaPage } from '../agenda/AgendaPage'
import { PromotionsPage } from '../promotions/PromotionsPage'
import { PublicBookingPage } from '../booking/PublicBookingPage'
import { ProfilePage } from '../auth/ProfilePage'
import { CashPage, ExpensesPage, RentalsPage, ReportsPage, SettingsPage } from '../admin/AdminPages'

function PreviewDashboardPage() { return <DashboardPage preview /> }
const previewPages = {
  '/': PreviewDashboardPage,
  '/agenda': AgendaPage,
  '/promociones': PromotionsPage,
  '/ventas': SalesPage,
  '/productos': ProductsPage,
  '/perfil': ProfilePage,
  '/barberos': BarbersPage,
  '/servicios': ServicesPage,
  '/caja': CashPage,
  '/gastos': ExpensesPage,
  '/arriendos': RentalsPage,
  '/reportes': ReportsPage,
  '/configuracion': SettingsPage,
}
type PreviewPath = keyof typeof previewPages
const isPreviewPath = (path: string): path is PreviewPath => Object.prototype.hasOwnProperty.call(previewPages, path)

type PreviewRole = AppRole | 'client'

function PreviewFrame({ role, children }: PropsWithChildren<{ role: AppRole }>) {
  const navigate = useNavigate()
  const value = useMemo<AuthContextValue>(() => ({
    client: null,
    loading: false,
    session: null,
    mustChangePassword: false,
    membership: { branchId: 'preview-branch', branchName: 'Mercier Barberi', timezone: 'America/Guayaquil', role, userId: role === 'barber' ? 'preview-barber-mateo' : 'preview-admin' },
    signIn: async () => {},
    signOut: async () => { navigate('/login', { replace: true }) },
  }), [navigate, role])
  return <AuthContext.Provider value={value}><DemoStoreProvider>{children}</DemoStoreProvider></AuthContext.Provider>
}

export function PreviewPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const activePath = location.pathname.replace(/^\/preview/, '').replace(/\/$/, '') || '/'
  const requestedRole = searchParams.get('role')
  const [role, setRole] = useState<PreviewRole>(() => requestedRole === 'barber' ? 'barber' : requestedRole === 'client' ? 'client' : 'admin')
  const [visitedPaths, setVisitedPaths] = useState(() => new Set([activePath]))
  useEffect(() => setRole(requestedRole === 'barber' ? 'barber' : requestedRole === 'client' ? 'client' : 'admin'), [requestedRole])
  useEffect(() => {
    setVisitedPaths(current => current.has(activePath) ? current : new Set(current).add(activePath))
  }, [activePath])
  function changeRole(nextRole: PreviewRole) {
    setRole(nextRole)
    setSearchParams({ role: nextRole }, { replace: true })
  }
  if (role === 'client') return <PublicBookingPage preview />
  if (!isPreviewPath(activePath)) return <Navigate to={`/preview?role=${role}`} replace />
  const pagePaths = [...visitedPaths].filter(isPreviewPath)
  return <PreviewFrame role={role}><AppShell>
    <div className="preview-banner"><b>VISTA PREVIA</b><span>Datos de muestra; los cambios no se guardan en Supabase.</span><label>Vista de <select value={role} onChange={event=>changeRole(event.target.value as PreviewRole)}><option value="admin">Administrador</option><option value="barber">Barbero</option><option value="client">Cliente</option></select></label></div>
    <div className="workspace-pages">
      {pagePaths.map(path => {
        const Page = previewPages[path]
        const active = activePath === path
        return <div key={path} className="workspace-page" style={{ display: active ? 'contents' : 'none' }} aria-hidden={!active}><Page /></div>
      })}
    </div>
  </AppShell></PreviewFrame>
}
