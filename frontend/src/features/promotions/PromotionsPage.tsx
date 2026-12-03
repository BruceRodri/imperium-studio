import { useEffect, useState, type FormEvent } from 'react'
import { Check, Gift, Pencil, Plus, ToggleLeft, ToggleRight, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'

type Promotion = { id: string; title: string; description: string; price: number | null; is_membership: boolean; is_active: boolean }
const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })

export function PromotionsPage() {
  const { client, membership } = useAuth()
  const [rows, setRows] = useState<Promotion[]>([])
  const [editing, setEditing] = useState<Promotion | null>(null)
  const [modal, setModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function load() {
    if (!client || !membership) return
    const { data, error: loadError } = await client.from('promotions').select('id,title,description,price,is_membership,is_active').eq('branch_id', membership.branchId).order('created_at', { ascending: false })
    if (loadError) setError(loadError.message)
    setRows((data ?? []) as Promotion[])
  }
  useEffect(() => { void load() }, [client, membership])

  if (membership?.role !== 'admin') return <div className="screen-center"><div className="notice-card"><b>Esta sección es para administración.</b><p>Consulta las promociones públicas desde la página de reservas.</p></div></div>

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || !membership) return
    const form = new FormData(event.currentTarget)
    const values = { title: String(form.get('title') ?? '').trim(), description: String(form.get('description') ?? '').trim(), price: String(form.get('price') ?? '') ? Number(form.get('price')) : null, is_membership: form.get('is_membership') === 'on' }
    setSaving(true); setError('')
    const result = editing
      ? await client.from('promotions').update(values).eq('id', editing.id).eq('branch_id', membership.branchId)
      : await client.from('promotions').insert({ ...values, branch_id: membership.branchId })
    if (result.error) { setError(result.error.message); setSaving(false); return }
    setModal(false); setEditing(null); setSaving(false); setNotice(editing ? 'Promoción actualizada.' : 'Promoción publicada.'); await load()
  }

  async function toggle(row: Promotion) {
    if (!client || !membership) return
    const { error: saveError } = await client.from('promotions').update({ is_active: !row.is_active }).eq('id', row.id).eq('branch_id', membership.branchId)
    if (saveError) { setError(saveError.message); return }
    await load()
  }

  return <div className="business-module">
    <div className="page-heading-row module-page-heading"><div><div className="eyebrow">COMUNICACIÓN CON CLIENTES</div><h1>Promociones</h1><p>Publica ofertas y membresías para que aparezcan en la página de reservas.</p></div><button className="button button-dark" onClick={() => { setEditing(null); setModal(true) }}><Plus size={16}/>Nueva promoción</button></div>
    {notice && <div className="inline-notice"><Check size={15}/>{notice}<button onClick={() => setNotice('')} aria-label="Cerrar"><X size={14}/></button></div>}
    {error && <div className="inline-notice error-notice">{error}<button onClick={() => setError('')} aria-label="Cerrar"><X size={14}/></button></div>}
    <div className="promotion-grid">{rows.map(row => <article className={`promotion-card ${!row.is_active ? 'promotion-inactive' : ''}`} key={row.id}><div className="promotion-card-icon"><Gift size={18}/></div><div className="promotion-card-top"><span className="eyebrow">{row.is_membership ? 'MEMBRESÍA / SUSCRIPCIÓN' : 'PROMOCIÓN'}</span><span className={`status-tag ${row.is_active ? 'disponible' : 'agotado'}`}>{row.is_active ? 'Visible al cliente' : 'Oculta'}</span></div><h2>{row.title}</h2><p>{row.description || 'Sin descripción adicional.'}</p>{row.price != null && <strong className="promotion-price">{money.format(Number(row.price))}{row.is_membership ? ' / mes' : ''}</strong>}<div className="promotion-card-actions"><button className="row-action" onClick={() => { setEditing(row); setModal(true) }}><Pencil size={14}/>Editar</button><button className="row-action" onClick={() => void toggle(row)}>{row.is_active ? <ToggleRight size={16}/> : <ToggleLeft size={16}/ >}{row.is_active ? 'Ocultar' : 'Publicar'}</button></div></article>)}{rows.length === 0 && <div className="empty-state promotion-empty"><div className="empty-icon"><Gift size={19}/></div><b>Aún no hay promociones</b><span>Crea una oferta o una membresía para mostrarla a tus clientes.</span></div>}</div>
    <p className="promotion-footnote">Las membresías se contratan y pagan en el local. La app solo muestra la información; no procesa pagos.</p>
    {modal && <div className="modal-backdrop"><form className="modal-card" onSubmit={event => void save(event)}><div className="modal-head"><div><div className="eyebrow">PROMOCIONES</div><h2>{editing ? 'Editar promoción' : 'Nueva promoción'}</h2><p>Los cambios se verán en la página pública de reservas.</p></div><button type="button" className="icon-button" onClick={() => setModal(false)} aria-label="Cerrar"><X size={18}/></button></div><label className="modal-field">Nombre<input name="title" defaultValue={editing?.title ?? ''} maxLength={100} required placeholder="Ej. Suscripción mensual"/></label><label className="modal-field">Descripción<textarea name="description" defaultValue={editing?.description ?? ''} rows={3} placeholder="Qué incluye la promoción"/></label><div className="field-pair"><label className="modal-field">Precio (USD, opcional)<input name="price" type="number" min="0" step="0.01" defaultValue={editing?.price ?? ''} placeholder="30.00"/></label><label className="modal-check-field"><input name="is_membership" type="checkbox" defaultChecked={editing?.is_membership ?? false}/>Es membresía mensual</label></div>{error && <div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="button button-light" onClick={() => setModal(false)}>Cancelar</button><button className="button button-dark" disabled={saving}><Check size={15}/>{saving ? 'Guardando…' : 'Guardar promoción'}</button></div></form></div>}
  </div>
}
