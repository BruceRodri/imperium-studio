import { useMemo, useState, type PropsWithChildren } from 'react'
import { Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import type { AppRole } from '../../lib/supabase/types'
import { AuthContext, type AuthContextValue } from '../auth/auth-context'
import { AppShell } from '../../components/layout/AppShell'
import { DashboardPage } from '../dashboard/DashboardPage'
import { ModulePage } from '../shared/ModulePage'
import { DemoStoreProvider } from '../shared/demo-store'
import { ServicesPage } from '../services/ServicesPage'
import { SalesPage } from '../sales/SalesPage'
import { ProductsPage } from '../products/ProductsPage'
import { BarbersPage } from '../barbers/BarbersPage'
import { AgendaPage } from '../agenda/AgendaPage'

function PreviewFrame({ role, children }: PropsWithChildren<{ role: AppRole }>) {
  const navigate = useNavigate()
  const value = useMemo<AuthContextValue>(() => ({
    client: null,
    loading: false,
    session: null,
    membership: { branchId: 'preview-branch', branchName: 'Sucursal principal', timezone: 'America/Guayaquil', role, userId: role === 'barber' ? 'preview-barber-mateo' : 'preview-admin' },
    signIn: async () => {},
    signOut: async () => { navigate('/login', { replace: true }) },
  }), [navigate, role])
  return <AuthContext.Provider value={value}><DemoStoreProvider>{children}</DemoStoreProvider></AuthContext.Provider>
}

export function PreviewPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [role, setRole] = useState<AppRole>(() => searchParams.get('role') === 'barber' ? 'barber' : 'admin')
  function changeRole(nextRole: AppRole) {
    setRole(nextRole)
    setSearchParams({ role: nextRole }, { replace: true })
  }
  return <PreviewFrame role={role}><AppShell>
    <div className="preview-banner"><b>VISTA PREVIA</b><span>Datos de muestra; los cambios no se guardan en Supabase.</span><label>Vista de <select value={role} onChange={event=>changeRole(event.target.value as AppRole)}><option value="admin">Administrador</option><option value="barber">Barbero</option></select></label></div>
    <Routes>
      <Route path="/" element={<DashboardPage preview />} />
      <Route path="/agenda" element={<AgendaPage />} />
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
  </AppShell></PreviewFrame>
}
