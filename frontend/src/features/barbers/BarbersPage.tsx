import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Check, ClipboardCopy, KeyRound, Pencil, Search, ToggleLeft, ToggleRight, UserRound, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { useDemoStore, type DemoBarber } from '../shared/demo-store'

type Barber = DemoBarber & { user_id?: string; phone?: string | null }
type ManageBarberResponse = { temporary_password?: string; email?: string }

export function BarbersPage() {
  const { client, membership } = useAuth()
  const demo = useDemoStore()
  const [barbers, setBarbers] = useState<Barber[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(Boolean(client))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(false)
  const [editing, setEditing] = useState<Barber | null>(null)
  const [editName, setEditName] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editEmailLoading, setEditEmailLoading] = useState(false)
  const [resetTarget, setResetTarget] = useState<Barber | null>(null)
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [copiedPassword, setCopiedPassword] = useState(false)
  const [busyUserId, setBusyUserId] = useState('')
  const [saving, setSaving] = useState(false)

  async function load() {
    if (!client) {
      setBarbers(demo?.barbers ?? [])
      setLoading(false)
      return
    }
    if (!membership) return
    setLoading(true)
    const { data, error: loadError } = await client
      .from('branch_memberships')
      .select('user_id,is_active')
      .eq('branch_id', membership.branchId)
      .eq('role', 'barber')
      .order('is_active', { ascending: false })
    if (loadError) {
      setError(loadError.message)
      setLoading(false)
      return
    }
    const ids = (data ?? []).map(member => member.user_id)
    const profileResult = ids.length
      ? await client.from('profiles').select('user_id,full_name,phone').in('user_id', ids)
      : { data: [], error: null }
    if (profileResult.error) setError(profileResult.error.message)
    const profiles = (profileResult.data ?? []) as { user_id: string; full_name: string; phone: string | null }[]
    const profileByUser = new Map(profiles.map(profile => [profile.user_id, profile]))
    setBarbers((data ?? []).map(member => {
      const profile = profileByUser.get(member.user_id)
      return {
        id: member.user_id,
        user_id: member.user_id,
        name: profile?.full_name || 'Barbero',
        phone: profile?.phone ?? null,
        specialty: 'Barbería',
        active: member.is_active,
      }
    }))
    setLoading(false)
  }

  useEffect(() => { void load() }, [client, membership, demo?.barbers])

  const active = barbers.filter(item => item.active)
  const visible = useMemo(
    () => barbers.filter(item => `${item.name} ${item.specialty} ${item.phone ?? ''}`.toLowerCase().includes(search.toLowerCase())),
    [barbers, search],
  )

  async function changeStatus(barber: Barber) {
    if (!membership) return
    const nextStatus = !barber.active
    if (client) {
      const { error: saveError } = await client.from('branch_memberships')
        .update({ is_active: nextStatus })
        .eq('branch_id', membership.branchId)
        .eq('user_id', barber.user_id ?? barber.id)
      if (saveError) { setError(saveError.message); return }
      await load()
    } else {
      const next = barbers.map(person => person.id === barber.id ? { ...person, active: nextStatus } : person)
      setBarbers(next)
      demo?.setBarbers(next)
    }
    setNotice(nextStatus
      ? `${barber.name} volvió a estar activo.`
      : `${barber.name} fue desactivado. Sus ventas y servicios anteriores se conservan.`)
  }

  async function createBarber(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!membership) return
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const email = String(data.get('email')).trim()
    const phone = String(data.get('phone')).trim()
    if (!/^\d{10}$/.test(phone)) { setError('Ingresa un celular de exactamente 10 dígitos, solo números.'); return }
    setSaving(true)
    setError('')
    try {
      if (client) {
        const { error: createError } = await client.functions.invoke('create-barber', {
          body: { branch_id: membership.branchId, full_name: name, email, phone },
        })
        if (createError) throw createError
        await load()
      } else {
        const newBarber: Barber = { id: `demo-barber-${Date.now()}`, name, phone, specialty: 'Nuevo integrante', active: true }
        const next = [newBarber, ...barbers]
        setBarbers(next)
        demo?.setBarbers(next)
      }
      setModal(false)
      setNotice(`Cuenta de ${name} creada. Su celular será la contraseña temporal; compártela en privado.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear la cuenta del barbero.')
    } finally {
      setSaving(false)
    }
  }

  async function updateBarber(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!membership || !editing) return
    const name = editName.trim()
    const phone = editPhone.trim()
    if (name.length < 2) { setError('Escribe el nombre completo del barbero.'); return }
    if (!/^\d{10}$/.test(phone)) { setError('Ingresa un celular de exactamente 10 dígitos, solo números.'); return }
    setSaving(true)
    setError('')
    try {
      if (client) {
        const { error: updateError } = await client.functions.invoke('manage-barber', {
          body: {
            action: 'update',
            branch_id: membership.branchId,
            user_id: editing.user_id ?? editing.id,
            full_name: name,
            phone,
          },
        })
        if (updateError) throw updateError
        await load()
      } else {
        const next = barbers.map(person => person.id === editing.id ? { ...person, name, phone } : person)
        setBarbers(next)
        demo?.setBarbers(next)
      }
      setNotice(`Datos de ${name} actualizados. El correo de acceso se mantiene sin cambios.`)
      setEditing(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron actualizar los datos del barbero.')
    } finally {
      setSaving(false)
    }
  }

  async function editBarber(barber: Barber) {
    setError('')
    setEditing(barber)
    setEditName(barber.name)
    setEditPhone(barber.phone ?? '')
    setEditEmail('')
    if (!client || !membership) return
    setEditEmailLoading(true)
    try {
      const { data, error: emailError } = await client.functions.invoke<ManageBarberResponse>('manage-barber', {
        body: { action: 'get_email', branch_id: membership.branchId, user_id: barber.user_id ?? barber.id },
      })
      if (emailError) throw emailError
      setEditEmail(data?.email ?? '')
      if (!data?.email) setError('No se encontró el correo de acceso de este barbero.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cargar el correo del barbero.')
    } finally {
      setEditEmailLoading(false)
    }
  }

  async function resetPassword() {
    if (!membership || !resetTarget) return
    const barber = resetTarget
    const userId = barber.user_id ?? barber.id
    setBusyUserId(userId)
    setError('')
    try {
      let password: string
      if (client) {
        const { data, error: resetError } = await client.functions.invoke<ManageBarberResponse>('manage-barber', {
          body: { action: 'reset_password', branch_id: membership.branchId, user_id: userId },
        })
        if (resetError) throw resetError
        password = data?.temporary_password ?? ''
        if (!password) throw new Error('El sistema no devolvió la clave temporal. Vuelve a intentarlo.')
      } else {
        password = `Demo-${Math.random().toString(36).slice(2, 10)}!`
      }
      setTemporaryPassword(password)
      setCopiedPassword(false)
      setResetTarget(barber)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo restablecer la contraseña.')
      setResetTarget(null)
    } finally {
      setBusyUserId('')
    }
  }

  async function copyTemporaryPassword() {
    try {
      await navigator.clipboard.writeText(temporaryPassword)
      setCopiedPassword(true)
    } catch {
      setError('No se pudo copiar automáticamente. Selecciona la clave y cópiala manualmente.')
    }
  }

  function closeResetResult() {
    setResetTarget(null)
    setTemporaryPassword('')
    setCopiedPassword(false)
  }

  if (membership?.role !== 'admin') return <div className="screen-center"><div className="notice-card"><b>Solo administración puede gestionar el equipo.</b></div></div>

  return <div className="business-module">
    <div className="page-heading-row module-page-heading">
      <div><div className="eyebrow">EQUIPO Y ACCESOS</div><h1>Barberos</h1><p>Consulta el equipo y administra sus accesos sin perder el historial.</p></div>
      <button className="button button-dark" onClick={() => { setError(''); setModal(true) }}><UserRound size={15}/>Agregar barbero</button>
    </div>
    {!client && <div className="preview-banner module-demo-banner"><b>DEMO DE EQUIPO</b><span>Desactivar oculta al barbero de las operaciones nuevas; no borra sus datos ni ventas previas.</span></div>}
    {error && <div className="inline-notice error-notice">{error}<button onClick={() => setError('')}><X size={14}/></button></div>}
    {notice && <div className="inline-notice"><Check size={15}/>{notice}<button onClick={() => setNotice('')}><X size={14}/></button></div>}
    <section className="stats-grid module-stats">
      <article className="stat-card"><span>Barberos activos</span><strong>{active.length}</strong><small>Con acceso a Mercier Barberi</small></article>
      <article className="stat-card"><span>Accesos desactivados</span><strong>{barbers.length - active.length}</strong><small>Historial conservado</small></article>
      <article className="stat-card"><span>Historial</span><strong>Completo</strong><small>Servicios y productos atribuidos</small></article>
    </section>
    <section className="panel-card data-panel">
      <div className="panel-heading table-panel-heading"><div><h2>Equipo de la barbería</h2><p>Las ventas registradas por cada persona aparecen también en el historial general.</p></div><UserRound size={18}/></div>
      <div className="table-tools"><label className="search-box"><Search size={15}/><input placeholder="Buscar barbero..." value={search} onChange={event => setSearch(event.target.value)}/></label><span className="results-count">{visible.length} perfiles</span></div>
      <div className="table-scroll"><table>
        <thead><tr><th>Barbero</th><th>Celular</th><th>Especialidad</th><th>Estado de acceso</th><th>Acciones</th></tr></thead>
        <tbody>
          {visible.map(barber => <tr key={barber.id}>
            <td data-label="Barbero"><b className="table-primary">{barber.name}</b><small className="table-secondary">{barber.active ? 'Miembro del equipo' : 'Acceso pausado · datos conservados'}</small></td>
            <td data-label="Celular">{barber.phone || '—'}</td>
            <td data-label="Especialidad">{barber.specialty}</td>
            <td data-label="Estado de acceso"><span className={`status-tag ${barber.active ? 'disponible' : 'agotado'}`}>{barber.active ? 'Activo' : 'Desactivado'}</span></td>
            <td data-label="Acciones"><div className="service-actions">
              <button className="row-action" onClick={() => void editBarber(barber)}><Pencil size={13}/>Editar</button>
              <button className="row-action" disabled={busyUserId === (barber.user_id ?? barber.id)} onClick={() => { setError(''); setResetTarget(barber); setTemporaryPassword('') }}><KeyRound size={14}/>Restablecer contraseña</button>
              <button className="row-action" onClick={() => void changeStatus(barber)}>{barber.active ? <><ToggleRight size={16}/>Desactivar acceso</> : <><ToggleLeft size={16}/>Reactivar acceso</>}</button>
            </div></td>
          </tr>)}
          {!loading && visible.length === 0 && <tr><td className="no-results" colSpan={5}>No hay barberos con ese nombre.</td></tr>}
        </tbody>
      </table></div>
    </section>
    <p className="module-footnote">Desactivar es una baja lógica: el barbero deja de iniciar sesión y no aparece en nuevas ventas o citas. Editar cambia nombre y celular. Restablecer genera una clave temporal y obliga a cambiarla al entrar.</p>

    {modal && <div className="modal-backdrop"><form className="modal-card" onSubmit={createBarber}>
      <div className="modal-head"><div><div className="eyebrow">ACCESO DE EQUIPO</div><h2>Agregar barbero</h2><p>El celular será su clave temporal y deberá cambiarla al ingresar.</p></div><button type="button" className="icon-button" onClick={() => setModal(false)} aria-label="Cerrar"><X size={18}/></button></div>
      <label className="modal-field">Nombre completo<input name="name" required placeholder="Nombre del barbero"/></label>
      <label className="modal-field">Correo electrónico<input name="email" type="email" required placeholder="barbero@correo.com"/></label>
      <label className="modal-field">Número de celular<input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[0-9]{10}" minLength={10} maxLength={10} onInput={event => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 10) }} required placeholder="0991234567"/><small>Escribe exactamente 10 números, sin espacios. Usaremos ese número como contraseña temporal.</small></label>
      <div className="credential-hint"><KeyRound size={16}/><span><b>Acceso inicial sencillo</b><small>El barbero inicia con su correo y número de celular.</small></span></div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-light" onClick={() => setModal(false)}>Cancelar</button><button className="button button-dark" disabled={saving}><KeyRound size={15}/>{saving ? 'Creando…' : 'Crear cuenta'}</button></div>
    </form></div>}

    {editing && <div className="modal-backdrop"><form className="modal-card" onSubmit={updateBarber}>
      <div className="modal-head"><div><div className="eyebrow">DATOS DEL EQUIPO</div><h2>Editar barbero</h2><p>El correo de acceso no se puede cambiar desde este formulario.</p></div><button type="button" className="icon-button" onClick={() => setEditing(null)} aria-label="Cerrar"><X size={18}/></button></div>
      <label className="modal-field">Nombre completo<input value={editName} onChange={event => setEditName(event.target.value)} minLength={2} maxLength={100} required/></label>
      <label className="modal-field">Correo electrónico<input value={editEmailLoading ? '' : editEmail || 'No disponible'} readOnly/></label>
      <label className="modal-field">Celular<input value={editPhone} onChange={event => setEditPhone(event.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" pattern="[0-9]{10}" minLength={10} maxLength={10} required/><small>10 dígitos. Este número no se cambia automáticamente en la contraseña.</small></label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-light" onClick={() => setEditing(null)}>Cancelar</button><button className="button button-dark" disabled={saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</button></div>
    </form></div>}

    {resetTarget && !temporaryPassword && <div className="modal-backdrop"><div className="modal-card">
      <div className="modal-head"><div><div className="eyebrow">SEGURIDAD DE LA CUENTA</div><h2>Restablecer contraseña</h2><p>Se reemplazará la contraseña actual de <b>{resetTarget.name}</b>.</p></div><button type="button" className="icon-button" onClick={() => setResetTarget(null)} aria-label="Cerrar"><X size={18}/></button></div>
      <div className="credential-hint"><KeyRound size={16}/><span><b>Se generará una clave temporal aleatoria</b><small>Se mostrará una sola vez. Compártela en privado; al entrar, el barbero deberá elegir su propia contraseña.</small></span></div>
      {busyUserId && <p role="status">Generando clave temporal…</p>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-light" disabled={Boolean(busyUserId)} onClick={() => setResetTarget(null)}>Cancelar</button><button type="button" className="button button-dark" disabled={Boolean(busyUserId)} onClick={() => void resetPassword()}>{busyUserId ? 'Restableciendo…' : 'Generar clave temporal'}</button></div>
    </div></div>}

    {resetTarget && temporaryPassword && <div className="modal-backdrop"><section className="modal-card" aria-labelledby="temporary-password-title">
      <div className="modal-head"><div><div className="eyebrow">CLAVE TEMPORAL</div><h2 id="temporary-password-title">Restablecimiento completado</h2><p>Entrégale esta clave a <b>{resetTarget.name}</b> por un canal privado. Solo se muestra en esta pantalla.</p></div><button type="button" className="icon-button" onClick={closeResetResult} aria-label="Cerrar"><X size={18}/></button></div>
      <label className="modal-field">Contraseña temporal<input readOnly value={temporaryPassword} onFocus={event => event.currentTarget.select()} autoComplete="off"/></label>
      <div className="modal-actions"><button type="button" className="button button-light" onClick={copyTemporaryPassword}><ClipboardCopy size={15}/>{copiedPassword ? 'Copiada' : 'Copiar clave'}</button><button type="button" className="button button-dark" onClick={closeResetResult}>Listo</button></div>
    </section></div>}
  </div>
}
