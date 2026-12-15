import { useEffect, useState, type FormEvent } from 'react'
import { Check, Eye, EyeOff, KeyRound, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth } from './useAuth'

export function ProfilePage() {
  const { client, session, membership } = useAuth()
  const [name, setName] = useState(session?.user.user_metadata?.full_name || '')
  const [phone, setPhone] = useState('')
  const [mustChangePassword, setMustChangePassword] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!client || !session) { setMustChangePassword(!client && membership?.role === 'barber'); return }
    let active = true
    void client.from('profiles').select('full_name,phone,must_change_password').eq('user_id', session.user.id).maybeSingle().then(({ data, error: loadError }) => {
      if (!active) return
      if (loadError) setError('No se pudo cargar el perfil. Inténtalo de nuevo.')
      if (data) { setName(data.full_name || ''); setPhone(data.phone || ''); setMustChangePassword(Boolean(data.must_change_password)) }
    })
    return () => { active = false }
  }, [client, membership?.role, session])

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice(''); setSavingProfile(true)
    const cleanName = name.trim()
    const cleanPhone = phone.replace(/\D/g, '')
    if (!cleanName || (cleanPhone.length > 0 && cleanPhone.length !== 10) || (membership?.role === 'barber' && cleanPhone.length !== 10)) { setError('Ingresa tu nombre y un celular ecuatoriano de 10 dígitos.'); setSavingProfile(false); return }
    if (client && session) {
      const { error: profileError } = await client.from('profiles').update({ full_name: cleanName, phone: cleanPhone || null }).eq('user_id', session.user.id)
      if (profileError) { setError(profileError.message); setSavingProfile(false); return }
      const { error: metadataError } = await client.auth.updateUser({ data: { full_name: cleanName, phone: cleanPhone } })
      if (metadataError) { setError('El perfil se guardó, pero no se pudo actualizar el nombre de la sesión.'); setSavingProfile(false); return }
    }
    setName(cleanName); setPhone(cleanPhone); setNotice('Tus datos de perfil se actualizaron.'); setSavingProfile(false)
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('')
    if (password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return }
    if (password !== confirmation) { setError('Las contraseñas no coinciden.'); return }
    if (!client) { setNotice('En la vista previa no se cambia ninguna contraseña real.'); return }
    setSavingPassword(true)
    const { error: passwordError } = await client.auth.updateUser({ password })
    if (passwordError) setError(passwordError.message)
    else { setPassword(''); setConfirmation(''); setMustChangePassword(false); setNotice('Contraseña actualizada. Ya puedes usarla en tu próximo inicio de sesión.') }
    setSavingPassword(false)
  }

  return <div className="business-module">
    <div className="page-heading-row module-page-heading"><div><div className="eyebrow">TU CUENTA</div><h1>Mi perfil</h1><p>Actualiza tus datos y protege el acceso a tu cuenta.</p></div><div className="profile-role"><UserRound size={15}/>{membership?.role === 'admin' ? 'Administrador' : 'Barbero'}</div></div>
    {error && <div className="inline-notice error-notice" role="alert">{error}</div>}
    {notice && <div className="inline-notice" role="status"><Check size={15}/>{notice}</div>}
    <div className="profile-grid">
      <section className="panel-card profile-card"><div className="panel-heading"><div><h2>Información personal</h2><p>Estos datos ayudan al equipo a identificarte.</p></div><UserRound size={18}/></div>
        <form onSubmit={saveProfile} className="profile-form">
          <label className="modal-field">Nombre completo<input autoComplete="name" required value={name} onChange={event=>setName(event.target.value)} placeholder="Tu nombre"/></label>
          <label className="modal-field">Correo de acceso<input type="email" value={session?.user.email || 'Vista previa'} readOnly/></label>
          {membership?.role === 'barber' && <label className="modal-field">Número de celular<input type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[0-9 +()-]{10,16}" required value={phone} onChange={event=>setPhone(event.target.value)} placeholder="099 123 4567"/></label>}
          <button className="button button-dark" disabled={savingProfile}>{savingProfile?'Guardando…':'Guardar perfil'}</button>
        </form>
      </section>
      <section className="panel-card profile-card"><div className="panel-heading"><div><h2>Seguridad de la cuenta</h2><p>Elige una clave personal difícil de adivinar.</p></div><ShieldCheck size={18}/></div>
        {membership?.role === 'barber' && mustChangePassword && <div className="profile-security-note"><KeyRound size={16}/><span><b>Recordatorio de seguridad</b><small>Tu contraseña es temporal. Puedes seguir usando la app y cambiarla aquí cuando te sea conveniente.</small></span></div>}
        <form onSubmit={changePassword} className="profile-form">
          <label className="modal-field">Nueva contraseña<span className="password-input-wrap"><input type={showPassword?'text':'password'} autoComplete="new-password" minLength={8} required value={password} onChange={event=>setPassword(event.target.value)} placeholder="Mínimo 8 caracteres"/><button type="button" className="password-toggle" aria-label={showPassword?'Ocultar contraseña':'Mostrar contraseña'} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>
          <label className="modal-field">Confirmar contraseña<span className="password-input-wrap"><input type={showConfirmation?'text':'password'} autoComplete="new-password" minLength={8} required value={confirmation} onChange={event=>setConfirmation(event.target.value)} placeholder="Escríbela otra vez"/><button type="button" className="password-toggle" aria-label={showConfirmation?'Ocultar contraseña':'Mostrar contraseña'} onClick={()=>setShowConfirmation(value=>!value)}>{showConfirmation?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>
          <small className="password-guidance">La contraseña debe tener al menos 8 caracteres.</small>
          <button className="button button-dark" disabled={savingPassword}><KeyRound size={15}/>{savingPassword?'Actualizando…':'Cambiar contraseña'}</button>
        </form>
      </section>
    </div>
  </div>
}
