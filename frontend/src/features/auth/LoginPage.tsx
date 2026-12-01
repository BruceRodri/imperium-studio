import { useState, type FormEvent } from 'react'
import { ArrowRight, ArrowUpRight, Crown, Scissors, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from './useAuth'

export function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const demoModeEnabled = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_MODE === 'true'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await signIn(email.trim(), password)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : ''
      setError(message.toLowerCase().includes('invalid login credentials')
        ? 'Correo o contraseña incorrectos. En producción usa una cuenta creada en Supabase.'
        : message || 'No se pudo iniciar sesión. Verifica la conexión e inténtalo de nuevo.')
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
        <div className="login-note">Si no puedes ingresar, solicita al administrador que active tu cuenta.</div>
        {demoModeEnabled && <div className="login-demo">
          <div className="login-demo-heading"><span>MODO DE PRUEBA</span><small>Explora con datos de muestra</small></div>
          <div className="login-demo-actions">
            <Link to="/preview?role=barber" className="login-demo-button"><Scissors size={16}/><span>Barbero</span><ArrowUpRight size={14}/></Link>
            <Link to="/preview?role=admin" className="login-demo-button"><Crown size={16}/><span>Admin</span><ArrowUpRight size={14}/></Link>
          </div>
          <small className="login-demo-footnote">Estos accesos muestran datos de ejemplo y no modifican Supabase.</small>
        </div>}
      </section>
      <div className="login-footer">BARBERÍA · UÑAS · CUIDADO PERSONAL</div>
    </main>
  )
}
