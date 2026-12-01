import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarClock, CircleDollarSign, Package, Receipt, Scissors, ShoppingBag, Users } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

type Snapshot = { income: number; appointments: number; lowStock: number; team: number; services: number; products: number }
const emptySnapshot: Snapshot = { income: 0, appointments: 0, lowStock: 0, team: 0, services: 0, products: 0 }
const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })

function localStartOfMonth() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
}

function localEndOfDay() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString()
}

export function DashboardPage({ preview = false }: { preview?: boolean }) {
  const { client, membership, session } = useAuth()
  const location = useLocation()
  const demoRoute = location.pathname === '/preview' || location.pathname.startsWith('/preview/')
  const routeTo = (path: string) => demoRoute ? `/preview${path === '/' ? '' : path}?role=${membership?.role ?? 'admin'}` : path
  const [snapshot, setSnapshot] = useState(emptySnapshot)
  const [loading, setLoading] = useState(true)
  const admin = membership?.role === 'admin'
  const greetingName = useMemo(() => session?.user.user_metadata?.full_name?.split(' ')[0] || session?.user.email?.split('@')[0] || 'equipo', [session])
  const today = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

  useEffect(() => {
    if (preview) {
      setSnapshot({ income: 1240, appointments: 4, lowStock: 2, team: 3, services: 18, products: 7 })
      setLoading(false)
      return
    }
    if (!client || !membership) { setLoading(false); return }
    const supabase = client
    let live = true
    async function load() {
      setLoading(true)
      const branchId = membership!.branchId
      const startMonth = localStartOfMonth()
      const endDay = localEndOfDay()
      const barberFilter = admin ? null : membership!.userId
      const [sales, appointments, products, team] = await Promise.all([
        admin
          ? supabase.from('sales').select('total_amount').eq('branch_id', branchId).eq('status', 'completed').gte('created_at', startMonth)
          : supabase.from('sale_items').select('line_total').eq('branch_id', branchId).eq('barber_user_id', barberFilter!).gte('created_at', startMonth),
        supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('branch_id', branchId).gte('starts_at', new Date().toISOString()).lt('starts_at', endDay).eq('status', 'booked'),
        admin ? supabase.from('products').select('id,stock_on_hand,reorder_level').eq('branch_id', branchId).eq('is_active', true) : Promise.resolve({ data: [], error: null }),
        admin ? supabase.from('branch_memberships').select('user_id', { count: 'exact', head: true }).eq('branch_id', branchId).eq('role', 'barber').eq('is_active', true) : Promise.resolve({ count: null, data: null, error: null }),
      ])
      if (!live) return
      const amountKey = admin ? 'total_amount' : 'line_total'
      const income = (sales.data ?? []).reduce((sum: number, row: Record<string, number>) => sum + Number(row[amountKey] || 0), 0)
      setSnapshot({
        income,
        appointments: appointments.count ?? 0,
        lowStock: admin ? (products.data ?? []).filter(item => item.stock_on_hand <= item.reorder_level).length : 0,
        team: team.count ?? 0,
        services: 0,
        products: 0,
      })
      setLoading(false)
    }
    void load()
    return () => { live = false }
  }, [admin, client, membership, preview])

  const stats = admin ? [
    { label: 'Ingresos del mes', value: money.format(snapshot.income), icon: CircleDollarSign, tone: 'sage', foot: 'Ventas completadas' },
    { label: 'Citas pendientes hoy', value: String(snapshot.appointments), icon: CalendarClock, tone: 'blue', foot: 'Por atender' },
    { label: 'Productos por reponer', value: String(snapshot.lowStock), icon: Package, tone: 'clay', foot: 'En o bajo el mínimo' },
    { label: 'Barberos activos', value: String(snapshot.team), icon: Users, tone: 'slate', foot: 'En esta sucursal' },
  ] : [
    { label: 'Mis ingresos del mes', value: money.format(snapshot.income), icon: CircleDollarSign, tone: 'sage', foot: 'Según tus servicios y ventas' },
    { label: 'Mis citas pendientes', value: String(snapshot.appointments), icon: CalendarClock, tone: 'blue', foot: 'Por atender hoy' },
    { label: 'Servicios realizados', value: '—', icon: Scissors, tone: 'clay', foot: 'El detalle estará en Mis servicios' },
    { label: 'Productos vendidos', value: '—', icon: ShoppingBag, tone: 'slate', foot: 'El detalle estará en Mis ventas' },
  ]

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
              { to: '/ventas', icon: Scissors, label: 'Mis servicios', sub: 'Cortes y comisiones' },
              { to: '/productos', icon: ShoppingBag, label: 'Productos', sub: 'Consultar catálogo' },
            ]).map(({ to, icon: Icon, label, sub }) => <Link to={routeTo(to)} className="quick-link" key={to}><span className="quick-icon"><Icon size={17} /></span><span><b>{label}</b><small>{sub}</small></span><ArrowRight className="quick-arrow" size={16} /></Link>)}
          </div>
        </article>
      </section>
      <section className="bottom-grid">
        <article className="panel-card empty-panel"><div className="panel-heading"><div><h2>{admin ? 'Próximas citas' : 'Mi agenda de hoy'}</h2><p>Las citas aparecerán aquí cuando se registren.</p></div><CalendarClock size={19} /></div><div className="empty-state"><div className="empty-icon"><CalendarClock size={20} /></div><b>Aún no hay citas para mostrar</b><span>Cuando tengas citas registradas, verás aquí los próximos turnos.</span></div></article>
        {admin && <article className="panel-card empty-panel"><div className="panel-heading"><div><h2>Actividad reciente</h2><p>Ventas, reposiciones y cierres</p></div><ArrowDownRight size={19} /></div><div className="empty-state"><div className="empty-icon"><Receipt size={20} /></div><b>Tu actividad aparecerá aquí</b><span>Registra la primera operación para comenzar el historial.</span></div></article>}
      </section>
      <p className="dashboard-disclaimer">Los reportes de ingresos consideran ventas completadas. Los arriendos y los gastos se muestran por separado.</p>
    </div>
  )
}

function ReceiptIcon({ size = 18 }: { size?: number }) { return <Receipt size={size} /> }
