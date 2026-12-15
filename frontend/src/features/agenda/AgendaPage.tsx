import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Clock3, Filter, MessageCircle, Plus, Search, UserRound, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { useDemoStore, type DemoBarber, type DemoService } from '../shared/demo-store'
import { addDaysInTimeZone, dateFromTimeZoneParts, dateKeyInTimeZone, partsInTimeZone, parseDateTimeInputInTimeZone, startOfDayInTimeZone, startOfMonthInTimeZone } from '../shared/time-zone'
import type { AppointmentStatus } from '../../lib/supabase/types'

type Appointment = {
  id: string
  branch_id: string
  barber_user_id: string | null
  service_id: string
  customer_name: string
  customer_phone: string | null
  starts_at: string
  service_price: number
  status: AppointmentStatus
  notes: string | null
  cancelled_at: string | null
  cancelled_by: string | null
  cancellation_reason: string | null
  serviceName: string
  servicePrice: number
  barberName: string
}

type AppointmentFilter = 'Todos' | AppointmentStatus
type PeriodFilter = 'Esta semana' | 'Hoy' | 'Este mes' | 'Todas'

const statusLabels: Record<AppointmentStatus, string> = {
  booked: 'Por confirmar', confirmed: 'Confirmada', completed: 'Atendida', cancelled: 'Cancelada', no_show: 'No asistió',
}
const statusOptions: { value: AppointmentFilter; label: string }[] = [
  { value: 'Todos', label: 'Todos los estados' },
  { value: 'booked', label: 'Por confirmar' },
  { value: 'confirmed', label: 'Confirmadas' },
  { value: 'completed', label: 'Atendidas' },
  { value: 'cancelled', label: 'Canceladas' },
  { value: 'no_show', label: 'No asistió' },
]
const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })

function weekStart(offset: number, timeZone: string) {
  const today = partsInTimeZone(new Date(), timeZone)
  const calendarDay = new Date(Date.UTC(today.year, today.month - 1, today.day))
  const day = calendarDay.getUTCDay() || 7
  calendarDay.setUTCDate(calendarDay.getUTCDate() - day + 1 + offset * 7)
  return dateFromTimeZoneParts({ year: calendarDay.getUTCFullYear(), month: calendarDay.getUTCMonth() + 1, day: calendarDay.getUTCDate(), hour: 0, minute: 0, second: 0 }, timeZone)
}

function buildDemoAppointments(barbers: DemoBarber[], services: DemoService[]): Appointment[] {
  const now = new Date()
  const base = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString()
  const barberIds = barbers.filter(item => item.active).map(item => item.id)
  const service = (index: number) => services[index % Math.max(services.length, 1)]
  const rows: { offset: number; barber: number; service: number; customer: string; phone: string; status: AppointmentStatus }[] = [
    { offset: 35, barber: 0, service: 0, customer: 'Andrés Morales', phone: '099 321 4850', status: 'booked' },
    { offset: 120, barber: 1, service: 1, customer: 'Carlos Vega', phone: '098 214 7601', status: 'confirmed' },
    { offset: -95, barber: 0, service: 2, customer: 'José López', phone: '096 832 1410', status: 'confirmed' },
    { offset: 210, barber: 2, service: 3, customer: 'Santiago Ruiz', phone: '099 412 0240', status: 'booked' },
  ]
  if (!barberIds.length) return []
  return rows.map((item, index) => {
    const pickedService = service(item.service)
    const barberId = barberIds[item.barber % barberIds.length]
    return {
      id: `demo-appointment-${index + 1}`, branch_id: 'preview-branch', barber_user_id: barberId,
      service_id: pickedService?.id ?? '', customer_name: item.customer, customer_phone: item.phone,
      starts_at: base(item.offset), service_price: Number(pickedService?.price ?? 0),
      status: item.status, notes: null, cancelled_at: null, cancelled_by: null, cancellation_reason: null,
      serviceName: pickedService?.name ?? 'Corte clásico', servicePrice: Number(pickedService?.price ?? 12),
      barberName: barbers.find(barber => barber.id === barberId)?.name ?? 'Barbero',
    }
  })
}

function whatsappPhone(phone: string | null) {
  const digits = phone?.replace(/\D/g, '') ?? ''
  if (/^0\d{9}$/.test(digits)) return `593${digits.slice(1)}`
  if (/^593\d{9}$/.test(digits)) return digits
  return null
}

const bookingSlotValues = Array.from({ length: 23 }, (_, index) => {
  const totalMinutes = 8 * 60 + 30 + index * 30
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`
})

const bookingTimeLabel = new Intl.DateTimeFormat('es-EC', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' })

function availableBookingSlots(date: string, timeZone: string) {
  if (date !== dateKeyInTimeZone(new Date(), timeZone)) return bookingSlotValues
  return bookingSlotValues.filter(time => parseDateTimeInputInTimeZone(`${date}T${time}`, timeZone).getTime() > Date.now())
}

export function AgendaPage() {
  const { client, membership } = useAuth()
  const timeZone = membership?.timezone ?? 'America/Guayaquil'
  const dateFormatter = useMemo(() => new Intl.DateTimeFormat('es-EC', { weekday: 'short', day: 'numeric', month: 'short', timeZone }), [timeZone])
  const timeFormatter = useMemo(() => new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', timeZone }), [timeZone])
  const monthFormatter = useMemo(() => new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric', timeZone }), [timeZone])
  const demo = useDemoStore()
  const admin = membership?.role === 'admin'
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [services, setServices] = useState<DemoService[]>([])
  const [barbers, setBarbers] = useState<DemoBarber[]>([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<AppointmentFilter>('Todos')
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('Esta semana')
  const [barberFilter, setBarberFilter] = useState('Todos')
  const [filterOpen, setFilterOpen] = useState(false)
  const [weekOffset, setWeekOffset] = useState(0)
  const [monthOffset, setMonthOffset] = useState(0)
  const [loading, setLoading] = useState(Boolean(client))
  const [savingId, setSavingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [bookingDate, setBookingDate] = useState('')
  const [bookingTime, setBookingTime] = useState('')
  const [cancellationItem, setCancellationItem] = useState<Appointment | null>(null)
  const [cancellationReason, setCancellationReason] = useState('')

  const reload = useCallback(async () => {
    if (!membership) return
    if (!client) {
      const sampleBarbers = demo?.barbers ?? []
      const sampleServices = demo?.services ?? []
      setBarbers(sampleBarbers)
      setServices(sampleServices)
      setAppointments(buildDemoAppointments(sampleBarbers, sampleServices).filter(item => admin || item.barber_user_id === membership.userId))
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')
    let request = client.from('appointments')
      .select('id,branch_id,barber_user_id,service_id,customer_name,customer_phone,starts_at,service_price,status,notes,cancelled_at,cancelled_by,cancellation_reason')
      .eq('branch_id', membership.branchId)
      .order('starts_at', { ascending: true })
      .limit(500)
    if (!admin) request = request.eq('barber_user_id', membership.userId)
    const [appointmentResult, serviceResult, membershipResult] = await Promise.all([
      request,
      client.from('services').select('id,name,price,is_active').eq('branch_id', membership.branchId),
      client.from('branch_memberships').select('user_id,is_active').eq('branch_id', membership.branchId).eq('role', 'barber'),
    ])
    if (appointmentResult.error) setError(appointmentResult.error.message)
    if (serviceResult.error && !appointmentResult.error) setError(serviceResult.error.message)
    if (membershipResult.error && admin && !appointmentResult.error) setError(membershipResult.error.message)

    const members = membershipResult.data ?? []
    const profileIds = [...new Set(members.map(member => member.user_id))]
    const profileResult = profileIds.length
      ? await client.from('profiles').select('user_id,full_name').in('user_id', profileIds)
      : { data: [], error: null }
    const names = new Map((profileResult.data ?? []).map(profile => [profile.user_id, profile.full_name || 'Barbero']))
    const serviceMap = new Map((serviceResult.data ?? []).map(service => [service.id, service]))
    const memberMap = new Map(members.map(member => [member.user_id, member]))
    setBarbers(members.filter(member => member.is_active).map(member => ({
      id: member.user_id, name: names.get(member.user_id) ?? 'Barbero', specialty: 'Barbería',
      active: true,
    })))
    setServices((serviceResult.data ?? []).filter(service => service.is_active) as DemoService[])
    setAppointments((appointmentResult.data ?? []).map(item => {
      const service = serviceMap.get(item.service_id)
      return {
        ...item,
        status: item.status as AppointmentStatus,
        serviceName: service?.name ?? 'Servicio reservado',
        servicePrice: Number(item.service_price ?? service?.price ?? 0),
        barberName: item.barber_user_id ? names.get(item.barber_user_id) ?? (memberMap.has(item.barber_user_id) ? 'Barbero' : 'Equipo') : 'Por asignar',
      }
    }))
    setLoading(false)
  }, [admin, client, demo?.barbers, demo?.services, membership])

  useEffect(() => { void reload() }, [reload])

  useEffect(() => {
    const refresh = (event: Event) => {
      const detail = (event as CustomEvent<{ table?: string }>).detail
      if (detail?.table === 'appointments') void reload()
    }
    window.addEventListener('mercier:branch-data-changed', refresh)
    return () => window.removeEventListener('mercier:branch-data-changed', refresh)
  }, [reload])

  const currentWeekStart = weekStart(weekOffset, timeZone)
  const nextWeekStart = addDaysInTimeZone(currentWeekStart, 7, timeZone)
  const currentMonthStart = startOfMonthInTimeZone(new Date(), timeZone, monthOffset)
  const nextMonthStart = startOfMonthInTimeZone(new Date(), timeZone, monthOffset + 1)
  const todayStart = startOfDayInTimeZone(new Date(), timeZone)
  const tomorrowStart = addDaysInTimeZone(todayStart, 1, timeZone)
  const visible = useMemo(() => appointments.filter(item => {
    const searchMatch = `${item.customer_name} ${item.customer_phone ?? ''} ${item.serviceName} ${item.barberName}`.toLowerCase().includes(query.trim().toLowerCase())
    const statusMatch = statusFilter === 'Todos' || item.status === statusFilter
    const date = new Date(item.starts_at)
    const periodMatch = periodFilter === 'Todas'
      || (periodFilter === 'Hoy' && date >= todayStart && date < tomorrowStart)
      || (periodFilter === 'Esta semana' && date >= currentWeekStart && date < nextWeekStart)
      || (periodFilter === 'Este mes' && date >= currentMonthStart && date < nextMonthStart)
    const barberMatch = !admin || barberFilter === 'Todos' || item.barber_user_id === barberFilter
    return searchMatch && statusMatch && periodMatch && barberMatch
  }), [appointments, barberFilter, currentWeekStart, nextWeekStart, currentMonthStart, nextMonthStart, periodFilter, query, statusFilter, todayStart, tomorrowStart, admin])

  const todayRows = appointments.filter(item => {
    const date = new Date(item.starts_at)
    return date >= todayStart && date < tomorrowStart
  })
  const pendingCount = todayRows.filter(item => item.status === 'booked').length
  const confirmedCount = todayRows.filter(item => item.status === 'confirmed').length
  const noShowCount = todayRows.filter(item => item.status === 'no_show').length

  async function changeStatus(item: Appointment, status: AppointmentStatus, reason?: string) {
    if (!membership) return
    setSavingId(item.id)
    setError('')
    if (client) {
      const { error: updateError } = await client.rpc('update_appointment_status', {
        p_appointment_id: item.id,
        p_status: status,
        p_cancellation_reason: status === 'cancelled' ? reason?.trim() ?? null : null,
      })
      if (updateError) {
        setError(updateError.message)
        setSavingId('')
        return
      }
      setNotice(`Cita actualizada: ${statusLabels[status].toLowerCase()}.`)
      await reload()
      setSavingId('')
      return
    }
    setAppointments(current => current.map(row => row.id === item.id ? {
      ...row,
      status,
      cancelled_at: status === 'cancelled' ? new Date().toISOString() : null,
      cancelled_by: status === 'cancelled' ? membership.userId : null,
      cancellation_reason: status === 'cancelled' ? reason?.trim() ?? null : null,
    } : row))
    setNotice(`Cita actualizada: ${statusLabels[status].toLowerCase()}. En la vista previa no se guarda en Supabase.`)
    setSavingId('')
  }

  async function saveCancellation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!cancellationItem) return
    const reason = cancellationReason.trim()
    if (reason.length < 3) { setError('Escribe el motivo de la cancelación.'); return }
    const item = cancellationItem
    setCancellationItem(null)
    setCancellationReason('')
    await changeStatus(item, 'cancelled', reason)
  }

  async function createAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!membership || !admin) return
    const form = new FormData(event.currentTarget)
    const customerName = String(form.get('customer') ?? '').trim()
    const customerPhone = String(form.get('phone') ?? '').trim()
    const barberId = String(form.get('barber') ?? '') || null
    const serviceId = String(form.get('service') ?? '')
    const bookingDate = String(form.get('booking_date') ?? '')
    const bookingTime = String(form.get('booking_time') ?? '')
    const service = services.find(item => item.id === serviceId)
    const barber = barbers.find(item => item.id === barberId)
    const starts = parseDateTimeInputInTimeZone(`${bookingDate}T${bookingTime}`, timeZone)
    if (!customerName || !/^0\d{9}$/.test(customerPhone) || (barberId && !barber) || !service || Number.isNaN(starts.getTime())) {
      setError('Completa el cliente, un teléfono de 10 dígitos, servicio y horario.')
      return
    }
    if (!bookingSlotValues.includes(bookingTime) || starts.getTime() <= Date.now()) {
      setError('Elige el inicio de una cita de una hora, entre 8:30 a. m. y 7:30 p. m.')
      return
    }
    setSavingId('new')
    setError('')
    if (client) {
      const { error: insertError } = await client.rpc('create_appointment', {
        p_branch_id: membership.branchId,
        p_barber_user_id: barberId,
        p_service_id: serviceId,
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_starts_at: starts.toISOString(),
      })
      if (insertError) {
        setError(insertError.message)
        setSavingId('')
        return
      }
      await reload()
    } else {
      const row: Appointment = {
        id: `demo-appointment-${Date.now()}`, branch_id: membership.branchId, barber_user_id: barberId,
        service_id: serviceId, customer_name: customerName, customer_phone: customerPhone,
        starts_at: starts.toISOString(), service_price: Number(service.price),
        status: 'booked', notes: null, cancelled_at: null, cancelled_by: null, cancellation_reason: null,
        serviceName: service.name, servicePrice: Number(service.price), barberName: barber?.name ?? 'Por asignar',
      }
      setAppointments(current => [...current, row].sort((a, b) => a.starts_at.localeCompare(b.starts_at)))
    }
    setModalOpen(false)
    setSavingId('')
    setNotice('Cita agregada a la agenda.')
  }

  const titleDate = periodFilter === 'Hoy'
    ? dateFormatter.format(new Date())
    : periodFilter === 'Este mes'
      ? monthFormatter.format(currentMonthStart)
      : periodFilter === 'Todas'
        ? 'Todos los meses'
        : `${dateFormatter.format(currentWeekStart)} – ${dateFormatter.format(new Date(nextWeekStart.getTime() - 1))}`

  return <div className="business-module">
    <div className="page-heading-row module-page-heading agenda-heading">
      <div><div className="eyebrow">OPERACIÓN DIARIA</div><h1>{admin ? 'Agenda' : 'Mi agenda'}</h1><p>{admin ? 'Organiza citas y confirma la disponibilidad de tu equipo.' : 'Marca si atendiste la cita o si el cliente no asistió.'}</p></div>
      {admin && <div className="service-actions"><button className="button button-dark" onClick={() => { const date = dateKeyInTimeZone(new Date(), timeZone); const firstSlot = availableBookingSlots(date, timeZone)[0] ?? ''; setBookingDate(date); setBookingTime(firstSlot); setError(''); setModalOpen(true) }}><Plus size={16}/>Nueva cita</button></div>}
    </div>
    {!client && <div className="preview-banner module-demo-banner"><b>DEMO DE AGENDA</b><span>Los cambios de esta vista previa no se guardan en Supabase.</span></div>}
    {notice && <div className="inline-notice"><Check size={15}/>{notice}<button type="button" onClick={() => setNotice('')} aria-label="Cerrar aviso"><X size={14}/></button></div>}
    {error && <div className="inline-notice error-notice"><CircleAlert size={15}/>{error}<button type="button" onClick={() => setError('')} aria-label="Cerrar error"><X size={14}/></button></div>}

    <section className="stats-grid module-stats agenda-stats">
      <article className="stat-card"><span>Citas de hoy</span><strong>{todayRows.length}</strong><small>En tu agenda</small></article>
      <article className="stat-card"><span>{admin ? 'Por confirmar' : 'Agendadas'}</span><strong>{pendingCount}</strong><small>{admin ? 'Esperan respuesta' : 'Esperan al cliente'}</small></article>
      <article className="stat-card"><span>{admin ? 'Confirmadas' : 'Llegaron'}</span><strong>{confirmedCount}</strong><small>{admin ? 'Turnos acordados' : 'Llegada confirmada'}</small></article>
      <article className="stat-card"><span>No asistieron</span><strong>{noShowCount}</strong><small>Registradas hoy</small></article>
    </section>

    <section className="panel-card data-panel agenda-panel">
      <div className="panel-heading table-panel-heading agenda-panel-heading">
        <div><h2>{periodFilter === 'Hoy' ? 'Citas de hoy' : periodFilter === 'Este mes' ? 'Citas del mes' : periodFilter === 'Todas' ? 'Todas las citas' : 'Citas de la semana'}</h2><p>{titleDate} · {visible.length} {visible.length === 1 ? 'cita' : 'citas'}</p></div>
        <button type="button" className={`filter-button ${filterOpen ? 'is-open' : ''}`} onClick={() => setFilterOpen(open => !open)} aria-expanded={filterOpen}><Filter size={14}/>Filtros<ChevronDown size={14}/></button>
      </div>
      {filterOpen && <div className="agenda-filters">
        <label>Período<select className="filter-select" value={periodFilter} onChange={event => { setPeriodFilter(event.target.value as PeriodFilter); setWeekOffset(0); setMonthOffset(0) }}><option>Esta semana</option><option>Hoy</option><option>Este mes</option><option>Todas</option></select></label>
        <label>Estado<select className="filter-select" value={statusFilter} onChange={event => setStatusFilter(event.target.value as AppointmentFilter)}>{statusOptions.map(option => <option value={option.value} key={option.value}>{!admin && option.value === 'booked' ? 'Agendadas' : !admin && option.value === 'confirmed' ? 'Llegaron' : option.label}</option>)}</select></label>
        {admin && <label>Barbero<select className="filter-select" value={barberFilter} onChange={event => setBarberFilter(event.target.value)}><option value="Todos">Todo el equipo</option>{barbers.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
        {(periodFilter !== 'Esta semana' || statusFilter !== 'Todos' || barberFilter !== 'Todos') && <button type="button" className="agenda-clear-filters" onClick={() => { setPeriodFilter('Esta semana'); setStatusFilter('Todos'); setBarberFilter('Todos'); setWeekOffset(0); setMonthOffset(0) }}>Limpiar filtros</button>}
      </div>}
      <div className="agenda-toolbar">
        <label className="search-box"><Search size={15}/><input placeholder="Buscar cliente, servicio o teléfono…" value={query} onChange={event => setQuery(event.target.value)}/></label>
        {periodFilter === 'Esta semana' && <div className="agenda-week-nav"><button type="button" onClick={() => setWeekOffset(value => value - 1)} aria-label="Semana anterior"><ChevronLeft size={16}/></button><button type="button" className="agenda-today" onClick={() => setWeekOffset(0)}>Esta semana</button><button type="button" onClick={() => setWeekOffset(value => value + 1)} aria-label="Semana siguiente"><ChevronRight size={16}/></button></div>}
        {periodFilter === 'Este mes' && <div className="agenda-week-nav"><button type="button" onClick={() => setMonthOffset(value => value - 1)} aria-label="Mes anterior"><ChevronLeft size={16}/></button><button type="button" className="agenda-today" onClick={() => setMonthOffset(0)}>Este mes</button><button type="button" onClick={() => setMonthOffset(value => value + 1)} aria-label="Mes siguiente"><ChevronRight size={16}/></button></div>}
      </div>
      <div className="table-scroll agenda-table-scroll"><table className={`agenda-table ${admin ? 'admin-agenda-table' : 'barber-agenda-table'}`}><thead><tr><th>Fecha y hora</th><th>Cliente y servicio</th>{admin && <th>Barbero</th>}<th>Estado</th><th>Precio</th><th>Acciones</th></tr></thead><tbody>
        {visible.map(item => {
          const now = Date.now()
          const started = now >= new Date(item.starts_at).getTime()
          const open = item.status === 'booked' || item.status === 'confirmed'
          const rowStatusLabel = !admin && (item.status === 'booked' || item.status === 'confirmed') ? 'Por atender' : statusLabels[item.status]
          return <tr key={item.id}>
            <td data-label="Fecha y hora" className="agenda-date-cell"><b>{dateFormatter.format(new Date(item.starts_at))}</b><small><Clock3 size={12}/>{timeFormatter.format(new Date(item.starts_at))}</small></td>
            <td data-label="Cliente y servicio"><b className="table-primary">{item.customer_name}</b><small className="table-secondary">{item.serviceName}{item.customer_phone ? ` · ${item.customer_phone}` : ''}</small>{item.notes && <small className="table-secondary">{item.notes}</small>}</td>
            {admin && <td data-label="Barbero">{open && !item.barber_user_id ? <select aria-label={`Asignar barbero a ${item.customer_name}`} className="filter-select" value="" disabled={savingId === item.id} onChange={async event => { const barberId = event.target.value; if (!client || !membership || !barberId) return; setSavingId(item.id); const { error: assignError } = await client.from('appointments').update({ barber_user_id: barberId }).eq('id', item.id).eq('branch_id', membership.branchId); if (assignError) setError(assignError.message); else { setNotice('Cita asignada al barbero.'); await reload() } setSavingId('') }}><option value="">Asignar barbero…</option>{barbers.map(barber=><option value={barber.id} key={barber.id}>{barber.name}</option>)}</select> : item.barberName}</td>}
            <td data-label="Estado"><span className={`status-tag agenda-status status-${item.status}`}>{rowStatusLabel}</span>{item.status === 'cancelled' && <small className="agenda-cancellation-detail">{item.cancelled_at ? `Cancelada ${dateFormatter.format(new Date(item.cancelled_at))} · ${timeFormatter.format(new Date(item.cancelled_at))}` : 'Cancelada antes del registro de seguimiento'}{item.cancellation_reason ? ` · ${item.cancellation_reason}` : ''}</small>}</td>
            <td data-label="Precio" className="table-amount">{money.format(item.servicePrice)}</td>
            <td data-label="Acciones"><div className="agenda-actions">
              {!admin && (item.status === 'booked' || item.status === 'confirmed') && started && <button type="button" className="agenda-action agenda-confirm" disabled={savingId === item.id} onClick={() => void changeStatus(item, 'completed')}><Check size={13}/>Atendida</button>}
              {!admin && (item.status === 'booked' || item.status === 'confirmed') && started && <button type="button" className="agenda-action agenda-no-show" disabled={savingId === item.id} onClick={() => void changeStatus(item, 'no_show')}>No asistió</button>}
              {!admin && (item.status === 'booked' || item.status === 'confirmed') && !started && <span className="agenda-final-state">Esperando la cita</span>}
              {admin && open && item.status === 'booked' && <button type="button" className="agenda-action agenda-confirm" disabled={savingId === item.id} onClick={() => void changeStatus(item, 'confirmed')}><Check size={13}/>Confirmar</button>}
              {admin && item.status === 'confirmed' && !started && whatsappPhone(item.customer_phone) && <a className="agenda-action agenda-reminder-link" href={`https://wa.me/${whatsappPhone(item.customer_phone)}?text=${encodeURIComponent(`Hola ${item.customer_name}, te recordamos tu cita de ${item.serviceName} en ${membership?.branchName ?? 'el local'} el ${dateFormatter.format(new Date(item.starts_at))} a las ${timeFormatter.format(new Date(item.starts_at))}. Si necesitas cambiarla, responde a este mensaje.`)}`} target="_blank" rel="noreferrer"><MessageCircle size={13}/>Preparar WhatsApp</a>}
              {admin && open && item.status === 'booked' && <button type="button" className="agenda-action agenda-decline" disabled={savingId === item.id} onClick={() => { setCancellationItem(item); setCancellationReason(''); setError('') }}>Rechazar</button>}
              {admin && open && item.status === 'confirmed' && started && <button type="button" className="agenda-action agenda-confirm" disabled={savingId === item.id} onClick={() => void changeStatus(item, 'completed')}><Check size={13}/>Atendida</button>}
              {admin && open && item.status === 'confirmed' && <button type="button" className="agenda-action agenda-decline" disabled={savingId === item.id} onClick={() => { setCancellationItem(item); setCancellationReason(''); setError('') }}>Cancelar cita</button>}
              {admin && open && <button type="button" className="agenda-action agenda-no-show" disabled={savingId === item.id || !started} title={!started ? 'Disponible desde la hora de la cita' : undefined} onClick={() => void changeStatus(item, 'no_show')}>No asistió</button>}
              {item.status === 'no_show' && <span className="agenda-final-state">{statusLabels.no_show}</span>}
              {item.status === 'cancelled' && <span className="agenda-final-state">{statusLabels.cancelled}</span>}
              {admin && item.status === 'completed' && <span className="agenda-final-state">{statusLabels.completed}</span>}
            </div></td>
          </tr>
        })}
        {!loading && visible.length === 0 && <tr><td colSpan={admin ? 6 : 5} className="no-results">No hay citas que coincidan con estos filtros.</td></tr>}
      </tbody></table></div>
      <div className="agenda-help"><CalendarDays size={15}/><span>{admin ? 'Cada cita reserva una hora del barbero. La agenda evita asignar horarios que se crucen.' : <>Al terminar la cita marca <b>Atendida</b>. Si el cliente no llega, marca <b>No asistió</b> después de la hora de su cita.</>}</span></div>
    </section>

    {modalOpen && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setModalOpen(false) }}><form className="modal-card agenda-modal" onSubmit={event => void createAppointment(event)}>
      <div className="modal-head"><div><div className="eyebrow">AGENDA DEL EQUIPO</div><h2>Nueva cita</h2><p>Elige el horario solicitado por el cliente.</p></div><button type="button" className="icon-button" onClick={() => setModalOpen(false)} aria-label="Cerrar"><X size={18}/></button></div>
      <label className="modal-field">Nombre del cliente<input name="customer" required placeholder="Ej. Andrés Morales" autoFocus/></label>
      <div className="field-pair"><label className="modal-field">Teléfono<input name="phone" type="tel" inputMode="numeric" pattern="0[0-9]{9}" minLength={10} maxLength={10} autoComplete="tel-national" placeholder="0991234567" title="Ingresa 10 dígitos empezando con 0" required onInput={event => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, '').slice(0, 10) }}/></label><label className="modal-field">Barbero<select name="barber" className="modal-select" defaultValue=""><option value="">Cualquiera disponible</option>{barbers.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label></div>
      <label className="modal-field">Servicio<select name="service" className="modal-select" required defaultValue=""><option value="" disabled>Selecciona servicio</option>{services.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <div className="field-pair"><label className="modal-field">Fecha<input name="booking_date" type="date" min={dateKeyInTimeZone(new Date(), timeZone)} value={bookingDate} onChange={event => { const date = event.target.value; const slots = availableBookingSlots(date, timeZone); setBookingDate(date); setBookingTime(slots[0] ?? '') }} required/></label><label className="modal-field">Hora<select name="booking_time" className="modal-select" value={bookingTime} onChange={event => setBookingTime(event.target.value)} required><option value="" disabled>{bookingDate && availableBookingSlots(bookingDate, timeZone).length ? 'Selecciona una hora' : 'Sin horarios disponibles hoy'}</option>{availableBookingSlots(bookingDate, timeZone).map(time => <option value={time} key={time}>{bookingTimeLabel.format(new Date(`1970-01-01T${time}:00Z`))}</option>)}</select></label></div>
      <p className="agenda-form-hint">Cada cita dura una hora. Los inicios son cada 30 minutos, desde 8:30 a. m. hasta 7:30 p. m., para terminar antes del cierre.</p>
      {!services.length && <p className="agenda-form-hint">Primero necesitas al menos un servicio activo en la barbería.</p>}
      <div className="modal-actions"><button type="button" className="button button-light" onClick={() => setModalOpen(false)}>Cancelar</button><button className="button button-dark" disabled={savingId === 'new' || !services.length}><UserRound size={15}/>{savingId === 'new' ? 'Guardando…' : 'Crear cita'}</button></div>
    </form></div>}

    {cancellationItem && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setCancellationItem(null) }}><form className="modal-card agenda-modal" onSubmit={event => void saveCancellation(event)}>
      <div className="modal-head"><div><div className="eyebrow">SEGUIMIENTO DE CITAS</div><h2>Cancelar cita</h2><p>Indica el motivo para conservar el historial de cancelaciones.</p></div><button type="button" className="icon-button" onClick={() => setCancellationItem(null)} aria-label="Cerrar"><X size={18}/></button></div>
      <div className="agenda-cancel-summary"><b>{cancellationItem.customer_name}</b><span>{cancellationItem.serviceName} · {dateFormatter.format(new Date(cancellationItem.starts_at))} · {timeFormatter.format(new Date(cancellationItem.starts_at))}</span></div>
      <label className="modal-field">Motivo de cancelación<textarea value={cancellationReason} onChange={event => setCancellationReason(event.target.value)} minLength={3} maxLength={300} rows={3} placeholder="Ej. El cliente pidió reagendar" required/></label>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-light" onClick={() => setCancellationItem(null)}>Volver</button><button className="button button-dark" disabled={savingId === cancellationItem.id}>{savingId === cancellationItem.id ? 'Guardando…' : 'Confirmar cancelación'}</button></div>
    </form></div>}
  </div>
}
