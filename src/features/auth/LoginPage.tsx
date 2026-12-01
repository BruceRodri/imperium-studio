import { useState, type FormEvent } from 'react'
import { ArrowRight, Scissors, ShieldCheck } from 'lucide-react'
import { useAuth } from './useAuth'

export function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await signIn(email.trim(), password)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-screen">
      <div className="login-brand"><span className="brand-mark"><Scissors size={23} /></span><span>IMPERIUM <i>STUDIO</i></span></div>
      <section className="login-card">
        <div className="eyebrow"><ShieldCheck size={14} /> ACCESO DEL EQUIPO</div>
        <h1>Bienvenido de vuelta</h1>
        <p className="muted">Ingresa con la cuenta que te asignó el administrador.</p>
        <form onSubmit={handleSubmit} className="login-form">
          <label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="nombre@correo.com" /></label>
          <label>Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Tu contraseña" /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="button button-dark button-full" disabled={submitting}>
            {submitting ? 'Ingresando…' : <>Entrar al sistema <ArrowRight size={16} /></>}
          </button>
        </form>
        <div className="login-note">Si no tienes acceso, pide una invitación al administrador.</div>
      </section>
      <div className="login-footer">BARBERÍA · UÑAS · CUIDADO PERSONAL</div>
    </main>
  )
}
