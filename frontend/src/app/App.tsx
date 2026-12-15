import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { LoginPage } from '../features/auth/LoginPage'
import { ProfilePage } from '../features/auth/ProfilePage'
import { NoMembershipPage } from '../features/auth/NoMembershipPage'
import { useAuth } from '../features/auth/useAuth'
import { SetupPage } from '../features/setup/SetupPage'
import { PreviewPage } from '../features/setup/PreviewPage'
import { ServicesPage } from '../features/services/ServicesPage'
import { SalesPage } from '../features/sales/SalesPage'
import { ProductsPage } from '../features/products/ProductsPage'
import { BarbersPage } from '../features/barbers/BarbersPage'
import { AgendaPage } from '../features/agenda/AgendaPage'
import { PublicBookingPage } from '../features/booking/PublicBookingPage'
import { PromotionsPage } from '../features/promotions/PromotionsPage'
import { CashPage, ExpensesPage, RentalsPage, ReportsPage, SettingsPage } from '../features/admin/AdminPages'

const workspacePages = {
  '/': DashboardPage,
  '/agenda': AgendaPage,
  '/promociones': PromotionsPage,
  '/ventas': SalesPage,
  '/productos': ProductsPage,
  '/barberos': BarbersPage,
  '/perfil': ProfilePage,
  '/servicios': ServicesPage,
  '/caja': CashPage,
  '/gastos': ExpensesPage,
  '/arriendos': RentalsPage,
  '/reportes': ReportsPage,
  '/configuracion': SettingsPage,
}
type WorkspacePath = keyof typeof workspacePages
const isWorkspacePath = (path: string): path is WorkspacePath => Object.prototype.hasOwnProperty.call(workspacePages, path)

function ProtectedApp() {
  const { client, loading, session, membership } = useAuth()
  const location = useLocation()
  const activePath = location.pathname.replace(/\/$/, '') || '/'
  const [visitedPaths, setVisitedPaths] = useState(() => new Set([activePath]))

  useEffect(() => {
    setVisitedPaths(current => current.has(activePath) ? current : new Set(current).add(activePath))
  }, [activePath])

  if (!client) return import.meta.env.DEV ? <PreviewPage /> : <SetupPage />
  const accessResolved = Boolean(session && membership?.userId === session.user.id)
  if (loading && !accessResolved) return <div className="screen-center"><span className="spinner" />Cargando tu espacio…</div>
  if (!session) return <Navigate to="/login" replace />
  if (!membership) return <NoMembershipPage />
  if (!isWorkspacePath(activePath)) return <Navigate to="/" replace />

  const pagePaths = [...visitedPaths].filter(isWorkspacePath)
  return (
    <AppShell>
      <div className="workspace-pages">
        {pagePaths.map(path => {
          const Page = workspacePages[path]
          const active = activePath === path
          return <div key={path} className="workspace-page" style={{ display: active ? 'contents' : 'none' }} aria-hidden={!active}><Page /></div>
        })}
      </div>
    </AppShell>
  )
}

export function App() {
  const { client, session } = useAuth()
  return (
    <Routes>
      {import.meta.env.DEV && <Route path="/preview/*" element={<PreviewPage />} />}
      <Route path="/local/:branchId" element={<PublicBookingPage />} />
      <Route path="/local/:branchId/servicios" element={<PublicBookingPage />} />
      <Route path="/local/:branchId/promociones" element={<PublicBookingPage />} />
      <Route path="/reservar/:branchId" element={<PublicBookingPage />} />
      <Route path="/login" element={client ? (session ? <Navigate to="/" replace /> : <LoginPage />) : <Navigate to="/" replace />} />
      <Route path="*" element={<ProtectedApp />} />
    </Routes>
  )
}
