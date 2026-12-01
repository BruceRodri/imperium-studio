import type { PropsWithChildren } from 'react'
import { AuthContext, type AuthContextValue } from '../auth/auth-context'
import { AppShell } from '../../components/layout/AppShell'
import { DashboardPage } from '../dashboard/DashboardPage'

const previewAuth: AuthContextValue = {
  client: null,
  loading: false,
  session: null,
  membership: { branchId: 'preview-branch', branchName: 'Sucursal principal', role: 'admin', userId: 'preview-admin' },
  signIn: async () => {},
  signOut: async () => {},
}

function PreviewFrame({ children }: PropsWithChildren) {
  return <AuthContext.Provider value={previewAuth}>{children}</AuthContext.Provider>
}

export function PreviewPage() {
  return <PreviewFrame><AppShell><div className="preview-banner"><b>VISTA PREVIA</b><span>Datos de ejemplo; todavía no se guardan en Supabase.</span></div><DashboardPage preview /></AppShell></PreviewFrame>
}
