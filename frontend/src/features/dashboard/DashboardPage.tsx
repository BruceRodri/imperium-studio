import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarClock, Check, CircleDollarSign, Clock3, Package, Receipt, Scissors, ShoppingBag, Users } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import type { AppointmentStatus } from '../../lib/supabase/types'
import { loadAllRows } from '../shared/load-all-rows'
import { useDemoStore } from '../shared/demo-store'
import { addDaysInTimeZone, startOfDayInTimeZone, startOfMonthInTimeZone } from '../shared/time-zone'

type Snapshot = { income: number; appointments: number; lowStock: number; team: number; services: number; products: number; completed: number; noShow: number }
type TodayAppointment = { id: string; customer: string; service: string; startsAt: string; endsAt: string; status: AppointmentStatus }
type AdminAppointment = { id: string; customer: string; service: string; barber: string; startsAt: string }
type Activity = { id: string; at: string; title: string; detail: string; amount: number }
const emptySnapshot: Snapshot = { income: 0, appointments: 0, lowStock: 0, team: 0, services: 0, products: 0, completed: 0, noShow: 0 }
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
  const [recentActivity, setRecentActivity] = useState<Activity[]>([])
  const [loading, setLoading] = useState(true)
  const admin = membership?.role === 'admin'
  const timeZone = membership?.timezone ?? 'America/Guayaquil'
  const time = useMemo(() => new Intl.DateTimeFormat('es-EC', { hour: '2-digit', minute: '2-digit', timeZone }), [timeZone])
  const greetingName = useMemo(() => session?.user.user_metadata?.full_name?.split(' ')[0] || session?.user.email?.split('@')[0] || 'equipo', [session])
  const today = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(new Date())

  useEffect(() => {
    if (preview) {
      const visibleSales = (demo?.sales ?? []).filter(sale => admin || sale.barberId === membership?.userId)
      const serviceNames = (demo?.services ?? []).map(item => item.name)
      const productNames = (demo?.products ?? []).map(item => item.name)
      setSnapshot({
        income: visibleSales.reduce((total, sale) => total + Number(sale.total), 0),
        appointments: 3,
        lowStock: (demo?.products ?? []).filter(item => item.is_active && item.stock_on_hand <= 0).length,
        team: (demo?.barbers ?? []).filter(item => item.active).length,
        services: visibleSales.reduce((total, sale) => total + sale.items.filter(name => serviceNames.some(service => name.includes(service))).length, 0),
        products: visibleSales.reduce((total, sale) => total + sale.items.filter(name => productNames.some(product => name.includes(product))).length, 0),
        completed: 14,
        noShow: 1,
      })
      if (admin) {
        const sampleTime = new Date(Date.now() + 45 * 60_000).toISOString()
        setUpcomingAppointments([{ id: 'preview-next-1', customer: 'Andrés Morales', service: 'Corte clásico', barber: 'Mateo Rivera', startsAt: sampleTime }, { id: 'preview-next-2', customer: 'Carlos Vega', service: 'Fade + barba', barber: 'Diego Pérez', startsAt: new Date(Date.now() + 120 * 60_000).toISOString() }])
        const salesActivity = visibleSales.map((sale, index) => ({ id: `preview-sale-${sale.id}`, at: sale.createdAt ?? new Date(Date.now() - index * 30 * 60_000).toISOString(), title: 'Venta completada', detail: `${sale.items.join(' · ')} · ${sale.method}`, amount: Number(sale.total) }))
        const expenseActivity = (demo?.expenses ?? []).map(expense => ({ id: `preview-expense-${expense.id}`, at: expense.spent_at, title: 'Gasto registrado', detail: `${expense.category} · ${expense.description}`, amount: -Number(expense.amount) }))
        setRecentActivity([...salesActivity, ...expenseActivity].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6))
      }
      if (!admin) {
        const now = Date.now()
        const sample = [
          { id: 'preview-today-1', customer: 'Andrés Morales', service: 'Corte clásico', offset: 35, duration: 30, status: 'booked' as const },
          { id: 'preview-today-2', customer: 'Carlos Vega', service: 'Fade + barba', offset: 120, duration: 50, status: 'confirmed' as const },
          { id: 'preview-today-3', customer: 'José López', service: 'Corte + diseño', offset: 210, duration: 45, status: 'booked' as const },
        ]
        setTodayAppointments(sample.map(item => ({ id: item.id, customer: item.customer, service: item.service, startsAt: new Date(now + item.offset * 60_000).toISOString(), endsAt: new Date(now + (item.offset + item.duration) * 60_000).toISOString(), status: item.status })))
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
      const startMonth = startOfMonthInTimeZone(now, timeZone).toISOString()
      const nextMonth = startOfMonthInTimeZone(now, timeZone, 1).toISOString()
      const startDay = startOfDayInTimeZone(now, timeZone).toISOString()
      const endDay = addDaysInTimeZone(new Date(startDay), 1, timeZone).toISOString()
      const userId = membership!.userId
      const [sales, appointments, todayRows, monthAppointments, products, team, nextRows, recentSales, recentExpenses] = await Promise.all([
        admin
          ? loadAllRows<{total_amount:number}>((from,to)=>supabase.from('sales').select('total_amount').eq('branch_id', branchId).eq('status', 'completed').gte('created_at', startMonth).lt('created_at', nextMonth).order('created_at').order('id').range(from,to))
          : loadAllRows<{line_total:number;item_type:string;quantity:number}>((from,to)=>supabase.from('sale_items').select('line_total,item_type,quantity').eq('branch_id', branchId).eq('barber_user_id', userId).gte('created_at', startMonth).lt('created_at', nextMonth).order('created_at').order('id').range(from,to)),
        supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('branch_id', branchId).gte('starts_at', new Date().toISOString()).lt('starts_at', endDay).in('status', ['booked', 'confirmed']),
        admin ? Promise.resolve({ data: [], error: null }) : supabase.from('appointments').select('id,customer_name,service_id,starts_at,ends_at,status').eq('branch_id', branchId).eq('barber_user_id', userId).gte('starts_at', startDay).lt('starts_at', endDay).order('starts_at'),
        admin ? Promise.resolve({ data: [], error: null }) : supabase.from('appointments').select('status').eq('branch_id', branchId).eq('barber_user_id', userId).gte('starts_at', startMonth).lt('starts_at', nextMonth).in('status', ['completed', 'no_show']),
        admin ? supabase.from('products').select('id,stock_on_hand').eq('branch_id', branchId).eq('is_active', true) : Promise.resolve({ data: [], error: null }),
        admin ? supabase.from('branch_memberships').select('user_id', { count: 'exact', head: true }).eq('branch_id', branchId).eq('role', 'barber').eq('is_active', true) : Promise.resolve({ count: null, data: null, error: null }),
        admin ? supabase.from('appointments').select('id,customer_name,service_id,barber_user_id,starts_at').eq('branch_id', branchId).in('status', ['booked','confirmed']).gte('starts_at', new Date().toISOString()).order('starts_at').limit(5) : Promise.resolve({ data: [], error: null }),
        admin ? supabase.from('sales').select('id,created_at,total_amount,customer_name').eq('branch_id', branchId).eq('status','completed').order('created_at',{ascending:false}).limit(5) : Promise.resolve({ data: [], error: null }),
        admin ? supabase.from('expenses').select('id,spent_at,category,description,amount').eq('branch_id', branchId).order('spent_at',{ascending:false}).limit(5) : Promise.resolve({ data: [], error: null }),
      ])
      if (!live) return
      const income = admin
        ? ((sales.data ?? []) as { total_amount: number }[]).reduce((sum, row) => sum + Number(row.total_amount || 0), 0)
        : ((sales.data ?? []) as { line_total: number }[]).reduce((sum, row) => sum + Number(row.line_total || 0), 0)
      const saleLines = admin ? [] : (sales.data ?? []) as unknown as { item_type: string; quantity: number }[]
      const serviceUnits = saleLines.reduce((sum, row) => sum + (row.item_type === 'service' ? Number(row.quantity) : 0), 0)
      const productUnits = saleLines.reduce((sum, row) => sum + (row.item_type === 'product' ? Number(row.quantity) : 0), 0)
      const todayData = todayRows.data ?? []
      const serviceIds = [...new Set(todayData.map(item => item.service_id))]
      const serviceResult = serviceIds.length ? await supabase.from('services').select('id,name').in('id', serviceIds) : { data: [], error: null }
      const serviceNames = new Map((serviceResult.data ?? []).map(service => [service.id, service.name]))
      const barberAppointments: TodayAppointment[] = todayData.map(item => ({ id: item.id, customer: item.customer_name, service: serviceNames.get(item.service_id) ?? 'Servicio reservado', startsAt: item.starts_at, endsAt: item.ends_at, status: item.status as AppointmentStatus }))
      const nextItems = nextRows.data ?? []
      const [nextServices, members] = nextItems.length ? await Promise.all([
        supabase.from('services').select('id,name').in('id', [...new Set(nextItems.map(item => item.service_id))]),
        supabase.from('profiles').select('user_id,full_name').in('user_id', [...new Set(nextItems.map(item => item.barber_user_id))]),
      ]) : [{ data: [], error: null }, { data: [], error: null }]
      const nextServiceNames = new Map((nextServices.data ?? []).map(item => [item.id, item.name]))
      const barberNames = new Map((members.data ?? []).map(item => [item.user_id, item.full_name || 'Barbero']))
      setUpcomingAppointments(nextItems.map(item => ({ id: item.id, customer: item.customer_name, service: nextServiceNames.get(item.service_id) ?? 'Servicio reservado', barber: barberNames.get(item.barber_user_id) ?? 'Equipo', startsAt: item.starts_at })))
      const activities: Activity[] = [
        ...(recentSales.data ?? []).map(item => ({ id: `sale-${item.id}`, at: item.created_at, title: 'Venta completada', detail: item.customer_name || 'Venta sin cliente', amount: Number(item.total_amount) })),
        ...(recentExpenses.data ?? []).map(item => ({ id: `expense-${item.id}`, at: item.spent_at, title: 'Gasto registrado', detail: `${item.category} · ${item.description}`, amount: -Number(item.amount) })),
      ].sort((a,b) => b.at.localeCompare(a.at)).slice(0,6)
      setRecentActivity(activities)
      const monthStatusRows = monthAppointments.data ?? []
      setSnapshot({
        income,
        appointments: admin ? appointments.count ?? 0 : barberAppointments.filter(item => (item.status === 'booked' || item.status === 'confirmed') && new Date(item.endsAt).getTime() > Date.now()).length,
        lowStock: admin ? (products.data ?? []).filter(item => item.stock_on_hand <= 0).length : 0,
        team: team.count ?? 0,
        services: serviceUnits,
        products: productUnits,
        completed: monthStatusRows.filter(item => item.status === 'completed').length,
        noShow: monthStatusRows.filter(item => item.status === 'no_show').length,
      })
      setTodayAppointments(barberAppointments)
      setLoading(false)
    }
    void load()
    return () => { live = false }
  }, [admin, client, demo?.barbers, demo?.expenses, demo?.products, demo?.sales, demo?.services, membership, preview, timeZone])

  const stats = admin ? [
    { label: 'Ingresos del mes', value: money.format(snapshot.income), icon: CircleDollarSign, tone: 'sage', foot: 'Ventas completadas' },
    { label: 'Citas por atender hoy', value: String(snapshot.appointments), icon: CalendarClock, tone: 'blue', foot: 'Agendadas y confirmadas' },
    { label: 'Productos agotados', value: String(snapshot.lowStock), icon: Package, tone: 'clay', foot: 'Sin unidades disponibles' },
    { label: 'Barberos activos', value: String(snapshot.team), icon: Users, tone: 'slate', foot: 'En esta sucursal' },
  ] : [
    { label: 'Ventas del mes', value: money.format(snapshot.income), icon: CircleDollarSign, tone: 'sage', foot: 'Servicios y productos atribuidos' },
    { label: 'Servicios realizados', value: String(snapshot.services), icon: Scissors, tone: 'clay', foot: 'Unidades del mes' },
    { label: 'Productos vendidos', value: String(snapshot.products), icon: ShoppingBag, tone: 'slate', foot: 'Unidades del mes' },
    { label: 'Citas atendidas', value: String(snapshot.completed), icon: Check, tone: 'blue', foot: `${snapshot.noShow} inasistencias este mes` },
  ]

  const now = Date.now()
  const openToday = todayAppointments.filter(item => (item.status === 'booked' || item.status === 'confirmed') && new Date(item.endsAt).getTime() > now)
  const nextAppointment = openToday[0]
  const lateCheckIn = openToday.find(item => item.status === 'booked' && new Date(item.startsAt).getTime() <= now)
  const appointmentInProgress = nextAppointment && new Date(nextAppointment.startsAt).getTime() <= now
  const minutesToNext = nextAppointment ? Math.max(0, Math.ceil((new Date(nextAppointment.startsAt).getTime() - now) / 60_000)) : null

  return (
    <div className="dashboard-page">
      <div className="page-heading-row">
        <div><div className="eyebrow">{today}</div><h1>Hola, {greetingName}.</h1><p>{admin ? 'Aquí tienes el resumen de tu negocio.' : 'Este es tu resumen de trabajo.'}</p></div>
        {admin && <Link className="button button-dark" to={routeTo('/ventas')}>Nueva venta <ArrowRight size={16} /></Link>}
      </div>
      <section className="stats-grid" aria-label="Resumen del negocio">
        {stats.map(({ label, value, icon: Icon, tone, foot }, index) => <article className="stat-card" key={label}>
          <div className="stat-card-top"><span>{label}</span><span className={`stat-icon ${tone}`}><Icon size={18} /></span></div>
          <strong>{loading ? <span className="skeleton-line" /> : value}</strong>
          <small>{index === 0 && !loading ? <ArrowUpRight size={13} /> : null}{foot}</small>
        </article>)}
      </section>
      {!admin && <section className="panel-card barber-day-panel">
        <div className="panel-heading"><div><div className="eyebrow">AGENDA DE HOY</div><h2>Mi día</h2><p>{loading ? 'Cargando tus citas…' : `${openToday.length} ${openToday.length === 1 ? 'cita pendiente' : 'citas pendientes'} hoy`}</p></div><CalendarClock size={20}/></div>
        {loading ? <div className="barber-day-loading"><span className="skeleton-line"/></div> : todayAppointments.length === 0 ? <div className="barber-day-empty"><div><b>Hoy no tienes citas agendadas</b><span>Cuando te asignen un turno, aparecerá aquí.</span></div><Link className="text-link" to={routeTo('/agenda')}>Abrir agenda <ArrowRight size={15}/></Link></div> : <>
          <div className="barber-day-focus">
            <div className="barber-next-card"><div className="eyebrow">{nextAppointment ? (new Date(nextAppointment.startsAt).getTime() <= now ? 'CITA EN CURSO' : 'PRÓXIMA CITA') : 'SIGUIENTE PASO'}</div>
              {nextAppointment ? <><strong>{time.format(new Date(nextAppointment.startsAt))} · {nextAppointment.customer}</strong><span>{nextAppointment.service}</span></> : <><strong>Terminaste tus citas de hoy</strong><span>Revisa la agenda por si hubo algún cambio.</span></>}
              <Link className="text-link" to={routeTo('/agenda')}>Ver mi agenda <ArrowRight size={15}/></Link>
            </div>
            <div className="barber-day-insight">
              <div className="barber-day-count"><b>{openToday.length}</b><span>citas por atender</span></div>
              {lateCheckIn ? <div className="barber-day-alert"><Clock3 size={15}/><span>La cita de {lateCheckIn.customer} ya inició. Confirma su llegada si está presente.</span></div> : appointmentInProgress && nextAppointment ? <div className="barber-day-gap"><Clock3 size={15}/><span>Tu cita con {nextAppointment.customer} está en curso.</span></div> : nextAppointment && minutesToNext !== null && minutesToNext > 30 ? <div className="barber-day-gap"><Clock3 size={15}/><span>Tienes aproximadamente {minutesToNext} min antes de tu siguiente cita.</span></div> : <div className="barber-day-gap"><Clock3 size={15}/><span>{nextAppointment ? `Tu siguiente cita es en ${minutesToNext} min.` : 'No quedan citas pendientes.'}</span></div>}
            </div>
          </div>
          <div className="barber-day-list">{todayAppointments.map(item => <div className="barber-day-row" key={item.id}><span className="barber-day-time">{time.format(new Date(item.startsAt))}</span><span className="barber-day-customer"><b>{item.customer}</b><small>{item.service}</small></span><span className={`barber-day-status status-${item.status}`}>{item.status === 'booked' ? 'Agendada' : item.status === 'confirmed' ? 'Llegó' : item.status === 'no_show' ? 'No asistió' : item.status === 'completed' ? 'Atendida' : 'Cancelada'}</span></div>)}</div>
        </>}
      </section>}
      <section className="dashboard-grid">
        <article className="panel-card welcome-panel">
          <div className="welcome-copy"><div className="eyebrow">IMPERIUM STUDIO</div><h2>{admin ? 'Cada detalle cuenta.' : 'Tu jornada empieza aquí.'}</h2><p>{admin ? 'Registra las operaciones del local y mantén las ventas, la caja y el inventario al día.' : 'Revisa tus citas y mantén tus servicios actualizados.'}</p>
            <Link to={routeTo(admin ? '/productos' : '/agenda')} className="text-link">{admin ? 'Revisar inventario' : 'Ver mi agenda'} <ArrowRight size={15} /></Link>
          </div>
          <div className="welcome-illustration"><div className="mirror-shape"><span /><i /><b /></div><div className="illustration-chair" /></div>
        </article>
        <article className="panel-card quick-panel">
          <div className="panel-heading"><div><h2>Accesos rápidos</h2><p>Lo que más usas en el día</p></div></div>
          <div className="quick-links">
            {(admin ? [
              { to: '/ventas', icon: ReceiptIcon, label: 'Registrar una venta', sub: 'Corte o producto' },
              { to: '/agenda', icon: CalendarClock, label: 'Ver la agenda', sub: 'Citas de hoy y la semana' },
              { to: '/productos', icon: Package, label: 'Revisar productos', sub: `${snapshot.lowStock} por reponer` },
            ] : [
              { to: '/agenda', icon: CalendarClock, label: 'Mis citas', sub: 'Ver agenda de hoy' },
              { to: '/ventas', icon: Scissors, label: 'Mis servicios', sub: 'Cortes y productos vendidos' },
              { to: '/productos', icon: ShoppingBag, label: 'Productos', sub: 'Consultar catálogo' },
            ]).map(({ to, icon: Icon, label, sub }) => <Link to={routeTo(to)} className="quick-link" key={to}><span className="quick-icon"><Icon size={17} /></span><span><b>{label}</b><small>{sub}</small></span><ArrowRight className="quick-arrow" size={16} /></Link>)}
          </div>
        </article>
      </section>
      {admin && <section className="bottom-grid"><article className="panel-card empty-panel"><div className="panel-heading"><div><h2>Próximas citas</h2><p>Los siguientes turnos del equipo</p></div><CalendarClock size={19} /></div>{upcomingAppointments.length ? <div className="dashboard-activity-list">{upcomingAppointments.map(item=><div className="dashboard-activity-row" key={item.id}><span className="activity-time">{time.format(new Date(item.startsAt))}</span><span><b>{item.customer}</b><small>{item.service} · {item.barber}</small></span></div>)}<Link className="text-link" to={routeTo('/agenda')}>Abrir agenda <ArrowRight size={15}/></Link></div> : <div className="empty-state"><div className="empty-icon"><CalendarClock size={20} /></div><b>{loading?'Cargando citas…':'No hay citas próximas'}</b><span>Las nuevas citas aparecerán aquí para que puedas organizar el día.</span></div>}</article><article className="panel-card empty-panel"><div className="panel-heading"><div><h2>Actividad reciente</h2><p>Ventas y gastos del local</p></div><ArrowDownRight size={19} /></div>{recentActivity.length ? <div className="dashboard-activity-list">{recentActivity.map(item=><div className="dashboard-activity-row" key={item.id}><span className="activity-time">{time.format(new Date(item.at))}</span><span><b>{item.title}</b><small>{item.detail}</small></span><strong className={item.amount<0?'activity-expense':'activity-income'}>{money.format(item.amount)}</strong></div>)}</div> : <div className="empty-state"><div className="empty-icon"><Receipt size={20} /></div><b>{loading?'Cargando actividad…':'Todavía no hay actividad'}</b><span>Cuando registres una venta o un gasto, aparecerá aquí.</span></div>}</article></section>}
      <p className="dashboard-disclaimer">Los reportes de ingresos consideran ventas completadas. Los arriendos y los gastos se muestran por separado.</p>
    </div>
  )
}

function ReceiptIcon({ size = 18 }: { size?: number }) { return <Receipt size={size} /> }
