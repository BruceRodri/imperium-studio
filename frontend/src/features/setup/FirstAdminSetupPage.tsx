import { useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { useAuth } from '../auth/useAuth'

export function FirstAdminSetupPage() {
  const { client, session } = useAuth()
  const [name, setName] = useState(String(session?.user.user_metadata.full_name || ''))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function activate() {
    if (!client) return
    setError('')
    setSaving(true)
    const { data: branchId, error: setupError } = await client.rpc('bootstrap_initial_admin', { p_full_name: name.trim() })
    if (setupError) {
      setError(setupError.message)
      setSaving(false)
      return
    }
    const { error: renameError } = await client.from('branches').update({ name: 'Mercier Barberi' }).eq('id', branchId)
    if (renameError) {
      setError(`Se activó el acceso, pero no se pudo actualizar el nombre de la sucursal: ${renameError.message}`)
      setSaving(false)
      return
    }
    window.location.replace('/')
  }

  return <main className="login-screen first-admin-screen">
    <div className="login-brand"><img className="brand-logo" src="/mercier-logo.png" alt=""/><span>MERCIER <i>BARBERI</i></span></div>
    <section className="login-card first-admin-card">
      <div className="eyebrow"><ShieldCheck size={14} /> CONFIGURACIÓN INICIAL</div>
      <h1>Activa tu sucursal</h1>
      <p className="muted">Tu correo ya fue confirmado. Completa el primer acceso para crear la sucursal principal y asignarte como administrador.</p>
      <label className="first-admin-name">Nombre completo<input autoComplete="name" value={name} onChange={event => setName(event.target.value)} placeholder="Nombre del administrador" /></label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button className="button button-dark button-full" disabled={saving || !name.trim()} onClick={() => void activate()}>
        {saving ? 'Activando sucursal…' : <>Activar como administrador <ArrowRight size={16} /></>}
      </button>
      <div className="login-note">La activación inicial solo acepta el correo autorizado por el propietario y solo se puede realizar una vez.</div>
    </section>
    <div className="login-footer">BARBERÍA · UÑAS · CUIDADO PERSONAL</div>
  </main>
}
