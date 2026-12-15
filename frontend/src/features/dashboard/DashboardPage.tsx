import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowRight, CalendarClock, CircleDollarSign, Clock3, Receipt } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import type { AppointmentStatus } from '../../lib/supabase/types'
import { loadAllRows } from '../shared/load-all-rows'
import { useDemoStore } from '../shared/demo-store'
import { addDaysInTimeZone, startOfDayInTimeZone } from '../shared/time-zone'

type Snapshot = { income: number; appointments: number; cashOpen: boolean | null; cashOpening: number }
type TodayAppointment = { id: string; customer: string; service: string; startsAt: string; status: AppointmentStatus; servicePrice: number }
type AdminAppointment = { id: string; customer: string; service: string; barber: string; barberId: string | null; startsAt: string; status: AppointmentStatus }
type CancelledAppointment = { id: string; customer: string; startsAt: string; cancelledAt: string | null; reason: string | null }
type Activity = { id: string; at: string; title: string; detail: string; amount: number }
const emptySnapshot: Snapshot = { income: 0, appointments: 0, cashOpen: null, cashOpening: 0 }
const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
export function DashboardPage({ preview = false }: { preview?: boolean }) {
  const { client, membership, session } = useAuth()
  const demo = useDemoStore()
  const location = useLocation()
  const demoRoute = location.pathname === '/preview' || location.pathname.startsWith('/preview/')
  const routeTo = (path: string) => demoRoute ? `/preview${path === '/' ? '' : path}?role=${membership?.role ?? 'admin'}` : path
  const [snapshot, setSnapshot] = useState(emptySnapshot)
  const [todayAppointments, setTodayAppointments] = useState<TodayAppointment[]>([])
  const [upcomingAppointments, setUpcomingAppointments] = useState<AdminAppointment[]>([])
  const [pendingAppointmentCount, setPendingAppointmentCount] = useState(0)
  const [unassignedAppointmentCount, setUnassignedAppointmentCount] = useState(0)
  const [cancelledAppointments, setCancelledAppointments] = useState<CancelledAppointment[]>([])
  const [recentActivity, setRecentActivity] = useState<Activity[]>([])
  const [actionError, setActionError] = useState('')
  const [savingAppointment, setSavingAppointment] = useState('')
  const [loading, setLoading] = useState(true)
  const [realtimeRefresh, setRealtimeRefresh] = useState(0)
  const admin = membership?.role === 'admin'
  const timeZone = membership?.timezone ?? 'America/Guayaquil'
  const time = useMemo(() => new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', timeZone }), [timeZone])
  const greetingName = useMemo(() => session?.user.user_metadata?.full_name?.split(' ')[0] || session?.user.email?.split('@')[0] || 'equipo', [session])
  const today = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(new Date())

  useEffect(() => {
    const refresh = (event: Event) => {
      const detail = (event as CustomEvent<{ table?: string }>).detail
      if (detail?.table === 'sales' || detail?.table === 'appointments') {
        setRealtimeRefresh(value => value + 1)
      }
    }
    window.addEventListener('mercier:branch-data-changed', refresh)
    return () => window.removeEventListener('mercier:branch-data-changed', refresh)
  }, [])

  useEffect(() => {
    if (preview) {
      const visibleSales = (demo?.sales ?? []).filter(sale => admin || sale.barberId === membership?.userId).flatMap(sale => {
        if (admin) return [sale]
        const serviceItems = sale.items.filter(name => demo?.services.some(service => name.includes(service.name)))
        if (!serviceItems.length) return []
        const serviceTotal = serviceItems.reduce((sum, name) => {
          const service = demo?.services.find(item => name.includes(item.name))
          const quantity = Number(name.match(/ × (\d+)$/)?.[1] ?? 1)
          return sum + Number(service?.price ?? 0) * quantity
        }, 0)
        return [{ ...sale, items: serviceItems, total: serviceTotal }]
      })
      setSnapshot({
        income: visibleSales.reduce((total, sale) => total + Number(sale.total), 0) + (!admin ? Number(demo?.services.find(item => item.name === 'Corte + diseño')?.price ?? 14) : 0),
        appointments: 3,
        cashOpen: Boolean(demo?.cashSessions.find(item => !item.closed_at)),
        cashOpening: Number(demo?.cashSessions.find(item => !item.closed_at)?.opening_amount ?? 0),
      })
      if (admin) {
        const sampleTime = new Date(Date.now() + 45 * 60_000).toISOString()
        setUpcomingAppointments([{ id: 'preview-next-1', customer: 'Andrés Morales', service: 'Corte clásico', barber: 'Mateo Rivera', barberId: 'preview-barber-mateo', startsAt: sampleTime, status: 'booked' }, { id: 'preview-next-2', customer: 'Carlos Vega', service: 'Fade + barba', barber: 'Por asignar', barberId: null, startsAt: new Date(Date.now() + 120 * 60_000).toISOString(), status: 'booked' }])
        setPendingAppointmentCount(2)
        setUnassignedAppointmentCount(1)
        setCancelledAppointments([{ id: 'preview-cancel-1', customer: 'Sofía Ríos', startsAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(), cancelledAt: new Date(Date.now() - 35 * 60_000).toISOString(), reason: 'Pidió reagendar' }])
        const salesActivity = visibleSales.map((sale, index) => ({ id: `preview-sale-${sale.id}`, at: sale.createdAt ?? new Date(Date.now() - index * 30 * 60_000).toISOString(), title: 'Venta completada', detail: `${sale.items.join(' · ')} · ${sale.method}`, amount: Number(sale.total) }))
        const expenseActivity = (demo?.expenses ?? []).map(expense => ({ id: `preview-expense-${expense.id}`, at: expense.spent_at, title: 'Gasto registrado', detail: `${expense.category} · ${expense.description}`, amount: -Number(expense.amount) }))
        setRecentActivity([...salesActivity, ...expenseActivity].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6))
      }
      if (!admin) {
        const now = Date.now()
        const sample = [
          { id: 'preview-today-1', customer: 'Andrés Morales', service: 'Corte clásico', offset: -5, status: 'booked' as const },
          { id: 'preview-today-2', customer: 'Carlos Vega', service: 'Fade + barba', offset: -10, status: 'confirmed' as const },
          { id: 'preview-today-3', customer: 'José López', service: 'Corte + diseño', offset: 210, status: 'completed' as const },
        ]
        setTodayAppointments(sample.map(item => ({ id: item.id, customer: item.customer, service: item.service, startsAt: new Date(now + item.offset * 60_000).toISOString(), status: item.status, servicePrice: item.status === 'completed' ? Number(demo?.services.find(service => service.name === item.service)?.price ?? 14) : 0 })))
        setUpcomingAppointments([])
        setPendingAppointmentCount(0)
        setUnassignedAppointmentCount(0)
        setCancelledAppointments([])
      } else setTodayAppointments([])
      setLoading(false)
      return
    }
    if (!client || !membership) { setTodayAppointments([]); setLoading(false); return }
    const supabase = client
    let live = true
    async function load() {
      setLoading(true)
      const branchId = membership!.branchId
      const now = new Date()
      const startDay = startOfDayInTimeZone(now, timeZone).toISOString()
      const endDay = addDaysInTimeZone(new Date(startDay), 1, timeZone).toISOString()
      const userId = membership!.userId
      const [sales, appointments, todayRows, nextRows, recentSales, recentExpenses, recentCompletedServices, cancelledRows, pendingCountResult, unassignedCountResult, cashSession] = await Promise.all([
        admin
          ? loadAllRows<{total_amount:number}>((from,to)=>supabase.from('sales').select('total_amount').eq('branch_id', branchId).eq('status', 'completed').gte('created_at', startDay).lt('created_at', endDay).order('created_at').order('id').range(from,to))
        : loadAllRows<{line_total:number;item_type:string;quantity:number}>((from,to)=>supabase.from('sale_items').select('line_total,item_type,quantity').eq('branch_id', branchId).eq('barber_user_id', userId).eq('item_type','service').gte('created_at', startDay).lt('created_at', endDay).order('created_at').order('id').range(from,to)),
        supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('branch_id', branchId).gte('starts_at', startDay).lt('starts_at', endDay),
        admin ? Promise.resolve({ data: [], error: null }) : supabase.from('appointments').select('id,customer_name,service_id,starts_at,status,service_price').eq('branch_id', branchId).eq('barber_user_id', userId).gte('starts_at', startDay).lt('starts_at', endDay).order('starts_at'),
        admin ? supabase.from('appointments').select('id,customer_name,service_id,barber_user_id,starts_at,status').eq('branch_id', branchId).eq('status','booked').gte('starts_at', new Date().toISOString()).order('starts_at').limit(5) : Promise.resolve({ data: [], error: null }),
        admin ? supabase.from('sales').select('id,created_at,total_amount,customer_name').eq('branch_id', branchId).eq('status','completed').order('created_at',{ascending:false}).limit(5) : Promise.resolve({ data: [], error: null }),
        admin ? supabase.from('expenses').select('id,spent_at,category,description,amount').eq('branch_id', branchId).order('spent_at',{ascending:false}).limit(5) : Promise.resolve({ data: [], error: null }),
        admin ? supabase.from('appointments').select('id,customer_name,starts_at,service_price').eq('branch_id',branchId).eq('status','completed').order('starts_at',{ascending:false}).limit(5) : Promise.resolve({ data: [], error: null }),
        admin ? supabase.from('appointments').select('id,customer_name,starts_at,cancelled_at,cancellation_reason').eq('branch_id', branchId).eq('status','cancelled').not('cancelled_at','is',null).order('cancelled_at',{ascending:false}).limit(3) : Promise.resolve({ data: [], error: null }),
        admin ? supabase.from('appointments').select('id',{count:'exact',head:true}).eq('branch_id',branchId).eq('status','booked').gte('starts_at',new Date().toISOString()) : Promise.resolve({count:null,data:null,error:null}),
        admin ? supabase.from('appointments').select('id',{count:'exact',head:true}).eq('branch_id',branchId).eq('status','booked').is('barber_user_id',null).gte('starts_at',new Date().toISOString()) : Promise.resolve({count:null,data:null,error:null}),
        admin ? supabase.from('cash_sessions').select('opened_at,opening_amount').eq('branch_id',branchId).is('closed_at',null).order('opened_at',{ascending:false}).limit(1).maybeSingle() : Promise.resolve({ data: null, error: null }),
      ])
      if (!live) return
      let income = admin
        ? ((sales.data ?? []) as { total_amount: number }[]).reduce((sum, row) => sum + Number(row.total_amount || 0), 0)
        : ((sales.data ?? []) as { line_total: number }[]).reduce((sum, row) => sum + Number(row.line_total || 0), 0)
      const todayData = todayRows.data ?? []
      if (!admin) income += todayData.filter(item => item.status === 'completed').reduce((sum, item) => sum + Number(item.service_price ?? 0), 0)
      const serviceIds = [...new Set(todayData.map(item => item.service_id))]
      const serviceResult = serviceIds.length ? await supabase.from('services').select('id,name').in('id', serviceIds) : { data: [], error: null }
      const serviceNames = new Map((serviceResult.data ?? []).map(service => [service.id, service.name]))
      const barberAppointments: TodayAppointment[] = todayData.map(item => ({ id: item.id, customer: item.customer_name, service: serviceNames.get(item.service_id) ?? 'Servicio reservado', startsAt: item.starts_at, status: item.status as AppointmentStatus, servicePrice: Number(item.service_price ?? 0) }))
      const nextItems = nextRows.data ?? []
      setPendingAppointmentCount(pendingCountResult.count ?? 0)
      setUnassignedAppointmentCount(unassignedCountResult.count ?? 0)
      const [nextServices, members] = nextItems.length ? await Promise.all([
        supabase.from('services').select('id,name').in('id', [...new Set(nextItems.map(item => item.service_id))]),
        supabase.from('profiles').select('user_id,full_name').in('user_id', [...new Set(nextItems.map(item => item.barber_user_id).filter(Boolean))]),
      ]) : [{ data: [], error: null }, { data: [], error: null }]
      const nextServiceNames = new Map((nextServices.data ?? []).map(item => [item.id, item.name]))
      const barberNames = new Map((members.data ?? []).map(item => [item.user_id, item.full_name || 'Barbero']))
      setUpcomingAppointments(nextItems.map(item => ({ id: item.id, customer: item.customer_name, service: nextServiceNames.get(item.service_id) ?? 'Servicio reservado', barber: item.barber_user_id ? barberNames.get(item.barber_user_id) ?? 'Barbero' : 'Por asignar', barberId: item.barber_user_id, startsAt: item.starts_at, status: item.status as AppointmentStatus })))
      setCancelledAppointments((cancelledRows.data ?? []).map(item => ({ id: item.id, customer: item.customer_name, startsAt: item.starts_at, cancelledAt: item.cancelled_at, reason: item.cancellation_reason })))
      const activities: Activity[] = [
        ...(recentSales.data ?? []).map(item => ({ id: `sale-${item.id}`, at: item.created_at, title: 'Venta completada', detail: item.customer_name || 'Venta sin cliente', amount: Number(item.total_amount) })),
        ...(recentCompletedServices.data ?? []).map(item => ({ id: `appointment-completed-${item.id}`, at: item.starts_at, title: 'Servicio atendido', detail: item.customer_name || 'Cita de cliente', amount: Number(item.service_price) })),
        ...(recentExpenses.data ?? []).map(item => ({ id: `expense-${item.id}`, at: item.spent_at, title: 'Gasto registrado', detail: `${item.category} · ${item.description}`, amount: -Number(item.amount) })),
      ].sort((a,b) => b.at.localeCompare(a.at)).slice(0,6)
      setRecentActivity(activities)
      setSnapshot({
        income,
        appointments: admin ? appointments.count ?? 0 : barberAppointments.filter(item => (item.status === 'booked' || item.status === 'confirmed') && new Date(item.startsAt).getTime() >= Date.now()).length,
        cashOpen: cashSession.data ? true : false,
        cashOpening: Number(cashSession.data?.opening_amount ?? 0),
      })
      setTodayAppointments(barberAppointments)
      setLoading(false)
    }
    void load()
    return () => { live = false }
  }, [admin, client, demo?.cashSessions, demo?.expenses, demo?.sales, membership, preview, realtimeRefresh, timeZone])

  async function updateAppointment(item: TodayAppointment | AdminAppointment, status: AppointmentStatus) {
    setSavingAppointment(item.id)
    setActionError('')
    if (client && !preview) {
      const { error } = await client.rpc('update_appointment_status', { p_appointment_id: item.id, p_status: status, p_cancellation_reason: null })
      if (error) { setActionError(error.message); setSavingAppointment(''); return }
    }
    setTodayAppointments(rows => rows.map(row => row.id === item.id ? { ...row, status } : row))
    if (status !== 'booked' && 'barberId' in item) {
      setUpcomingAppointments(rows => rows.filter(row => row.id !== item.id))
      setPendingAppointmentCount(count => Math.max(0, count - 1))
    }
    setSavingAppointment('')
  }

  const now = Date.now()
  const openToday = todayAppointments.filter(item => (item.status === 'booked' || item.status === 'confirmed') && new Date(item.startsAt).getTime() >= now)
  const activeAppointment = todayAppointments.find(item => (item.status === 'booked' || item.status === 'confirmed') && new Date(item.startsAt).getTime() <= now)
  const nextAppointment = activeAppointment ?? openToday[0]
  const minutesToNext = nextAppointment ? Math.max(0, Math.ceil((new Date(nextAppointment.startsAt).getTime() - now) / 60_000)) : null
  const pendingToday = todayAppointments.filter(item => item.status === 'booked' || item.status === 'confirmed').length
  const completedToday = todayAppointments.filter(item => item.status === 'completed').length

  return (
    <div className="dashboard-page">
      <div className="page-heading-row">
        <div><div className="eyebrow">{today}</div><h1>Hola, {greetingName}.</h1><p>{admin ? 'Aquí tienes el resumen de tu negocio.' : 'Este es tu resumen de trabajo.'}</p></div>
        {admin && <Link className="button button-dark" to={routeTo('/ventas')}>Nueva venta <ArrowRight size={16} /></Link>}
      </div>
      {admin ? <section className="admin-today-summary" aria-label="Resumen de hoy">
        <Link to={routeTo('/agenda')} className="admin-today-item"><span><CalendarClock size={16}/>Citas de hoy</span><b>{loading ? '…' : snapshot.appointments}</b><small>Ver agenda</small></Link>
        <Link to={routeTo('/ventas')} className="admin-today-item"><span><CircleDollarSign size={16}/>Ventas de hoy</span><b>{loading ? '…' : money.format(snapshot.income)}</b><small>Ver ventas</small></Link>
        <Link to={routeTo('/caja')} className="admin-today-item"><span><WalletIcon/>Caja</span><b>{loading || snapshot.cashOpen === null ? '…' : snapshot.cashOpen ? 'Abierta' : 'Cerrada'}</b><small>{snapshot.cashOpen ? `Fondo ${money.format(snapshot.cashOpening)}` : 'Revisar caja'}</small></Link>
      </section> : null}
      {actionError && <div className="inline-notice error-notice">{actionError}<button type="button" onClick={() => setActionError('')}>Cerrar</button></div>}
      {!admin && <section className="panel-card barber-day-panel">
        <div className="panel-heading"><div><div className="eyebrow">AGENDA DE HOY</div><h2>Mi día</h2><p>{loading ? '\u00a0' : `${pendingToday} ${pendingToday === 1 ? 'cita pendiente' : 'citas pendientes'} hoy`}</p></div><CalendarClock size={20}/></div>
        {!loading && <div className="barber-day-summary"><div><b>{pendingToday}</b><span>Pendientes</span></div><div><b>{completedToday}</b><span>Atendidas</span></div><div><b>{money.format(snapshot.income)}</b><span>Ingresos de hoy</span></div></div>}
        {loading ? <div className="barber-day-loading"><span className="skeleton-line"/></div> : todayAppointments.length === 0 ? <div className="barber-day-empty"><div><b>Hoy no tienes citas agendadas</b><span>Cuando te asignen un turno, aparecerá aquí.</span></div><Link className="text-link" to={routeTo('/agenda')}>Abrir agenda <ArrowRight size={15}/></Link></div> : <>
          <div className="barber-day-focus">
            <div className="barber-next-card"><div className="eyebrow">{activeAppointment?.status === 'confirmed' ? 'LLEGADA CONFIRMADA' : activeAppointment ? 'CITA PENDIENTE' : nextAppointment ? 'PRÓXIMA CITA' : 'SIGUIENTE PASO'}</div>
              {nextAppointment ? <><strong>{time.format(new Date(nextAppointment.startsAt))} · {nextAppointment.customer}</strong><span>{nextAppointment.service}</span></> : <><strong>Terminaste tus citas de hoy</strong><span>Revisa la agenda por si hubo algún cambio.</span></>}
              <Link className="text-link" to={routeTo('/agenda')}>Ver mi agenda <ArrowRight size={15}/></Link>
            </div>
            <div className="barber-day-insight">
              <div className="barber-day-count"><b>{pendingToday}</b><span>citas por atender</span></div>
              {activeAppointment ? <div className="barber-day-alert"><Clock3 size={15}/><span>{`La cita de ${activeAppointment.customer} ya inició. Al terminar, marca si fue atendida o si no asistió.`}</span></div> : <div className="barber-day-gap"><Clock3 size={15}/><span>{nextAppointment ? `Tu siguiente cita es en ${minutesToNext} min.` : 'No quedan citas pendientes.'}</span></div>}
            </div>
          </div>
          <div className="barber-day-list">{todayAppointments.map(item => { const started = new Date(item.startsAt).getTime() <= now; const awaitingOutcome = item.status === 'booked' || item.status === 'confirmed'; return <div className="barber-day-row" key={item.id}><span className="barber-day-time">{time.format(new Date(item.startsAt))}</span><span className="barber-day-customer"><b>{item.customer}</b><small>{item.service}</small></span><span className={`barber-day-status status-${item.status}`}>{item.status === 'booked' || item.status === 'confirmed' ? 'Por atender' : item.status === 'no_show' ? 'No asistió' : item.status === 'completed' ? 'Atendida' : 'Cancelada'}</span><span className="barber-day-actions">{awaitingOutcome && started && <><button type="button" disabled={savingAppointment === item.id} onClick={() => void updateAppointment(item,'completed')}>Atendida</button><button type="button" disabled={savingAppointment === item.id} onClick={() => void updateAppointment(item,'no_show')}>No asistió</button></>}</span></div>})}</div>
        </>}
      </section>}
      {admin && <>
        <section className="bottom-grid admin-dashboard-grid">
          <article className="panel-card empty-panel"><div className="panel-heading"><div><h2>Por resolver</h2><p>{pendingAppointmentCount} por confirmar · {unassignedAppointmentCount} sin barbero</p></div><CalendarClock size={19}/></div>
            {loading ? <div className="empty-state" aria-hidden="true"><span className="skeleton-line"/></div> : upcomingAppointments.length ? <div className="dashboard-activity-list">{upcomingAppointments.map(item=><div className="dashboard-activity-row admin-pending-row" key={item.id}><span className="activity-time">{time.format(new Date(item.startsAt))}</span><span><b>{item.customer}</b><small>{item.service} · {item.barber}</small></span>{!item.barberId ? <Link className="dashboard-action-link" to={routeTo('/agenda')}>Asignar</Link> : <button className="dashboard-action-link" disabled={savingAppointment === item.id} onClick={() => void updateAppointment(item,'confirmed')}>{savingAppointment === item.id ? '…' : 'Confirmar'}</button>}</div>)}<Link className="text-link" to={routeTo('/agenda')}>Abrir agenda <ArrowRight size={15}/></Link></div> : <div className="empty-state"><b>No hay citas por confirmar</b><span>Las nuevas solicitudes aparecerán aquí.</span></div>}
            <div className="dashboard-cancellations"><b>Cancelaciones recientes</b>{cancelledAppointments.length ? cancelledAppointments.map(item=><div className="dashboard-cancel-row" key={item.id}><span>{item.customer} · {time.format(new Date(item.cancelledAt ?? item.startsAt))}</span><small>{item.reason || 'Sin motivo registrado'}</small></div>) : <small>No hay cancelaciones recientes.</small>}</div>
          </article>
          <article className="panel-card empty-panel"><div className="panel-heading"><div><h2>Actividad reciente</h2><p>Ventas y gastos del local</p></div><ArrowDownRight size={19}/></div>{recentActivity.length ? <div className="dashboard-activity-list">{recentActivity.map(item=><div className="dashboard-activity-row" key={item.id}><span className="activity-time">{time.format(new Date(item.at))}</span><span><b>{item.title}</b><small>{item.detail}</small></span><strong className={item.amount<0?'activity-expense':'activity-income'}>{money.format(item.amount)}</strong></div>)}</div> : <div className="empty-state"><div className="empty-icon"><Receipt size={20}/></div>{!loading && <b>Todavía no hay actividad</b>}<span>Cuando registres una venta o un gasto, aparecerá aquí.</span></div>}</article>
        </section>
      </>}
      {admin && <p className="dashboard-disclaimer">Los reportes de ingresos consideran ventas completadas. Los arriendos y los gastos se muestran por separado.</p>}
    </div>
  )
}

function WalletIcon() { return <CircleDollarSign size={16}/> }
