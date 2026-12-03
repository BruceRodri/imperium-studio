import { useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, Check, Clock3, Gift, Scissors, X } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { dateTimeInputInTimeZone, parseDateTimeInputInTimeZone } from '../shared/time-zone'

type Catalog = { branch: { id: string; name: string; address: string | null; phone: string | null; timezone: string }; services: { id: string; name: string; price: number }[]; barbers: { id: string; name: string }[]; promotions: { id: string; title: string; description: string; price: number | null; is_membership: boolean }[] }
const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })

export function PublicBookingPage({ preview = false }: { preview?: boolean }) {
  const { branchId = '' } = useParams()
  const { client } = useAuth()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  useEffect(() => {
    let active = true
    if (preview) {
      setCatalog({
        branch: { id: 'preview-branch', name: 'Local principal', address: 'Quito, Ecuador', phone: '099 123 4567', timezone: 'America/Guayaquil' },
        services: [
          { id: 'demo-cut', name: 'Corte clásico', price: 12 },
          { id: 'demo-fade', name: 'Fade + barba', price: 18 },
          { id: 'demo-design', name: 'Corte + diseño', price: 16 },
        ],
        barbers: [{ id: 'demo-diego', name: 'Diego Pérez' }, { id: 'demo-luis', name: 'Luis Andrade' }],
        promotions: [
          { id: 'demo-membership', title: 'Membresía mensual', description: 'Cortes ilimitados durante el mes.', price: 30, is_membership: true },
          { id: 'demo-promo', title: 'Corte + barba', description: 'Un look completo a precio especial.', price: 18, is_membership: false },
        ],
      })
      setLoading(false)
      return () => { active = false }
    }
    if (!client || !branchId) { setLoading(false); return }
    void client.rpc('get_public_booking_catalog', { p_branch_id: branchId }).then(({ data, error: loadError }) => {
      if (!active) return
      if (loadError) setError(loadError.message)
      setCatalog((data as unknown as Catalog) ?? null)
      setLoading(false)
    })
    return () => { active = false }
  }, [client, branchId, preview])

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!catalog) return
    const form = new FormData(event.currentTarget)
    const localStart = String(form.get('starts_at') ?? '')
    const starts = parseDateTimeInputInTimeZone(localStart, catalog.branch.timezone)
    if (Number.isNaN(starts.getTime())) { setError('Selecciona una fecha y hora.'); return }
    setSaving(true); setError('')
    const formElement = event.currentTarget
    if (preview) {
      setSuccess(true)
      setSaving(false)
      formElement.reset()
      return
    }
    if (!client) { setError('No se pudo conectar con el sistema de reservas.'); setSaving(false); return }
    const { error: saveError } = await client.rpc('create_public_appointment', {
      p_branch_id: branchId,
      p_service_id: String(form.get('service') ?? ''),
      p_barber_user_id: String(form.get('barber') ?? '') || null,
      p_customer_name: String(form.get('name') ?? '').trim(),
      p_customer_phone: String(form.get('phone') ?? '').trim(),
      p_starts_at: starts.toISOString(),
    })
    setSaving(false)
    if (saveError) { setError(saveError.message); return }
    setSuccess(true)
    formElement.reset()
  }

  const minTime = new Date(Date.now() + 30 * 60_000)
  minTime.setSeconds(0, 0)
  minTime.setMinutes(Math.ceil(minTime.getMinutes() / 30) * 30)
  return <main className={`public-booking-page ${preview ? 'public-booking-preview' : ''}`}>
    {preview && <div className="customer-preview-banner"><span><b>VISTA PREVIA DEL CLIENTE</b><small>Los datos son de muestra; las reservas no se guardan.</small></span><Link className="button button-light" to="/preview?role=admin">Volver a las demos</Link></div>}
    <header className="public-brand"><img src="/mercier-logo.png" alt="Mercier Barberi"/><div><span className="eyebrow">BARBERÍA</span><h1>Mercier Barberi</h1><p>{catalog?.branch.name ? `${catalog.branch.name} · ` : ''}Reserva tu próximo corte.</p></div></header>
    {loading ? <div className="public-loading"><span className="spinner"/>Cargando servicios…</div> : !catalog ? <section className="public-message"><h2>No encontramos esta barbería</h2><p>Verifica el enlace de reserva o contáctanos directamente.</p></section> : <div className="public-booking-layout">
      <section className="public-panel booking-form-panel"><div className="public-section-heading"><div className="public-icon"><CalendarDays size={18}/></div><div><span className="eyebrow">RESERVAS</span><h2>Agenda tu cita</h2><p>Elige el servicio y la hora que prefieres.</p></div></div>
        {success && <div className="public-success"><Check size={17}/><span><b>Solicitud enviada</b><small>La administradora revisará tu reserva. Si elegiste un barbero, el horario quedó solicitado con esa persona.</small></span><button type="button" onClick={() => setSuccess(false)} aria-label="Cerrar"><X size={15}/></button></div>}
        <form onSubmit={event => void book(event)} className="public-form"><label>Servicio<select name="service" required defaultValue=""><option value="" disabled>Selecciona un servicio</option>{catalog.services.map(service => <option key={service.id} value={service.id}>{service.name} · {money.format(Number(service.price))}</option>)}</select></label><label>Barbero<select name="barber" defaultValue=""><option value="">Cualquiera disponible · asignación de administración</option>{catalog.barbers.map(barber => <option key={barber.id} value={barber.id}>{barber.name}</option>)}</select></label><label>Fecha y hora<input name="starts_at" type="datetime-local" step="1800" min={dateTimeInputInTimeZone(minTime, catalog.branch.timezone)} required/></label><div className="public-form-pair"><label>Tu nombre<input name="name" autoComplete="name" maxLength={100} required placeholder="Nombre y apellido"/></label><label>Teléfono<input name="phone" type="tel" autoComplete="tel" maxLength={30} required placeholder="09…"/></label></div>{error && <div className="form-error" role="alert">{error}</div>}<button className="button button-dark public-submit" disabled={saving || !catalog.services.length}><CalendarDays size={16}/>{saving ? 'Enviando solicitud…' : 'Solicitar cita'}</button><p className="public-form-note"><Clock3 size={13}/>La reserva queda pendiente de confirmación por administración.</p></form>
      </section>
      <aside className="public-panel public-promotions"><div className="public-section-heading"><div className="public-icon"><Gift size={18}/></div><div><span className="eyebrow">PARA TI</span><h2>Promociones</h2><p>Conoce las ofertas de Mercier Barberi.</p></div></div>{catalog.promotions.length ? catalog.promotions.map(item => <article className="public-promotion" key={item.id}><span className="eyebrow">{item.is_membership ? 'MEMBRESÍA' : 'PROMOCIÓN'}</span><h3>{item.title}</h3>{item.description && <p>{item.description}</p>}{item.price != null && <strong>{money.format(Number(item.price))}{item.is_membership ? ' / mes' : ''}</strong>}</article>) : <div className="public-no-promotions"><Scissors size={18}/><span>Pronto tendremos promociones para ti.</span></div>}<div className="public-payment-note">Las membresías y suscripciones se cancelan directamente en el local. Esta aplicación no procesa pagos.</div></aside>
    </div>}
    <footer className="public-footer">MERCIER BARBERI{catalog?.branch.address ? ` · ${catalog.branch.address}` : ''}{catalog?.branch.phone ? ` · ${catalog.branch.phone}` : ''}</footer>
  </main>
}
