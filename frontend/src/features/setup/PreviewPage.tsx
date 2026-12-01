import { useMemo, useState, type PropsWithChildren } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import type { AppRole } from '../../lib/supabase/types'
import { AuthContext, type AuthContextValue } from '../auth/auth-context'
import { AppShell } from '../../components/layout/AppShell'
import { DashboardPage } from '../dashboard/DashboardPage'
import { ModulePage } from '../shared/ModulePage'

function PreviewFrame({ role, children }: PropsWithChildren<{ role: AppRole }>) {
  const value = useMemo<AuthContextValue>(() => ({
    client: null,
    loading: false,
    session: null,
    membership: { branchId: 'preview-branch', branchName: 'Sucursal principal', role, userId: 'preview-user' },
    signIn: async () => {},
    signOut: async () => {},
  }), [role])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function PreviewPage() {
  const [role, setRole] = useState<AppRole>('admin')
  return <PreviewFrame role={role}><AppShell>
    <div className="preview-banner"><b>VISTA PREVIA</b><span>Datos de muestra; los cambios no se guardan en Supabase.</span><label>Vista de <select value={role} onChange={event=>setRole(event.target.value as AppRole)}><option value="admin">Administrador</option><option value="barber">Barbero</option></select></label></div>
    <Routes>
      <Route path="/" element={<DashboardPage preview />} />
      <Route path="/agenda" element={<ModulePage title="Agenda" subtitle="Citas y turnos del equipo" icon="calendar" />} />
      <Route path="/ventas" element={<ModulePage title="Ventas" subtitle="Servicios y productos registrados" icon="receipt" />} />
      <Route path="/productos" element={<ModulePage title="Productos" subtitle="Catálogo, compras y existencias" icon="box" />} />
      <Route path="/barberos" element={<ModulePage title="Barberos" subtitle="Equipo, actividad y comisiones" icon="users" />} />
      <Route path="/caja" element={<ModulePage title="Caja" subtitle="Aperturas, cierres y métodos de pago" icon="wallet" />} />
      <Route path="/gastos" element={<ModulePage title="Gastos" subtitle="Costos y comprobantes del local" icon="receipt" />} />
      <Route path="/arriendos" element={<ModulePage title="Arriendos" subtitle="Espacios, cobros y pagos pendientes" icon="key" />} />
      <Route path="/reportes" element={<ModulePage title="Reportes" subtitle="Resultados por período y categoría" icon="chart" />} />
      <Route path="/configuracion" element={<ModulePage title="Configuración" subtitle="Sucursal, usuarios, servicios y permisos" icon="settings" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </AppShell></PreviewFrame>
}
