import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { LoginPage } from '../features/auth/LoginPage'
import { useAuth } from '../features/auth/useAuth'
import { SetupPage } from '../features/setup/SetupPage'
import { ModulePage } from '../features/shared/ModulePage'
import { PreviewPage } from '../features/setup/PreviewPage'
import { ServicesPage } from '../features/services/ServicesPage'
import { SalesPage } from '../features/sales/SalesPage'
import { ProductsPage } from '../features/products/ProductsPage'
import { BarbersPage } from '../features/barbers/BarbersPage'

function ProtectedApp() {
  const { client, loading, session, membership } = useAuth()

  if (!client) return import.meta.env.DEV ? <PreviewPage /> : <SetupPage />
  if (loading) return <div className="screen-center"><span className="spinner" />Cargando tu espacio…</div>
  if (!session) return <Navigate to="/login" replace />
  if (!membership) return <div className="screen-center"><div className="notice-card"><b>Tu cuenta aún no tiene acceso a una sucursal.</b><p>Pide al administrador que te agregue desde la configuración del negocio.</p></div></div>

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/agenda" element={<ModulePage title="Agenda" subtitle="Citas y turnos del equipo" icon="calendar" />} />
        <Route path="/ventas" element={<SalesPage />} />
        <Route path="/productos" element={<ProductsPage />} />
        <Route path="/barberos" element={<BarbersPage />} />
        <Route path="/servicios" element={<ServicesPage />} />
        <Route path="/caja" element={<ModulePage title="Caja" subtitle="Aperturas, cierres y métodos de pago" icon="wallet" />} />
        <Route path="/gastos" element={<ModulePage title="Gastos" subtitle="Costos y comprobantes del local" icon="receipt" />} />
        <Route path="/arriendos" element={<ModulePage title="Arriendos" subtitle="Espacios, cobros y pagos pendientes" icon="key" />} />
        <Route path="/reportes" element={<ModulePage title="Reportes" subtitle="Resultados por período y categoría" icon="chart" />} />
        <Route path="/configuracion" element={<ModulePage title="Configuración" subtitle="Sucursal, usuarios, servicios y permisos" icon="settings" />} />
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
      {demoModeEnabled && <Route path="/preview" element={<PreviewPage />} />}
      <Route path="/login" element={client ? (session ? <Navigate to="/" replace /> : <LoginPage />) : <Navigate to="/" replace />} />
      <Route path="*" element={<ProtectedApp />} />
    </Routes>
  )
}
