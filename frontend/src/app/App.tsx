import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { LoginPage } from '../features/auth/LoginPage'
import { ProfilePage } from '../features/auth/ProfilePage'
import { useAuth } from '../features/auth/useAuth'
import { SetupPage } from '../features/setup/SetupPage'
import { PreviewPage } from '../features/setup/PreviewPage'
import { ServicesPage } from '../features/services/ServicesPage'
import { SalesPage } from '../features/sales/SalesPage'
import { ProductsPage } from '../features/products/ProductsPage'
import { BarbersPage } from '../features/barbers/BarbersPage'
import { FirstAdminSetupPage } from '../features/setup/FirstAdminSetupPage'
import { AgendaPage } from '../features/agenda/AgendaPage'
import { CashPage, ExpensesPage, RentalsPage, ReportsPage, SettingsPage } from '../features/admin/AdminPages'

function ProtectedApp() {
  const { client, loading, session, membership } = useAuth()

  if (!client) return import.meta.env.DEV ? <PreviewPage /> : <SetupPage />
  if (loading) return <div className="screen-center"><span className="spinner" />Cargando tu espacio…</div>
  if (!session) return <Navigate to="/login" replace />
  if (!membership) return <FirstAdminSetupPage />

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/agenda" element={<AgendaPage />} />
        <Route path="/ventas" element={<SalesPage />} />
        <Route path="/productos" element={<ProductsPage />} />
        <Route path="/barberos" element={<BarbersPage />} />
        <Route path="/perfil" element={<ProfilePage />} />
        <Route path="/servicios" element={<ServicesPage />} />
        <Route path="/caja" element={<CashPage />} />
        <Route path="/gastos" element={<ExpensesPage />} />
        <Route path="/arriendos" element={<RentalsPage />} />
        <Route path="/reportes" element={<ReportsPage />} />
        <Route path="/configuracion" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}

export function App() {
  const { client, session } = useAuth()
  const demoModeEnabled = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_MODE === 'true'
  return (
    <Routes>
      {demoModeEnabled && <Route path="/preview/*" element={<PreviewPage />} />}
      <Route path="/login" element={client ? (session ? <Navigate to="/" replace /> : <LoginPage />) : <Navigate to="/" replace />} />
      <Route path="*" element={<ProtectedApp />} />
    </Routes>
  )
}
