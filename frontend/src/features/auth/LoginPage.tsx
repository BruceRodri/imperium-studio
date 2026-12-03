import { useState, type FormEvent } from 'react'
import { ArrowRight, ArrowUpRight, Crown, Eye, EyeOff, Scissors, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from './useAuth'

export function LoginPage() {
  const { client, signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [firstAccess, setFirstAccess] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const demoModeEnabled = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_MODE === 'true'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')
    setSubmitting(true)
    try {
      if (firstAccess) {
        if (!client) throw new Error('Supabase no está configurado en esta versión.')
        const { error: signUpError } = await client.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}/`,
          },
        })
        if (signUpError) throw signUpError
        setSuccess('Te enviamos un correo para confirmar la cuenta. Ábrelo en este dispositivo y luego activa la sucursal como administrador.')
      } else {
        await signIn(email.trim(), password)
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : ''
      setError(message.toLowerCase().includes('invalid login credentials')
        ? 'Correo o contraseña incorrectos. Si es el primer acceso, configura la cuenta inicial.'
        : message || (firstAccess ? 'No se pudo crear la cuenta. Verifica el correo e inténtalo de nuevo.' : 'No se pudo iniciar sesión. Verifica la conexión e inténtalo de nuevo.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-screen">
      <div className="login-brand"><img className="brand-logo" src="/mercier-logo.png" alt=""/><span>MERCIER <i>BARBERI</i></span></div>
      <section className="login-card">
        <div className="eyebrow"><ShieldCheck size={14} /> ACCESO DEL EQUIPO</div>
        <h1>{firstAccess ? 'Activa el primer acceso' : 'Bienvenido de vuelta'}</h1>
        <p className="muted">{firstAccess ? 'Crea la cuenta inicial. El correo debe confirmarse antes de activar la sucursal.' : 'Ingresa con la cuenta que te asignó el administrador.'}</p>
        <form onSubmit={handleSubmit} className="login-form">
          {firstAccess && <label>Nombre completo<input autoComplete="name" required value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Nombre del administrador" /></label>}
          <label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="nombre@correo.com" /></label>
          <label>Contraseña<span className="password-input-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={firstAccess ? 'new-password' : 'current-password'} minLength={firstAccess ? 12 : undefined} required value={password} onChange={e => setPassword(e.target.value)} placeholder={firstAccess ? 'Mínimo 12 caracteres' : 'Tu contraseña'} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          {success && <div className="login-success" role="status">{success}</div>}
          <button className="button button-dark button-full" disabled={submitting}>
            {submitting ? (firstAccess ? 'Creando cuenta…' : 'Ingresando…') : <>{firstAccess ? 'Crear cuenta inicial' : 'Entrar al sistema'} <ArrowRight size={16} /></>}
          </button>
        </form>
        <div className="login-note">{firstAccess ? <button type="button" className="login-mode-toggle" onClick={() => { setFirstAccess(false); setError(''); setSuccess('') }}>Volver al inicio de sesión</button> : <>Si no puedes ingresar, solicita al administrador que active tu cuenta.</>}</div>
        {!firstAccess && client && <button type="button" className="login-mode-toggle login-first-access" onClick={() => { setFirstAccess(true); setError(''); setSuccess('') }}>¿Es el primer acceso? Configurar administrador</button>}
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
