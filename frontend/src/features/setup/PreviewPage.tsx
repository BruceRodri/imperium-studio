import { useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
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

type PreviewRole = AppRole | 'client'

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
  const requestedRole = searchParams.get('role')
  const [role, setRole] = useState<PreviewRole>(() => requestedRole === 'barber' ? 'barber' : requestedRole === 'client' ? 'client' : 'admin')
  useEffect(() => setRole(requestedRole === 'barber' ? 'barber' : requestedRole === 'client' ? 'client' : 'admin'), [requestedRole])
  function changeRole(nextRole: PreviewRole) {
    setRole(nextRole)
    setSearchParams({ role: nextRole }, { replace: true })
  }
  if (role === 'client') return <PublicBookingPage preview />
  return <PreviewFrame role={role}><AppShell>
    <div className="preview-banner"><b>VISTA PREVIA</b><span>Datos de muestra; los cambios no se guardan en Supabase.</span><label>Vista de <select value={role} onChange={event=>changeRole(event.target.value as PreviewRole)}><option value="admin">Administrador</option><option value="barber">Barbero</option><option value="client">Cliente</option></select></label></div>
    <Routes>
      <Route path="/" element={<DashboardPage preview />} />
      <Route path="/agenda" element={<AgendaPage />} />
      <Route path="/promociones" element={<PromotionsPage />} />
      <Route path="/ventas" element={<SalesPage />} />
      <Route path="/productos" element={<ProductsPage />} />
      <Route path="/perfil" element={<ProfilePage />} />
      <Route path="/barberos" element={<BarbersPage />} />
      <Route path="/servicios" element={<ServicesPage />} />
      <Route path="/caja" element={<CashPage />} />
      <Route path="/gastos" element={<ExpensesPage />} />
      <Route path="/arriendos" element={<RentalsPage />} />
      <Route path="/reportes" element={<ReportsPage />} />
      <Route path="/configuracion" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </AppShell></PreviewFrame>
}
