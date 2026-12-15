import { useState } from 'react'
import { ArrowRight, LogOut, ShieldCheck } from 'lucide-react'
import { useAuth } from '../auth/useAuth'

function suggestedNameFromEmail(email?: string) {
  const localPart = email?.split('@')[0]?.replace(/[._+-]+/g, ' ').replace(/\d+/g, ' ').trim()
  return localPart?.replace(/\s+/g, ' ').replace(/\b\p{L}/gu, letter => letter.toUpperCase()) || ''
}

export function FirstAdminSetupPage() {
  const { client, session, signOut } = useAuth()
  const [name, setName] = useState(String(session?.user.user_metadata.full_name || suggestedNameFromEmail(session?.user.email)))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  async function activate() {
    if (!client) {
      setError('No se pudo conectar con el sistema. Recarga la página e inténtalo de nuevo.')
      return
    }
    setError('')
    setSaving(true)
    try {
      const { data: branchId, error: setupError } = await client.rpc('bootstrap_initial_admin', { p_full_name: name.trim() })
      if (setupError) throw setupError

      const { error: renameError } = await client.from('branches').update({ name: 'Mercier Barberi' }).eq('id', branchId)
      if (renameError) throw new Error(`El acceso se activó, pero no se pudo actualizar el nombre de la barbería: ${renameError.message}`)

      window.location.replace('/')
    } catch (cause) {
      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ''
      setError(message || 'No se pudo activar la barbería. Verifica tu conexión e inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  async function exitToLogin() {
    setSigningOut(true)
    setError('')
    try {
      await signOut()
      window.location.replace('/login')
    } catch (cause) {
      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ''
      setError(message || 'No se pudo cerrar la sesión. Inténtalo de nuevo.')
      setSigningOut(false)
    }
  }

  return <main className="login-screen first-admin-screen">
    <div className="login-brand"><img className="brand-logo" src="/mercier-logo.png" alt=""/><span>MERCIER <i>BARBERI</i></span></div>
    <section className="login-card first-admin-card">
      <div className="eyebrow"><ShieldCheck size={14} /> CONFIGURACIÓN INICIAL</div>
      <h1>Configura tu barbería</h1>
      <p className="muted">Esta pantalla sirve solo para activar al primer administrador. Si ya hay uno, cierra esta sesión e ingresa con la cuenta de ese administrador; desde Configuración podrá añadir esta cuenta.</p>
      <label className="first-admin-name">Nombre completo<input autoComplete="name" value={name} onChange={event => setName(event.target.value)} placeholder="Nombre del administrador" /><small>Lo sugerimos a partir del correo. Puedes corregirlo antes de continuar.</small></label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button className="button button-dark button-full" disabled={saving || !name.trim()} onClick={() => void activate()}>
        {saving ? 'Configurando…' : <>Activar como administrador <ArrowRight size={16} /></>}
      </button>
      <div className="login-note">La activación inicial solo acepta el correo autorizado por el propietario y solo se puede realizar una vez.</div>
      <div className="login-note">Si esta cuenta se creó en Supabase y quieres darle acceso de administrador, entra primero con el administrador actual y asígnala desde Configuración.</div>
      <button type="button" className="button button-light button-full first-admin-signout" disabled={signingOut} onClick={() => void exitToLogin()}><LogOut size={15}/>{signingOut ? 'Cerrando sesión…' : 'Cerrar sesión y volver al acceso'}</button>
    </section>
    <div className="login-footer">BARBERÍA · UÑAS · CUIDADO PERSONAL</div>
  </main>
}
