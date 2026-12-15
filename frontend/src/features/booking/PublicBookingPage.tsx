import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, Check, Clock3, Gift, MapPin, Menu, Phone, Scissors, X } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { addDaysInTimeZone, dateKeyInTimeZone, formatInTimeZone, parseDateTimeInputInTimeZone } from '../shared/time-zone'

type Catalog = {
  branch: { id: string; name: string; address: string | null; phone: string | null; timezone: string }
  services: { id: string; name: string; price: number }[]
  barbers: { id: string; name: string }[]
  promotions: { id: string; title: string; description: string; price: number | null; is_membership: boolean }[]
}
type CustomerSection = 'home' | 'services' | 'promotions' | 'booking'
const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const BOOKING_SLOT_TIMES = Array.from({ length: 23 }, (_, index) => {
  const minutes = 8 * 60 + 30 + index * 30
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
})

function isCustomerSection(value: string | null): value is CustomerSection {
  return value === 'home' || value === 'services' || value === 'promotions' || value === 'booking'
}

export function PublicBookingPage({ preview = false }: { preview?: boolean }) {
  const { branchId = '' } = useParams()
  const { client } = useAuth()
  const [searchParams] = useSearchParams()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [coverFailed, setCoverFailed] = useState(false)
  const [selectedDate, setSelectedDate] = useState(() => dateKeyInTimeZone(new Date()))
  const [selectedTime, setSelectedTime] = useState('')
  const [selectedBarberId, setSelectedBarberId] = useState('')
  const [availability, setAvailability] = useState<Record<string, boolean>>({})
  const [availabilityLoading, setAvailabilityLoading] = useState(false)
  const [availabilityError, setAvailabilityError] = useState('')
  const [availabilityRefresh, setAvailabilityRefresh] = useState(0)
  const [dateWeek, setDateWeek] = useState(0)

  const section: CustomerSection = preview
    ? (isCustomerSection(searchParams.get('section')) ? searchParams.get('section') as CustomerSection : 'home')
    : branchId && window.location.pathname.includes('/reservar/') ? 'booking'
      : window.location.pathname.endsWith('/servicios') ? 'services'
        : window.location.pathname.endsWith('/promociones') ? 'promotions' : 'home'

  useEffect(() => {
    let active = true
    if (preview) {
      setCatalog({
        branch: { id: 'preview-branch', name: 'Mercier Barberi', address: 'Quito, Ecuador · dirección de muestra', phone: '099 123 4567', timezone: 'America/Guayaquil' },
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
    setLoading(true)
    void client.rpc('get_public_booking_catalog', { p_branch_id: branchId }).then(({ data, error: loadError }) => {
      if (!active) return
      if (loadError) setError(loadError.message)
      setCatalog((data as unknown as Catalog) ?? null)
      setLoading(false)
    })
    return () => { active = false }
  }, [client, branchId, preview])

  useEffect(() => {
    if (!catalog || !branchId || section !== 'booking') return
    let active = true
    setAvailabilityLoading(true)
    setAvailabilityError('')
    if (preview) {
      setAvailability(Object.fromEntries(BOOKING_SLOT_TIMES.map(time => [time, true])))
      setAvailabilityLoading(false)
      return () => { active = false }
    }
    if (!client) {
      setAvailability({})
      setAvailabilityLoading(false)
      setAvailabilityError('No pudimos comprobar los horarios. Recarga la página e inténtalo de nuevo.')
      return () => { active = false }
    }
    void client.rpc('get_public_booking_availability', {
      p_branch_id: branchId,
      p_date: selectedDate,
      p_barber_user_id: selectedBarberId || null,
    }).then(({ data, error: loadError }) => {
      if (!active) return
      if (loadError) {
        setAvailability({})
        setAvailabilityError('No pudimos comprobar la disponibilidad. Inténtalo de nuevo en un momento.')
      } else {
        const slotRows = (data ?? []) as { start_time: string; available: boolean }[]
        setAvailability(Object.fromEntries(slotRows.map(slot => [slot.start_time, slot.available])))
      }
      setAvailabilityLoading(false)
    })
    return () => { active = false }
  }, [client, branchId, catalog?.branch.id, preview, section, selectedDate, selectedBarberId, availabilityRefresh])

  const coverUrl = useMemo(() => {
    if (!client || preview || !catalog) return null
    const url = client.storage.from('branch-covers').getPublicUrl(`${catalog.branch.id}/cover`).data.publicUrl
    return `${url}?v=${Date.now()}`
  }, [client, preview, catalog])

  function hrefFor(next: CustomerSection) {
    if (preview) {
      const params = new URLSearchParams(searchParams)
      params.set('role', 'client')
      if (next === 'home') params.delete('section')
      else params.set('section', next)
      return `/preview?${params.toString()}`
    }
    if (next === 'home') return `/local/${branchId}`
    if (next === 'booking') return `/reservar/${branchId}`
    return `/local/${branchId}/${next === 'services' ? 'servicios' : 'promociones'}`
  }

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!catalog) return
    const form = new FormData(event.currentTarget)
    const localStart = String(form.get('starts_at') ?? '')
    if (!localStart || availabilityLoading || availability[selectedTime] !== true) {
      setError('Elige un horario que esté disponible.')
      return
    }
    const customerPhone = String(form.get('phone') ?? '').trim()
    if (!/^0\d{9}$/.test(customerPhone)) {
      setError('Ingresa un número de 10 dígitos que empiece con 0.')
      return
    }
    const barberId = String(form.get('barber') ?? '') || null
    const selectedBarber = catalog.barbers.find(barber => barber.id === barberId)
    const starts = parseDateTimeInputInTimeZone(localStart, catalog.branch.timezone)
    if (Number.isNaN(starts.getTime())) { setError('Selecciona una fecha y hora.'); return }
    const timeMatch = /T(\d{2}):(\d{2})$/.exec(localStart)
    const hour = Number(timeMatch?.[1])
    const minute = Number(timeMatch?.[2])
    const minutesFromMidnight = hour * 60 + minute
    if (!timeMatch || (minute !== 0 && minute !== 30) || minutesFromMidnight < 8 * 60 + 30 || minutesFromMidnight > 19 * 60 + 30) {
      setError('Las citas duran una hora y el último inicio es a las 7:30 p. m.'); return
    }
    setSaving(true); setError('')
    const formElement = event.currentTarget
    if (preview) {
      setSuccessMessage(selectedBarber
        ? `Tu reserva se registró correctamente con ${selectedBarber.name}. La administradora confirmará el horario.`
        : 'El sistema buscará un barbero disponible y administración confirmará el horario.')
      setSaving(false)
      formElement.reset()
      setSelectedTime('')
      setSelectedBarberId('')
      setSelectedDate(dateKeyInTimeZone(new Date(), catalog.branch.timezone))
      setDateWeek(0)
      return
    }
    if (!client) { setError('No se pudo conectar con el sistema de reservas.'); setSaving(false); return }
    const { error: saveError } = await client.rpc('create_public_appointment', {
      p_branch_id: branchId,
      p_service_id: String(form.get('service') ?? ''),
      p_barber_user_id: barberId,
      p_customer_name: String(form.get('name') ?? '').trim(),
      p_customer_phone: customerPhone,
      p_starts_at: starts.toISOString(),
    })
    setSaving(false)
    if (saveError) {
      const wasTaken = /ya tiene una cita|no hay barberos disponibles|no disponible/i.test(saveError.message)
      setError(wasTaken ? 'Ese horario acaba de ocuparse. Elige otra hora para continuar.' : saveError.message)
      if (wasTaken) { setSelectedTime(''); setAvailabilityRefresh(value => value + 1) }
      return
    }
    setSuccessMessage(selectedBarber
      ? `Tu reserva se registró correctamente con ${selectedBarber.name}. La administradora confirmará el horario.`
      : 'El sistema buscará un barbero disponible y administración confirmará el horario.')
    formElement.reset()
    setSelectedTime('')
    setSelectedBarberId('')
    setSelectedDate(dateKeyInTimeZone(new Date(), catalog.branch.timezone))
    setDateWeek(0)
    setAvailabilityRefresh(value => value + 1)
  }

  const minTime = new Date(Date.now() + 30 * 60_000)
  minTime.setSeconds(0, 0)
  minTime.setMinutes(Math.ceil(minTime.getMinutes() / 30) * 30)
  const timeZone = catalog?.branch.timezone ?? 'America/Guayaquil'
  const today = dateKeyInTimeZone(new Date(), timeZone)
  const dateOptions = Array.from({ length: 7 }, (_, index) => addDaysInTimeZone(new Date(), dateWeek * 7 + index, timeZone))
  const slots = BOOKING_SLOT_TIMES.map(time => {
    const value = `${selectedDate}T${time}`
    return { time, value, available: availability[time] === true && parseDateTimeInputInTimeZone(value, timeZone) > minTime }
  })
  const selectedDateLabel = selectedDate
    ? formatInTimeZone(parseDateTimeInputInTimeZone(`${selectedDate}T12:00`, timeZone), { weekday: 'long', day: 'numeric', month: 'long' }, timeZone)
    : ''
  const phoneHref = catalog?.branch.phone?.replace(/[^\d+]/g, '')

  return <main className={`public-booking-page storefront-page ${preview ? 'public-booking-preview' : ''}`}>
    {preview && <div className="customer-preview-banner"><span><b>VISTA PREVIA DEL CLIENTE</b><small>Datos de muestra; las reservas no se guardan.</small></span></div>}
    {loading ? <div className="public-loading"><span className="spinner"/>Cargando información del local…</div> : !catalog ? <section className="public-message"><h2>No encontramos esta barbería</h2><p>Verifica el enlace de reserva o contáctanos directamente.</p></section> : <>
      <header className={`storefront-header ${mobileMenuOpen ? 'storefront-header--menu-open' : ''}`}>
        <Link className="storefront-brand" to={hrefFor('home')} aria-label={`${catalog.branch.name}, inicio`}><img src="/mercier-logo.png" alt=""/><span><b>{catalog.branch.name}</b><small>BARBERÍA</small></span></Link>
        <button className="storefront-menu-toggle" type="button" aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(open => !open)}>{mobileMenuOpen ? <X size={19}/> : <Menu size={19}/>}</button>
        <nav className={`storefront-nav ${mobileMenuOpen ? 'storefront-nav--open' : ''}`} aria-label="Navegación del local">
          <Link aria-current={section === 'home' ? 'page' : undefined} to={hrefFor('home')} onClick={() => setMobileMenuOpen(false)}>Inicio</Link>
          <Link aria-current={section === 'services' ? 'page' : undefined} to={hrefFor('services')} onClick={() => setMobileMenuOpen(false)}>Servicios</Link>
          <Link aria-current={section === 'promotions' ? 'page' : undefined} to={hrefFor('promotions')} onClick={() => setMobileMenuOpen(false)}>Promociones</Link>
          <Link className="button button-dark storefront-book-link" aria-current={section === 'booking' ? 'page' : undefined} to={hrefFor('booking')} onClick={() => setMobileMenuOpen(false)}><CalendarDays size={15}/> Reservar</Link>
        </nav>
      </header>

      {section === 'home' && <>
        <section className="storefront-hero">
          <div className="storefront-photo" role="img" aria-label={`Foto del local ${catalog.branch.name}`}>
            {coverUrl && !coverFailed
              ? <img src={coverUrl} alt={`Interior de ${catalog.branch.name}`} onError={() => setCoverFailed(true)}/>
              : <img src="/mercier-barberia-local.png" alt={`Interior de ${catalog.branch.name}`} />}
            <span className="storefront-photo-caption">ATENCIÓN CON ESTILO</span>
          </div>
          <div className="storefront-intro">
            <span className="eyebrow">BIENVENIDO A {catalog.branch.name.toLocaleUpperCase('es-EC')}</span>
            <h1>Tu estilo empieza aquí.</h1>
            <p>Conoce nuestros servicios y promociones, o reserva el horario que mejor te convenga.</p>
            <div className="storefront-hero-actions"><Link className="button button-dark" to={hrefFor('booking')}><CalendarDays size={16}/>Reservar una cita</Link><Link className="button button-light" to={hrefFor('promotions')}>Ver promociones<ArrowRight size={15}/></Link></div>
          </div>
        </section>

        <section className="storefront-preview-section"><div className="storefront-section-heading"><div><span className="eyebrow">ELIGE TU EXPERIENCIA</span><h2>¿Qué te gustaría hacer?</h2></div></div><div className="storefront-action-grid">
          <Link to={hrefFor('services')}><span className="public-icon"><Scissors size={18}/></span><b>Explorar servicios</b><small>Conoce nuestros cortes y precios.</small><ArrowRight size={16}/></Link>
          <Link to={hrefFor('promotions')}><span className="public-icon"><Gift size={18}/></span><b>Ver promociones</b><small>Descubre ofertas y membresías.</small><ArrowRight size={16}/></Link>
          <Link to={hrefFor('booking')}><span className="public-icon"><CalendarDays size={18}/></span><b>Reservar una cita</b><small>Elige servicio, fecha y barbero.</small><ArrowRight size={16}/></Link>
        </div></section>

        <section className="storefront-location-section"><div className="storefront-location-heading"><span className="eyebrow">TE ESPERAMOS</span><h2>Visítanos y contáctanos</h2></div><div className="storefront-contact-card">
          <div><span className="public-icon"><MapPin size={17}/></span><span><b>Dirección</b><small>{catalog.branch.address || 'Dirección próximamente disponible'}</small></span></div>
          {catalog.branch.phone && <a href={`tel:${phoneHref}`}><span className="public-icon"><Phone size={16}/></span><span><b>Teléfono</b><small>{catalog.branch.phone} · Llamar</small></span></a>}
          <div><span className="public-icon"><Clock3 size={16}/></span><span><b>Horario de atención</b><small>Lunes a domingo · 8:30 a. m. – 8:30 p. m.</small></span></div>
        </div></section>

      </>}

      {section === 'services' && <PublicSection title="Servicios" eyebrow="LO QUE HACEMOS" description="Explora los servicios disponibles en el local."><PublicServices services={catalog.services}/>{!catalog.services.length && <EmptyMessage>Pronto publicaremos nuestros servicios.</EmptyMessage>}</PublicSection>}
      {section === 'promotions' && <PublicSection title="Promociones" eyebrow="PARA TI" description="Ofertas y membresías disponibles en Mercier Barberi."><PublicPromotions promotions={catalog.promotions}/>{!catalog.promotions.length && <EmptyMessage>Pronto tendremos promociones para ti.</EmptyMessage>}<p className="public-payment-note">Las membresías y suscripciones se contratan directamente en el local.</p></PublicSection>}

      {section === 'booking' && <section className="public-panel booking-form-panel storefront-booking-panel"><div className="public-section-heading"><div className="public-icon"><CalendarDays size={18}/></div><div><span className="eyebrow">RESERVAS</span><h2>Agenda tu cita</h2><p>Elige el servicio y la hora que prefieres.</p></div></div>
        {successMessage && <div className="public-success"><Check size={17}/><span><b>Reserva recibida</b><small>{successMessage}</small></span><button type="button" onClick={() => setSuccessMessage('')} aria-label="Cerrar"><X size={15}/></button></div>}
        <form onSubmit={event => void book(event)} className="public-form"><label>Servicio<select name="service" required defaultValue=""><option value="" disabled>Selecciona un servicio</option>{catalog.services.map(service => <option key={service.id} value={service.id}>{service.name} · {money.format(Number(service.price))}</option>)}</select></label><label>Barbero<select name="barber" value={selectedBarberId} onChange={event => { setSelectedBarberId(event.target.value); setSelectedTime('') }}><option value="">Cualquiera disponible</option>{catalog.barbers.map(barber => <option key={barber.id} value={barber.id}>{barber.name}</option>)}</select></label>
          <fieldset className="booking-date-picker"><legend>¿Qué día te queda mejor?</legend><div className="booking-date-controls"><button type="button" aria-label="Ver días anteriores" disabled={dateWeek === 0} onClick={() => setDateWeek(value => Math.max(0, value - 1))}><ArrowLeft size={16}/></button><div className="booking-date-list">{dateOptions.map(date => { const key = dateKeyInTimeZone(date, timeZone); const isToday = key === today; return <button type="button" key={key} className={`booking-date-option ${selectedDate === key ? 'is-selected' : ''}`} aria-pressed={selectedDate === key} onClick={() => { setSelectedDate(key); setSelectedTime('') }}><small>{isToday ? 'Hoy' : formatInTimeZone(date, { weekday: 'short' }, timeZone).replace('.', '')}</small><b>{formatInTimeZone(date, { day: 'numeric' }, timeZone)}</b><small>{formatInTimeZone(date, { month: 'short' }, timeZone).replace('.', '')}</small></button> })}</div><button type="button" aria-label="Ver días siguientes" disabled={dateWeek >= 12} onClick={() => setDateWeek(value => Math.min(12, value + 1))}><ArrowRight size={16}/></button></div></fieldset>
          <fieldset className="booking-time-picker"><legend>Elige una hora</legend><p className="booking-selected-date">{selectedDateLabel}</p>{availabilityLoading && <small className="booking-time-note">Comprobando disponibilidad…</small>}{availabilityError && <small className="booking-availability-error" role="alert">{availabilityError}</small>}<div className="booking-time-grid">{slots.map(({ time, value, available }) => <button type="button" key={time} className={`booking-time-option ${selectedTime === time ? 'is-selected' : ''}`} disabled={availabilityLoading || !available} aria-pressed={selectedTime === time} onClick={() => { setSelectedTime(time); setError('') }}>{new Intl.DateTimeFormat('es-EC', { hour: 'numeric', minute: '2-digit', hour12: true }).format(parseDateTimeInputInTimeZone(value, timeZone))}</button>)}</div>{!availabilityLoading && !availabilityError && !slots.some(slot => slot.available) && <small className="booking-time-note">No quedan horarios disponibles para este día. Elige otra fecha o barbero.</small>}<input type="hidden" name="starts_at" value={selectedTime ? `${selectedDate}T${selectedTime}` : ''}/><small className="booking-time-note">Cada cita reserva una hora · inicios cada 30 minutos; último turno 7:30 p. m.</small></fieldset>
          <div className="public-form-pair"><label>Tu nombre<input name="name" autoComplete="name" maxLength={100} required placeholder="Nombre y apellido"/></label><label>Teléfono<input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="0[0-9]{9}" minLength={10} maxLength={10} required placeholder="0991234567" title="Ingresa 10 dígitos empezando con 0" onInput={event => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 10) }}/></label></div>{error && <div className="form-error" role="alert">{error}</div>}<button className="button button-dark public-submit" disabled={saving || !catalog.services.length || !selectedTime}><CalendarDays size={16}/>{saving ? 'Enviando solicitud…' : 'Solicitar cita'}</button><p className="public-form-note"><Clock3 size={13}/>La reserva queda pendiente de confirmación por administración.</p></form>
      </section>}
      {section !== 'home' && <footer className="storefront-footer"><span>{catalog.branch.name}</span><div>{catalog.branch.address && <span><MapPin size={13}/>{catalog.branch.address}</span>}{catalog.branch.phone && <a href={`tel:${phoneHref}`}><Phone size={13}/>{catalog.branch.phone}</a>}</div></footer>}
    </>}
  </main>
}

function PublicSection({ title, eyebrow, description, children }: { title: string; eyebrow: string; description: string; children: ReactNode }) {
  return <section className="public-panel storefront-content-panel"><div className="public-section-heading"><div className="public-icon"><Scissors size={18}/></div><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div></div><div className="storefront-section-body">{children}</div></section>
}

function PublicServices({ services }: { services: Catalog['services'] }) {
  return <div className="storefront-services">{services.map(service => <article key={service.id}><span className="public-icon"><Scissors size={17}/></span><h3>{service.name}</h3><strong>{money.format(Number(service.price))}</strong></article>)}</div>
}

function PublicPromotions({ promotions }: { promotions: Catalog['promotions'] }) {
  return <div className="storefront-promotions">{promotions.map(item => <article className="public-promotion" key={item.id}><span className="eyebrow">{item.is_membership ? 'MEMBRESÍA' : 'PROMOCIÓN'}</span><h3>{item.title}</h3>{item.description && <p>{item.description}</p>}{item.price != null && <strong>{money.format(Number(item.price))}{item.is_membership ? ' / mes' : ''}</strong>}</article>)}</div>
}

function EmptyMessage({ children }: { children: ReactNode }) {
  return <div className="public-no-promotions"><Scissors size={18}/><span>{children}</span></div>
}
