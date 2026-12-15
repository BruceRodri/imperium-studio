import { useState, type FormEvent } from 'react'
import { Check, ClipboardCopy, KeyRound, ShieldCheck, UserPlus, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'

type CreateAdminResponse = { ok?: boolean; existing_account?: boolean; temporary_password?: string }

export function AdminCreationPanel() {
  const { client, membership } = useAuth()
  const [modalOpen, setModalOpen] = useState(false)
  const [accessPassword, setAccessPassword] = useState('')
  const [accessVerified, setAccessVerified] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [existingAccountAssigned, setExistingAccountAssigned] = useState(false)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function closeModal() {
    setModalOpen(false)
    setAccessPassword('')
    setAccessVerified(false)
    setFullName('')
    setEmail('')
    setTemporaryPassword('')
    setExistingAccountAssigned(false)
    setCopied(false)
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || !membership) {
      setError('Inicia sesión con un administrador para continuar.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const action = accessVerified ? 'create' : 'verify'
      const { data, error: functionError } = await client.functions.invoke<CreateAdminResponse>('create-admin', {
        body: {
          action,
          branch_id: membership.branchId,
          access_password: accessPassword,
          ...(accessVerified ? { full_name: fullName.trim(), email: email.trim().toLowerCase() } : {}),
        },
      })
      if (functionError) {
        let message = functionError.message
        try {
          const response = (functionError as { context?: Response }).context
          const payload = await response?.json() as { error?: string } | undefined
          if (payload?.error) message = payload.error
        } catch { /* Keep the function client's message if there is no response body. */ }
        throw new Error(message || 'No se pudo autorizar la creación del administrador.')
      }
      if (action === 'verify') {
        setAccessVerified(true)
        return
      }
      if (data?.existing_account) {
        setExistingAccountAssigned(true)
        setNotice(`Se asignó el rol de administrador a la cuenta existente de ${fullName.trim()}.`)
        return
      }
      if (!data?.temporary_password) throw new Error('No recibimos la contraseña temporal. Contacta con soporte antes de cerrar esta ventana.')
      setTemporaryPassword(data.temporary_password)
      setNotice(`Se creó la cuenta de administrador para ${fullName.trim()}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo añadir el administrador.')
    } finally {
      setSaving(false)
    }
  }

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(temporaryPassword)
      setCopied(true)
    } catch {
      setError('No se pudo copiar automáticamente. Selecciona la clave y cópiala manualmente.')
    }
  }

  if (membership?.role !== 'admin') return null

  return <>
    <article className="panel-card settings-card admin-creation-card">
      <div className="module-icon"><ShieldCheck size={20}/></div>
      <h2>Administradores</h2>
      <p>Añade otra cuenta con acceso administrativo a esta barbería. Se solicitará una contraseña adicional para autorizar la operación.</p>
      <button className="button button-dark" onClick={() => { setError(''); setModalOpen(true) }}><UserPlus size={15}/>Agregar administrador</button>
    </article>

    {modalOpen && <div className="modal-backdrop"><form className="modal-card" onSubmit={submit}>
      <div className="modal-head"><div><div className="eyebrow">ACCESO ADMINISTRATIVO</div><h2>{temporaryPassword ? 'Administrador creado' : existingAccountAssigned ? 'Acceso asignado' : accessVerified ? 'Agregar administrador' : 'Autorizar acceso'}</h2><p>{temporaryPassword ? `Entrega la contraseña temporal a ${fullName.trim()} por un canal privado.` : existingAccountAssigned ? `${fullName.trim()} ya puede iniciar sesión como administrador con su contraseña actual.` : accessVerified ? 'Crea una cuenta con permisos de administrador para esta barbería.' : 'Ingresa la contraseña de autorización para continuar.'}</p></div><button type="button" className="icon-button" onClick={closeModal} aria-label="Cerrar"><X size={18}/></button></div>
      {temporaryPassword || existingAccountAssigned ? <>
        <div className="credential-hint"><Check size={16}/><span><b>{existingAccountAssigned ? 'Acceso de administrador asignado' : 'Cuenta de administrador creada'}</b><small>{existingAccountAssigned ? 'La cuenta ya existía; podrá iniciar sesión con su correo y contraseña actual.' : 'La contraseña se muestra una sola vez. La persona podrá cambiarla desde Mi perfil.'}</small></span></div>
        {temporaryPassword && <label className="modal-field">Contraseña temporal<input readOnly value={temporaryPassword} onFocus={event => event.currentTarget.select()} autoComplete="off"/> </label>}
        <div className="modal-actions">{temporaryPassword && <button type="button" className="button button-light" onClick={() => void copyPassword()}><ClipboardCopy size={15}/>{copied ? 'Copiada' : 'Copiar clave'}</button>}<button type="button" className="button button-dark" onClick={closeModal}>Listo</button></div>
      </> : <>
        {!accessVerified ? <>
          <label className="modal-field">Contraseña de autorización<input type="password" autoComplete="off" value={accessPassword} onChange={event => setAccessPassword(event.target.value)} required/></label>
          <div className="credential-hint"><KeyRound size={16}/><span><b>Se requiere una clave adicional</b><small>Se valida en el servidor y no se guarda en el navegador.</small></span></div>
        </> : <>
          <label className="modal-field">Nombre completo<input autoComplete="name" minLength={2} maxLength={100} value={fullName} onChange={event => setFullName(event.target.value)} required placeholder="Nombre del administrador"/></label>
          <label className="modal-field">Correo electrónico<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required placeholder="admin@correo.com"/></label>
          <div className="credential-hint"><KeyRound size={16}/><span><b>Cuenta existente o nueva</b><small>Si el correo ya está en Supabase, se asignará el rol y conservará su contraseña. Si no existe, se creará una cuenta con clave temporal.</small></span></div>
        </>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="modal-actions"><button type="button" className="button button-light" onClick={closeModal}>Cancelar</button><button className="button button-dark" disabled={saving}>{saving ? 'Verificando…' : accessVerified ? 'Crear administrador' : 'Continuar'}</button></div>
      </>}
    </form></div>}
    {notice && <div className="inline-notice"><Check size={15}/>{notice}<button onClick={() => setNotice('')} aria-label="Cerrar aviso"><X size={14}/></button></div>}
  </>
}
