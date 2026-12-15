import { useEffect, useState } from 'react'
import { ArrowRight, ShieldAlert } from 'lucide-react'
import { useAuth } from './useAuth'
import { FirstAdminSetupPage } from '../setup/FirstAdminSetupPage'

export function NoMembershipPage() {
  const { client, session, signOut } = useAuth()
  const [canBootstrap, setCanBootstrap] = useState<boolean | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!client || !session) { setCanBootstrap(false); return }
    let active = true
    void client.rpc('can_bootstrap_initial_admin').then(({ data, error: statusError }) => {
      if (!active) return
      setCanBootstrap(!statusError && data === true)
    })
    return () => { active = false }
  }, [client, session])

  async function closeSession() {
    setSigningOut(true)
    setError('')
    try {
      await signOut()
      window.location.replace('/login')
    } catch (cause) {
      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ''
      setError(message || 'No se pudo cerrar la sesión. Inténtalo otra vez.')
      setSigningOut(false)
    }
  }

  if (canBootstrap === null) return <div className="screen-center"><span className="spinner"/>Comprobando acceso…</div>
  if (canBootstrap) return <FirstAdminSetupPage />

  return <main className="login-screen first-admin-screen">
    <div className="login-brand"><img className="brand-logo" src="/mercier-logo.png" alt=""/><span>MERCIER <i>BARBERI</i></span></div>
    <section className="login-card first-admin-card no-membership-card">
      <div className="eyebrow"><ShieldAlert size={14}/> ACCESO</div>
      <h1>Credenciales incorrectas</h1>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button type="button" className="button button-dark button-full" disabled={signingOut} onClick={() => void closeSession()}>{signingOut ? 'Volviendo…' : <>Volver al inicio de sesión <ArrowRight size={16}/></>}</button>
    </section>
    <div className="login-footer">BARBERÍA · UÑAS · CUIDADO PERSONAL</div>
  </main>
}
