import { useEffect, useState, type FormEvent } from 'react'
import { Check, Eye, EyeOff, KeyRound, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth } from './useAuth'

export function ProfilePage() {
  const { client, session, membership } = useAuth()
  const [name, setName] = useState(session?.user.user_metadata?.full_name || '')
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(Boolean(client))
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!client || !session) { setLoading(false); return }
    let active = true
    void client.from('profiles').select('full_name,phone').eq('user_id', session.user.id).maybeSingle().then(({ data, error: loadError }) => {
      if (!active) return
      if (loadError) setError('No se pudo cargar el perfil. Inténtalo de nuevo.')
      if (data) { setName(data.full_name || ''); setPhone(data.phone || '') }
      setLoading(false)
    })
    return () => { active = false }
  }, [client, session])

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice(''); setSavingProfile(true)
    const cleanName = name.trim()
    const cleanPhone = phone.replace(/\D/g, '')
    if (!cleanName || cleanPhone.length !== 10) { setError('Ingresa tu nombre y un celular ecuatoriano de 10 dígitos.'); setSavingProfile(false); return }
    if (client && session) {
      const { error: profileError } = await client.from('profiles').update({ full_name: cleanName, phone: cleanPhone }).eq('user_id', session.user.id)
      if (profileError) { setError(profileError.message); setSavingProfile(false); return }
      const { error: metadataError } = await client.auth.updateUser({ data: { full_name: cleanName, phone: cleanPhone } })
      if (metadataError) { setError('El perfil se guardó, pero no se pudo actualizar el nombre de la sesión.'); setSavingProfile(false); return }
    }
    setName(cleanName); setPhone(cleanPhone); setNotice('Tus datos de perfil se actualizaron.'); setSavingProfile(false)
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('')
    if (password.length < 12) { setError('La nueva contraseña debe tener al menos 12 caracteres.'); return }
    if (password !== confirmation) { setError('Las contraseñas no coinciden.'); return }
    if (!client) { setNotice('En la vista previa no se cambia ninguna contraseña real.'); return }
    setSavingPassword(true)
    const { error: passwordError } = await client.auth.updateUser({ password })
    if (passwordError) setError(passwordError.message)
    else { setPassword(''); setConfirmation(''); setNotice('Contraseña actualizada. Ya puedes usarla en tu próximo inicio de sesión.') }
    setSavingPassword(false)
  }

  if (loading) return <div className="screen-center"><span className="spinner"/>Cargando perfil…</div>

  return <div className="business-module">
    <div className="page-heading-row module-page-heading"><div><div className="eyebrow">TU CUENTA</div><h1>Mi perfil</h1><p>Actualiza tus datos y protege el acceso a tu cuenta.</p></div><div className="profile-role"><UserRound size={15}/>{membership?.role === 'admin' ? 'Administrador' : 'Barbero'}</div></div>
    {error && <div className="inline-notice error-notice" role="alert">{error}</div>}
    {notice && <div className="inline-notice" role="status"><Check size={15}/>{notice}</div>}
    <div className="profile-grid">
      <section className="panel-card profile-card"><div className="panel-heading"><div><h2>Información personal</h2><p>Estos datos ayudan al equipo a identificarte.</p></div><UserRound size={18}/></div>
        <form onSubmit={saveProfile} className="profile-form">
          <label className="modal-field">Nombre completo<input autoComplete="name" required value={name} onChange={event=>setName(event.target.value)} placeholder="Tu nombre"/></label>
          <label className="modal-field">Correo de acceso<input type="email" value={session?.user.email || 'Vista previa'} readOnly/><small>Para cambiar el correo, solicita ayuda al administrador.</small></label>
          <label className="modal-field">Número de celular<input type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[0-9 +()-]{10,16}" required value={phone} onChange={event=>setPhone(event.target.value)} placeholder="099 123 4567"/><small>Actualizar el número aquí no cambia tu contraseña actual.</small></label>
          <button className="button button-dark" disabled={savingProfile}>{savingProfile?'Guardando…':'Guardar perfil'}</button>
        </form>
      </section>
      <section className="panel-card profile-card"><div className="panel-heading"><div><h2>Seguridad de la cuenta</h2><p>Elige una clave personal difícil de adivinar.</p></div><ShieldCheck size={18}/></div>
        <div className="profile-security-note"><KeyRound size={16}/><span><b>¿Primera vez aquí?</b><small>Si administración te registró, puedes entrar usando tu correo y el celular que compartiste. Cámbialo ahora por una contraseña personal.</small></span></div>
        <form onSubmit={changePassword} className="profile-form">
          <label className="modal-field">Nueva contraseña<span className="password-input-wrap"><input type={showPassword?'text':'password'} autoComplete="new-password" minLength={12} required value={password} onChange={event=>setPassword(event.target.value)} placeholder="Al menos 12 caracteres"/><button type="button" className="password-toggle" aria-label={showPassword?'Ocultar contraseña':'Mostrar contraseña'} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>
          <label className="modal-field">Confirmar contraseña<span className="password-input-wrap"><input type={showConfirmation?'text':'password'} autoComplete="new-password" minLength={12} required value={confirmation} onChange={event=>setConfirmation(event.target.value)} placeholder="Escríbela otra vez"/><button type="button" className="password-toggle" aria-label={showConfirmation?'Ocultar contraseña':'Mostrar contraseña'} onClick={()=>setShowConfirmation(value=>!value)}>{showConfirmation?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>
          <small className="password-guidance">Usa 12 caracteres o más. Combina palabras, números y símbolos; evita usar tu número de celular.</small>
          <button className="button button-dark" disabled={savingPassword}><KeyRound size={15}/>{savingPassword?'Actualizando…':'Cambiar contraseña'}</button>
        </form>
      </section>
    </div>
  </div>
}
