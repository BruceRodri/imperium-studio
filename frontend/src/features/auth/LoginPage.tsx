import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useAuth } from './useAuth'

export function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await signIn(email.trim().toLowerCase(), password)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : ''
      setError(message.toLowerCase().includes('invalid login credentials')
        ? 'Credenciales incorrectas.'
        : message || 'No se pudo iniciar sesión. Verifica la conexión e inténtalo de nuevo.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-screen">
      <div className="login-brand"><img className="brand-logo" src="/mercier-logo.png" alt=""/><span>MERCIER <i>BARBERI</i></span></div>
      <section className="login-card">
        <div className="eyebrow"><ShieldCheck size={14} /> ACCESO DEL EQUIPO</div>
        <h1>Bienvenido de vuelta</h1>
        <p className="muted">Ingresa con la cuenta que te asignó el administrador.</p>
        <form onSubmit={handleSubmit} className="login-form">
          <label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} placeholder="nombre@correo.com" /></label>
          <label>Contraseña<span className="password-input-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} placeholder="Tu contraseña" /><button type="button" className="password-toggle" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="button button-dark button-full" disabled={submitting}>
            {submitting ? 'Ingresando…' : <>Entrar al sistema <ArrowRight size={16} /></>}
          </button>
        </form>
      </section>
      <div className="login-footer">BARBERÍA · UÑAS · CUIDADO PERSONAL</div>
    </main>
  )
}
