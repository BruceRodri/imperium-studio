import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowUpRight, Building2, CalendarDays, Check, CircleAlert, FileBarChart, KeyRound, Plus, Receipt, Wallet, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { useDemoStore } from '../shared/demo-store'
import { loadAllRows } from '../shared/load-all-rows'
import { dateKeyInTimeZone, dateTimeInputInTimeZone, formatInTimeZone, monthStartFromKeyInTimeZone, parseDateTimeInputInTimeZone, partsInTimeZone, startOfMonthInTimeZone, yearMonthInTimeZone } from '../shared/time-zone'

const money = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const categories = ['Insumos', 'Servicios básicos', 'Mantenimiento', 'Arriendo', 'Nómina', 'Otros']
const paymentNames: Record<string, string> = { cash: 'Efectivo', transfer: 'Transferencia' }

function Header({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading-row module-page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function Notice({ error, message, onClose }: { error?: string; message?: string; onClose: () => void }) {
  const text = error || message
  if (!text) return null
  return <div className={`inline-notice ${error ? 'error-notice' : ''}`}>{error ? <CircleAlert size={15}/> : <Check size={15}/>}<span>{text}</span><button type="button" onClick={onClose} aria-label="Cerrar aviso"><X size={14}/></button></div>
}

function Forbidden() { return <div className="screen-center"><div className="notice-card"><b>Esta sección es para administración.</b><p>Tu cuenta no tiene permiso para consultar información financiera.</p></div></div> }

type CashSession = { id: string; opened_at: string; opening_amount: number; closed_at: string | null; closing_amount: number | null; notes: string | null }
type CashPayment = { method: string; amount: number; created_at: string }
type CashExpense = { description: string; amount: number; spent_at: string }

export function CashPage() {
  const { client, membership } = useAuth()
  const demo = useDemoStore()
  const timeZone=membership?.timezone??'America/Guayaquil'
  const [sessions, setSessions] = useState<CashSession[]>([])
  const [payments, setPayments] = useState<CashPayment[]>([])
  const [expenses, setExpenses] = useState<CashExpense[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [showOpen, setShowOpen] = useState(false)
  const [showClose, setShowClose] = useState(false)
  const admin = membership?.role === 'admin'
  const current = sessions.find(item => !item.closed_at)
  const formatDateTime=(value:string)=>formatInTimeZone(new Date(value),{dateStyle:'short',timeStyle:'short'},timeZone)

  const reload = useCallback(async () => {
    if (!membership) { setLoading(false); return }
    if (!client) {
      const rows = demo?.cashSessions ?? []
      const opened = rows.find(item => !item.closed_at)
      setSessions(rows)
      setPayments(opened ? (demo?.cashPayments ?? []).filter(item => item.created_at >= opened.opened_at) : [])
      setExpenses(opened ? (demo?.expenses ?? []).filter(item => item.payment_method === 'cash' && item.spent_at >= opened.opened_at) : [])
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error: loadError } = await client.from('cash_sessions').select('id,opened_at,opening_amount,closed_at,closing_amount,notes').eq('branch_id', membership.branchId).order('opened_at', { ascending: false }).limit(30)
    if (loadError) setError(loadError.message)
    const rows = (data ?? []) as CashSession[]
    setSessions(rows)
    const opened = rows.find(item => !item.closed_at)
    if (opened) {
      const [paymentResult, expenseResult] = await Promise.all([
        loadAllRows<CashPayment>((from,to)=>client.from('sale_payments').select('method,amount,created_at,sales!inner(status)').eq('branch_id', membership.branchId).eq('sales.status','completed').gte('created_at', opened.opened_at).lte('created_at', new Date().toISOString()).order('created_at').order('id').range(from,to)),
        loadAllRows<CashExpense>((from,to)=>client.from('expenses').select('description,amount,spent_at').eq('branch_id', membership.branchId).eq('payment_method', 'cash').gte('spent_at', opened.opened_at).lte('spent_at', new Date().toISOString()).order('spent_at').order('id').range(from,to)),
      ])
      if (paymentResult.error) setError(paymentResult.error.message)
      if (expenseResult.error) setError(expenseResult.error.message)
      setPayments(paymentResult.data ?? [])
      setExpenses(expenseResult.data ?? [])
    } else { setPayments([]); setExpenses([]) }
    setLoading(false)
  }, [client, demo?.cashPayments, demo?.cashSessions, demo?.expenses, membership])

  useEffect(() => { void reload() }, [reload])
  const cashIn = payments.filter(item => item.method === 'cash').reduce((total, item) => total + Number(item.amount), 0)
  const transferIn = payments.filter(item => item.method === 'transfer').reduce((total, item) => total + Number(item.amount), 0)
  const cashOut = expenses.reduce((total, item) => total + Number(item.amount), 0)
  const expected = Number(current?.opening_amount ?? 0) + cashIn - cashOut

  async function openSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!membership) return
    const amount = Number(new FormData(event.currentTarget).get('opening'))
    if (!Number.isFinite(amount) || amount < 0) { setError('Ingresa un fondo inicial válido.'); return }
    setBusy(true); setError('')
    if (!client) {
      demo?.setCashSessions(rows => [{ id: `demo-cash-${Date.now()}`, opened_at: new Date().toISOString(), opening_amount: amount, closed_at: null, closing_amount: null, notes: null }, ...rows])
      setMessage('Caja abierta en la demo. Puedes probar el cierre sin modificar Supabase.')
      setShowOpen(false)
    } else {
      const { error: saveError } = await client.from('cash_sessions').insert({ branch_id: membership.branchId, opening_amount: amount })
      if (saveError) setError(saveError.message); else { setMessage('Caja abierta. Las ventas en efectivo y gastos en efectivo se reflejarán en el saldo esperado.'); setShowOpen(false) }
    }
    setBusy(false); await reload()
  }

  async function closeSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!membership || !current) return
    const form = new FormData(event.currentTarget); const counted = Number(form.get('counted')); const notes = String(form.get('notes') ?? '').trim()
    if (!Number.isFinite(counted) || counted < 0) { setError('Ingresa el efectivo contado.'); return }
    setBusy(true); setError('')
    if (!client) {
      demo?.setCashSessions(rows => rows.map(row => row.id === current.id ? { ...row, closed_at: new Date().toISOString(), closing_amount: counted, notes: notes || null } : row))
      setMessage(`Caja de demo cerrada. Diferencia conciliada: ${money.format(counted - expected)}.`)
      setShowClose(false)
    } else {
      const { data, error: saveError } = await client.rpc('close_cash_session', { p_branch_id: membership.branchId, p_session_id: current.id, p_counted: counted, p_notes: notes || null })
      if (saveError) setError(saveError.message); else { const result = Array.isArray(data) ? data[0] as { difference: number } | undefined : undefined; setMessage(`Caja cerrada. Diferencia conciliada: ${money.format(Number(result?.difference ?? counted - expected))}.`); setShowClose(false) }
    }
    setBusy(false); await reload()
  }

  if (!admin) return <Forbidden />
  return <div className="business-module">
    <Header eyebrow="DINERO DEL LOCAL" title="Caja" description="Abre el turno con el fondo inicial y compara lo esperado con el efectivo contado al cierre." action={current ? <button className="button button-dark" onClick={() => setShowClose(true)}>Cerrar caja</button> : <button className="button button-dark" onClick={() => setShowOpen(true)}><Plus size={16}/>Abrir caja</button>} />
    <Notice error={error} message={message} onClose={() => { setError(''); setMessage('') }}/>
    <section className="stats-grid module-stats">
      <article className="stat-card"><span>Estado del turno</span><strong>{loading ? '…' : current ? 'Abierto' : 'Cerrado'}</strong><small>{current ? `Desde ${formatDateTime(current.opened_at)}` : 'Abre caja para iniciar'}</small></article>
      <article className="stat-card"><span>Fondo inicial</span><strong>{money.format(Number(current?.opening_amount ?? 0))}</strong><small>Registrado al abrir</small></article>
      <article className="stat-card"><span>Efectivo esperado</span><strong>{money.format(expected)}</strong><small>Fondo + ventas en efectivo − gastos en efectivo</small></article>
      <article className="stat-card"><span>Transferencias</span><strong>{money.format(transferIn)}</strong><small>Ingresos fuera de efectivo</small></article>
    </section>
    <section className="panel-card data-panel"><div className="panel-heading table-panel-heading"><div><h2>{current ? 'Movimientos del turno abierto' : 'Últimos cierres'}</h2><p>Los pagos de ventas y los gastos en efectivo se suman desde sus registros.</p></div><Wallet size={18}/></div>
      {current ? <div className="table-scroll"><table><thead><tr><th>Hora</th><th>Movimiento</th><th>Tipo</th><th>Valor</th></tr></thead><tbody>
        {payments.map((item, index) => <tr key={`p-${index}`}><td>{formatDateTime(item.created_at)}</td><td>Pago de venta</td><td>{paymentNames[item.method] ?? item.method}</td><td className="table-amount">+{money.format(Number(item.amount))}</td></tr>)}
        {expenses.map((item, index) => <tr key={`e-${index}`}><td>{formatDateTime(item.spent_at)}</td><td>{item.description}</td><td>Egreso en efectivo</td><td className="table-amount">−{money.format(Number(item.amount))}</td></tr>)}
        {!loading && payments.length + expenses.length === 0 && <tr><td colSpan={4} className="no-results">Aún no hay movimientos en este turno.</td></tr>}
      </tbody></table></div> : <div className="table-scroll"><table><thead><tr><th>Apertura</th><th>Cierre</th><th>Fondo</th><th>Contado</th><th>Notas</th></tr></thead><tbody>{sessions.filter(item => item.closed_at).map(item => <tr key={item.id}><td>{formatDateTime(item.opened_at)}</td><td>{item.closed_at ? formatDateTime(item.closed_at) : '—'}</td><td>{money.format(Number(item.opening_amount))}</td><td>{item.closing_amount == null ? '—' : money.format(Number(item.closing_amount))}</td><td>{item.notes || '—'}</td></tr>)}{!loading && sessions.filter(item=>item.closed_at).length===0&&<tr><td colSpan={5} className="no-results">Todavía no hay cierres de caja.</td></tr>}</tbody></table></div>}
    </section>
    <p className="module-footnote">Las transferencias no forman parte del efectivo esperado. Registra los gastos desde la sección Gastos para mantener el cierre conciliado.</p>
    {showOpen&&<div className="modal-backdrop"><form className="modal-card" onSubmit={openSession}><div className="modal-head"><div><div className="eyebrow">INICIO DE TURNO</div><h2>Abrir caja</h2><p>Cuenta el dinero físico con el que empieza el turno.</p></div><button type="button" className="icon-button" onClick={()=>setShowOpen(false)} aria-label="Cerrar"><X size={18}/></button></div><label className="modal-field">Fondo inicial (USD)<input name="opening" type="number" min="0" step="0.01" defaultValue="0" required/></label>{error&&<div className="form-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button button-light" onClick={()=>setShowOpen(false)}>Cancelar</button><button className="button button-dark" disabled={busy}>{busy?'Abriendo…':'Abrir turno'}</button></div></form></div>}
    {showClose&&<div className="modal-backdrop"><form className="modal-card" onSubmit={closeSession}><div className="modal-head"><div><div className="eyebrow">CIERRE DE TURNO</div><h2>Contar efectivo</h2><p>Saldo esperado: {money.format(expected)}. Diferencia: contado menos esperado.</p></div><button type="button" className="icon-button" onClick={()=>setShowClose(false)} aria-label="Cerrar"><X size={18}/></button></div><label className="modal-field">Efectivo contado (USD)<input name="counted" type="number" min="0" step="0.01" defaultValue={expected.toFixed(2)} required/></label><label className="modal-field">Notas del cierre<textarea name="notes" rows={3} placeholder="Explica diferencias o novedades"/></label>{error&&<div className="form-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button button-light" onClick={()=>setShowClose(false)}>Cancelar</button><button className="button button-dark" disabled={busy}>{busy?'Cerrando…':'Guardar cierre'}</button></div></form></div>}
  </div>
}

type Expense = { id: string; category: string; description: string; amount: number; spent_at: string; payment_method: string | null }
export function ExpensesPage() {
  const { client, membership } = useAuth()
  const demo = useDemoStore()
  const timeZone=membership?.timezone??'America/Guayaquil'
  const [rows, setRows] = useState<Expense[]>([]); const [loading, setLoading] = useState(true); const [modal, setModal] = useState(false); const [spentAtDefault, setSpentAtDefault] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [message, setMessage] = useState('')
  const admin = membership?.role === 'admin'
  const reload = useCallback(async () => { if (!membership) { setLoading(false); return }; if (!client) { setRows(demo?.expenses ?? []); setLoading(false); return }; setLoading(true); const { data, error: loadError } = await loadAllRows<Expense>((from,to)=>client.from('expenses').select('id,category,description,amount,spent_at,payment_method').eq('branch_id', membership.branchId).order('spent_at', { ascending: false }).order('id',{ascending:false}).range(from,to)); if (loadError) setError(loadError.message); setRows(data ?? []); setLoading(false) }, [client, demo?.expenses, membership])
  useEffect(() => { void reload() }, [reload])
  const currentMonth=yearMonthInTimeZone(new Date(),timeZone)
  const monthTotal = rows.filter(row => yearMonthInTimeZone(new Date(row.spent_at),timeZone) === currentMonth).reduce((sum, row) => sum + Number(row.amount), 0)
  function openExpenseModal() { setSpentAtDefault(dateTimeInputInTimeZone(new Date(),timeZone)); setModal(true) }
  async function save(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (!membership) return; const form = new FormData(event.currentTarget); const description = String(form.get('description') ?? '').trim(); const amount = Number(form.get('amount')); const spentAtInput = String(form.get('spent_at') ?? ''); if (!description || !Number.isFinite(amount) || amount <= 0) { setError('Escribe un detalle y un monto mayor que cero.'); return }; setBusy(true); setError(''); const spentAt = spentAtInput === spentAtDefault ? new Date().toISOString() : parseDateTimeInputInTimeZone(spentAtInput,timeZone).toISOString(); const values = { category: String(form.get('category')), description, amount, payment_method: String(form.get('method')), spent_at: spentAt }; if (!client) { demo?.setExpenses(rows => [{ id: `demo-expense-${Date.now()}`, ...values }, ...rows]); setMessage('Gasto guardado en la demo. Puedes verlo en Caja y Reportes.'); setModal(false) } else { const { error: saveError } = await client.from('expenses').insert({ branch_id: membership.branchId, ...values }); if (saveError) setError(saveError.message); else { setMessage('Gasto guardado y agregado a los reportes.'); setModal(false) } }; setBusy(false); await reload() }
  if (!admin) return <Forbidden />
  return <div className="business-module"><Header eyebrow="SALIDAS DEL NEGOCIO" title="Gastos" description="Registra cada egreso con su categoría, fecha y forma de pago; así podrás comparar costos e ingresos." action={<button className="button button-dark" onClick={openExpenseModal}><Plus size={16}/>Registrar gasto</button>}/><Notice error={error} message={message} onClose={() => {setError('');setMessage('')}}/>
    <section className="stats-grid module-stats"><article className="stat-card"><span>Gastos del mes</span><strong>{money.format(monthTotal)}</strong><small>Según la fecha del gasto</small></article><article className="stat-card"><span>Registros</span><strong>{rows.length}</strong><small>Historial completo de la sucursal</small></article><article className="stat-card"><span>En efectivo</span><strong>{money.format(rows.filter(row=>row.payment_method==='cash').reduce((sum,row)=>sum+Number(row.amount),0))}</strong><small>Se descuenta del cierre de caja</small></article></section>
    <section className="panel-card data-panel"><div className="panel-heading table-panel-heading"><div><h2>Gastos recientes</h2><p>Este registro alimenta los reportes financieros y la conciliación de caja.</p></div><Receipt size={18}/></div><div className="table-scroll"><table><thead><tr><th>Fecha</th><th>Categoría y detalle</th><th>Pago</th><th>Monto</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td>{formatInTimeZone(new Date(row.spent_at),{dateStyle:'short',timeStyle:'short'},timeZone)}</td><td><b className="table-primary">{row.category}</b><small className="table-secondary">{row.description}</small></td><td>{paymentNames[row.payment_method ?? ''] ?? 'Sin especificar'}</td><td className="table-amount">{money.format(Number(row.amount))}</td></tr>)}{loading&&<tr><td colSpan={4} className="no-results">Cargando gastos…</td></tr>}{!loading&&!rows.length&&<tr><td colSpan={4} className="no-results">Aún no hay gastos. Registra el primero para empezar tu control.</td></tr>}</tbody></table></div></section>
    {modal&&<div className="modal-backdrop"><form className="modal-card" onSubmit={save}><div className="modal-head"><div><div className="eyebrow">NUEVO EGRESO</div><h2>Registrar gasto</h2><p>Los gastos pagados en efectivo afectan el saldo de caja.</p></div><button type="button" className="icon-button" onClick={()=>setModal(false)} aria-label="Cerrar"><X size={18}/></button></div><label className="modal-field">Detalle<input name="description" required placeholder="Ej. Compra de toallas"/></label><div className="field-pair"><label className="modal-field">Categoría<select name="category" defaultValue="Insumos">{categories.map(item=><option key={item}>{item}</option>)}</select></label><label className="modal-field">Monto (USD)<input name="amount" type="number" min="0.01" step="0.01" required/></label></div><div className="field-pair"><label className="modal-field">Forma de pago<select name="method" defaultValue="cash"><option value="cash">Efectivo</option><option value="transfer">Transferencia</option></select></label><label className="modal-field">Fecha y hora<input name="spent_at" type="datetime-local" defaultValue={spentAtDefault} required/></label></div>{error&&<div className="form-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button button-light" onClick={()=>setModal(false)}>Cancelar</button><button className="button button-dark" disabled={busy}>{busy?'Guardando…':'Guardar gasto'}</button></div></form></div>}
  </div>
}

type Space = { id: string; name: string; monthly_rent: number; is_active: boolean }
type Tenant = { id: string; space_id: string; full_name: string; phone: string | null; is_active: boolean }
type Charge = { id: string; tenant_id: string; period: string; amount: number; due_date: string; status: string }
type RentPayment = { charge_id: string; amount: number; paid_at?: string; method?: string }
export function RentalsPage() {
  const { client, membership } = useAuth()
  const demo = useDemoStore()
  const timeZone=membership?.timezone??'America/Guayaquil'
  const [spaces,setSpaces]=useState<Space[]>([]); const [tenants,setTenants]=useState<Tenant[]>([]); const [charges,setCharges]=useState<Charge[]>([]); const [payments,setPayments]=useState<RentPayment[]>([]); const [loading,setLoading]=useState(true); const [modal,setModal]=useState<'space'|'tenant'|'charge'|'pay'|null>(null); const [target,setTarget]=useState<Charge|null>(null); const [chargeDraft,setChargeDraft]=useState({tenantId:'',amount:''}); const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [message,setMessage]=useState('')
  const admin=membership?.role==='admin'
  const reload=useCallback(async()=>{if(!membership){setLoading(false);return};if(!client){setSpaces(demo?.spaces??[]);setTenants(demo?.tenants??[]);setCharges(demo?.charges??[]);setPayments(demo?.rentPayments??[]);setLoading(false);return};setLoading(true);const [s,t,c,p]=await Promise.all([loadAllRows<Space>((from,to)=>client.from('rental_spaces').select('id,name,monthly_rent,is_active').eq('branch_id',membership.branchId).order('name').order('id').range(from,to)),loadAllRows<Tenant>((from,to)=>client.from('tenants').select('id,space_id,full_name,phone,is_active').eq('branch_id',membership.branchId).order('full_name').order('id').range(from,to)),loadAllRows<Charge>((from,to)=>client.from('rent_charges').select('id,tenant_id,period,amount,due_date,status').eq('branch_id',membership.branchId).neq('status','voided').order('due_date',{ascending:false}).order('id',{ascending:false}).range(from,to)),loadAllRows<RentPayment>((from,to)=>client.from('rent_payments').select('charge_id,amount').eq('branch_id',membership.branchId).order('id').range(from,to))]);const err=s.error||t.error||c.error||p.error;if(err)setError(err.message);setSpaces(s.data??[]);setTenants(t.data??[]);setCharges(c.data??[]);setPayments(p.data??[]);setLoading(false)},[client,demo?.charges,demo?.rentPayments,demo?.spaces,demo?.tenants,membership])
  useEffect(()=>{void reload()},[reload])
  const paid=(chargeId:string)=>payments.filter(item=>item.charge_id===chargeId).reduce((sum,item)=>sum+Number(item.amount),0)
  const activeSpaces=spaces.filter(item=>item.is_active); const activeTenants=tenants.filter(item=>item.is_active)
  const todayDate=dateKeyInTimeZone(new Date(),timeZone)
  const overdue=charges.filter(item=>item.status!=='paid'&&item.due_date<todayDate)
  const monthParts=partsInTimeZone(new Date(),timeZone)
  const monthChoices=Array.from({length:12},(_,i)=>{const date=new Date(Date.UTC(monthParts.year,monthParts.month-1-i,1));const value=`${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}`;return{value,label:formatInTimeZone(monthStartFromKeyInTimeZone(value,timeZone),{month:'long',year:'numeric'},timeZone)}})
  function startCharge(){const tenant=activeTenants[0];setChargeDraft({tenantId:tenant?.id??'',amount:String(activeSpaces.find(space=>space.id===tenant?.space_id)?.monthly_rent??'')});setModal('charge')}
  async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!membership)return;const form=new FormData(event.currentTarget);setBusy(true);setError('');let result:{error:{message:string}|null}={error:null}
    if(!client){
      const id=(kind:string)=>`demo-${kind}-${Date.now()}`
      if(modal==='space'){const name=String(form.get('name')).trim();const monthly_rent=Number(form.get('rent'));if(!name||!Number.isFinite(monthly_rent)||monthly_rent<0)result.error={message:'Escribe un nombre y una renta válida.'};else demo?.setSpaces(rows=>[{id:id('space'),name,monthly_rent,is_active:true},...rows])}
      if(modal==='tenant'){const space_id=String(form.get('space'));const full_name=String(form.get('name')).trim();if(!full_name||!vacantSpaces.some(space=>space.id===space_id))result.error={message:'Elige un espacio disponible e ingresa el nombre del arrendatario.'};else demo?.setTenants(rows=>[{id:id('tenant'),space_id,full_name,phone:String(form.get('phone')||'').trim()||null,is_active:true},...rows])}
      if(modal==='charge'){const tenant_id=String(form.get('tenant'));const period=`${String(form.get('period'))}-01`;const amount=Number(form.get('amount'));const due_date=String(form.get('due_date'));if(!activeTenants.some(tenant=>tenant.id===tenant_id)||!Number.isFinite(amount)||amount<=0||!due_date)result.error={message:'Revisa el arrendatario, el monto y la fecha límite.'};else if(charges.some(charge=>charge.tenant_id===tenant_id&&charge.period===period))result.error={message:'Ya existe un cobro para ese arrendatario y período.'};else demo?.setCharges(rows=>[{id:id('charge'),tenant_id,period,amount,due_date,status:'pending'},...rows])}
      if(modal==='pay'&&target){const amount=Number(form.get('amount'));const method=String(form.get('method'));const balance=Math.max(0,Number(target.amount)-paid(target.id));if(!Number.isFinite(amount)||amount<=0||amount>balance)result.error={message:'El pago debe ser mayor que cero y no puede superar el saldo pendiente.'};else{demo?.setRentPayments(rows=>[{id:id('rent-payment'),charge_id:target.id,amount,paid_at:new Date().toISOString(),method},...rows]);const nextPaid=paid(target.id)+amount;demo?.setCharges(rows=>rows.map(charge=>charge.id===target.id?{...charge,status:nextPaid>=Number(charge.amount)?'paid':'pending'}:charge))}}
    }else{
      if(modal==='space'){result=await client.from('rental_spaces').insert({branch_id:membership.branchId,name:String(form.get('name')).trim(),monthly_rent:Number(form.get('rent'))})}
      if(modal==='tenant'){result=await client.from('tenants').insert({branch_id:membership.branchId,space_id:String(form.get('space')),full_name:String(form.get('name')).trim(),phone:String(form.get('phone')||'').trim()||null,start_date:String(form.get('start_date'))})}
      if(modal==='charge'){result=await client.from('rent_charges').insert({branch_id:membership.branchId,tenant_id:String(form.get('tenant')),period:`${String(form.get('period'))}-01`,amount:Number(form.get('amount')),due_date:String(form.get('due_date'))})}
      if(modal==='pay'&&target){const amount=Number(form.get('amount'));const {error:payError}=await client.rpc('record_rent_payment',{p_branch_id:membership.branchId,p_charge_id:target.id,p_amount:amount,p_method:String(form.get('method'))});result={error:payError}}
    }
    if(result.error)setError(result.error.message);else{setMessage(!client?'Cambio guardado en la demo; no modifica Supabase.':modal==='pay'?'Pago de arriendo registrado.':'Cambios guardados.');setModal(null);setTarget(null)}setBusy(false);await reload()
  }
  async function toggleSpace(space:Space){if(!membership)return;if(!client)demo?.setSpaces(rows=>rows.map(item=>item.id===space.id?{...item,is_active:!item.is_active}:item));else{const {error:saveError}=await client.from('rental_spaces').update({is_active:!space.is_active}).eq('id',space.id).eq('branch_id',membership.branchId);if(saveError)setError(saveError.message)}if(!error)setMessage(!client?(space.is_active?'Espacio desactivado en la demo.':'Espacio reactivado en la demo.'):space.is_active?'Espacio desactivado.':'Espacio disponible nuevamente.');await reload()}
  async function endTenancy(tenant:Tenant){if(!membership)return;if(!client)demo?.setTenants(rows=>rows.map(item=>item.id===tenant.id?{...item,is_active:false}:item));else{const {error:saveError}=await client.from('tenants').update({is_active:false,end_date:todayDate}).eq('id',tenant.id).eq('branch_id',membership.branchId);if(saveError)setError(saveError.message);else setMessage('Arriendo finalizado. El espacio queda disponible y el historial se conserva.')}if(!client)setMessage('Arriendo finalizado en la demo. El espacio queda disponible.');await reload()}
  if(!admin)return <Forbidden />
  const vacantSpaces=activeSpaces.filter(item=>!activeTenants.some(t=>t.space_id===item.id))
  return <div className="business-module"><Header eyebrow="ESPACIOS Y COBROS" title="Arriendos" description="Administra los espacios que alquilas, sus ocupantes y los pagos de cada mes." action={<div className="service-actions"><button className="button button-light" onClick={()=>setModal('tenant')} disabled={!vacantSpaces.length}>Nuevo arrendatario</button><button className="button button-dark" onClick={()=>setModal('space')}><Plus size={16}/>Nuevo espacio</button></div>}/><Notice error={error} message={message} onClose={()=>{setError('');setMessage('')}}/>
    <section className="stats-grid module-stats"><article className="stat-card"><span>Espacios activos</span><strong>{activeSpaces.length}</strong><small>{spaces.length-activeSpaces.length} inactivos</small></article><article className="stat-card"><span>Ocupados</span><strong>{activeTenants.length}</strong><small>Arrendatarios activos</small></article><article className="stat-card"><span>Cobros vencidos</span><strong>{overdue.length}</strong><small>Revisa y registra los pagos pendientes</small></article></section>
    <section className="panel-card data-panel"><div className="panel-heading table-panel-heading"><div><h2>Espacios y arrendatarios</h2><p>El espacio conserva su historial aunque cambie de ocupante.</p></div><Building2 size={18}/></div><div className="table-scroll"><table><thead><tr><th>Espacio</th><th>Arrendatario</th><th>Renta mensual</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{spaces.map(space=>{const tenant=activeTenants.find(item=>item.space_id===space.id);return <tr key={space.id}><td><b className="table-primary">{space.name}</b></td><td>{tenant?.full_name??'Disponible'}{tenant?.phone&&<small className="table-secondary">{tenant.phone}</small>}</td><td>{money.format(Number(space.monthly_rent))}</td><td><span className={`status-tag ${!space.is_active?'agotado':tenant?'disponible':'pendiente'}`}>{!space.is_active?'Inactivo':tenant?'Ocupado':'Disponible'}</span></td><td><div className="service-actions">{tenant&&<button className="row-action" onClick={()=>void endTenancy(tenant)}>Finalizar arriendo</button>}<button className="row-action" onClick={()=>void toggleSpace(space)}>{space.is_active?'Desactivar espacio':'Reactivar espacio'}</button></div></td></tr>})}{!loading&&spaces.length===0&&<tr><td colSpan={5} className="no-results">Crea un espacio para empezar a controlar arriendos.</td></tr>}{loading&&<tr><td colSpan={5} className="no-results">Cargando espacios…</td></tr>}</tbody></table></div></section>
    <section className="panel-card data-panel"><div className="panel-heading table-panel-heading"><div><h2>Cobros mensuales</h2><p>Registra pagos totales o parciales; el estado se actualiza al cubrir el monto.</p></div><KeyRound size={18}/></div><div className="table-tools"><button className="button button-light" onClick={startCharge} disabled={!activeTenants.length}>Crear cobro del mes</button></div><div className="table-scroll"><table><thead><tr><th>Vencimiento</th><th>Arrendatario</th><th>Período</th><th>Monto</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{charges.map(charge=>{const tenant=tenants.find(item=>item.id===charge.tenant_id);const remaining=Math.max(0,Number(charge.amount)-paid(charge.id));const late=charge.status!=='paid'&&charge.due_date<todayDate;return <tr key={charge.id}><td>{formatInTimeZone(new Date(`${charge.due_date}T12:00:00Z`),{dateStyle:'medium'},timeZone)}</td><td>{tenant?.full_name??'Arrendatario'}</td><td>{formatInTimeZone(new Date(`${charge.period}T12:00:00Z`),{month:'long',year:'numeric'},timeZone)}</td><td>{money.format(Number(charge.amount))}<small className="table-secondary">Pagado {money.format(paid(charge.id))}</small></td><td><span className={`status-tag ${charge.status==='paid'?'disponible':late?'agotado':'pendiente'}`}>{charge.status==='paid'?'Pagado':late?'Vencido':'Pendiente'}</span></td><td>{remaining>0&&<button className="row-action" onClick={()=>{setTarget(charge);setModal('pay')}}>Registrar pago</button>}</td></tr>})}{!loading&&!charges.length&&<tr><td colSpan={6} className="no-results">Aún no hay cobros. Crea el cobro mensual del arrendatario.</td></tr>}</tbody></table></div></section>
    {modal&&<div className="modal-backdrop"><form className="modal-card" onSubmit={save}><div className="modal-head"><div><div className="eyebrow">ARRENDAMIENTOS</div><h2>{modal==='space'?'Nuevo espacio':modal==='tenant'?'Nuevo arrendatario':modal==='charge'?'Crear cobro':'Registrar pago'}</h2><p>{modal==='pay'&&target?`Saldo pendiente: ${money.format(Math.max(0,Number(target.amount)-paid(target.id)))}`:client?'Los cambios quedan guardados en la sucursal actual.':'Los cambios quedan solo en esta demo y no modifican Supabase.'}</p></div><button type="button" className="icon-button" onClick={()=>{setModal(null);setTarget(null)}} aria-label="Cerrar"><X size={18}/></button></div>
      {modal==='space'&&<><label className="modal-field">Nombre del espacio<input name="name" required placeholder="Ej. Cabina de uñas"/></label><label className="modal-field">Renta mensual (USD)<input name="rent" type="number" min="0" step="0.01" required/></label></>}
      {modal==='tenant'&&<><label className="modal-field">Nombre completo<input name="name" required/></label><div className="field-pair"><label className="modal-field">Espacio<select name="space" required>{vacantSpaces.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label className="modal-field">Teléfono<input name="phone" type="tel"/></label></div><label className="modal-field">Inicio del arriendo<input name="start_date" type="date" defaultValue={todayDate} required/></label></>}
      {modal==='charge'&&<><label className="modal-field">Arrendatario<select name="tenant" value={chargeDraft.tenantId} required onChange={event=>{const tenant=activeTenants.find(item=>item.id===event.target.value);setChargeDraft({tenantId:event.target.value,amount:String(activeSpaces.find(space=>space.id===tenant?.space_id)?.monthly_rent??'')})}}>{activeTenants.map(item=><option value={item.id} key={item.id}>{item.full_name} · {money.format(Number(activeSpaces.find(s=>s.id===item.space_id)?.monthly_rent??0))}</option>)}</select></label><div className="field-pair"><label className="modal-field">Mes<select name="period" defaultValue={yearMonthInTimeZone(new Date(),timeZone)}>{monthChoices.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label><label className="modal-field">Monto (USD)<input name="amount" type="number" min="0" step="0.01" value={chargeDraft.amount} onChange={event=>setChargeDraft(current=>({...current,amount:event.target.value}))} required/></label></div><label className="modal-field">Fecha límite<input name="due_date" type="date" defaultValue={todayDate} required/></label></>}
      {modal==='pay'&&target&&<><label className="modal-field">Monto recibido (USD)<input name="amount" type="number" min="0.01" max={Math.max(0,Number(target.amount)-paid(target.id))} step="0.01" defaultValue={Math.max(0,Number(target.amount)-paid(target.id)).toFixed(2)} required/></label><label className="modal-field">Forma de pago<select name="method"><option value="cash">Efectivo</option><option value="transfer">Transferencia</option></select></label></>}
      {error&&<div className="form-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button button-light" onClick={()=>setModal(null)}>Cancelar</button><button className="button button-dark" disabled={busy}>{busy?'Guardando…':'Guardar'}</button></div></form></div>}
  </div>
}

type ReportSale = { id: string; total_amount: number; created_at: string; status: string }
type ReportExpense = { category: string; amount: number; spent_at: string }
type ReportRent = { amount: number; paid_at: string }
export function ReportsPage() {
  const {client,membership}=useAuth();const demo=useDemoStore();const timeZone=membership?.timezone??'America/Guayaquil';const [month,setMonth]=useState(()=>yearMonthInTimeZone(new Date(),membership?.timezone));const [sales,setSales]=useState<ReportSale[]>([]);const [expenses,setExpenses]=useState<ReportExpense[]>([]);const [rent,setRent]=useState<ReportRent[]>([]);const [previous,setPrevious]=useState({revenue:0,expenses:0,rent:0});const [appointmentCounts,setAppointmentCounts]=useState({completed:0,noShow:0,cancelled:0});const [loading,setLoading]=useState(true);const [error,setError]=useState('');const admin=membership?.role==='admin'
  useEffect(()=>{if(!membership||!/^\d{4}-\d{2}$/.test(month)){setLoading(false);return};if(!client){setError('');setSales((demo?.sales??[]).map(item=>({id:item.id,total_amount:item.total,created_at:item.createdAt??new Date().toISOString(),status:'completed'})).filter(item=>yearMonthInTimeZone(new Date(item.created_at),timeZone)===month));setExpenses((demo?.expenses??[]).filter(item=>yearMonthInTimeZone(new Date(item.spent_at),timeZone)===month));setRent((demo?.rentPayments??[]).filter(item=>yearMonthInTimeZone(new Date(item.paid_at),timeZone)===month));setPrevious({revenue:0,expenses:0,rent:0});setAppointmentCounts({completed:0,noShow:0,cancelled:0});setLoading(false);return};let live=true;setLoading(true);const start=monthStartFromKeyInTimeZone(month,timeZone);const end=startOfMonthInTimeZone(start,timeZone,1);const previousStart=startOfMonthInTimeZone(start,timeZone,-1);void Promise.all([
    loadAllRows<ReportSale>((from,to)=>client.from('sales').select('id,total_amount,created_at,status').eq('branch_id',membership.branchId).gte('created_at',start.toISOString()).lt('created_at',end.toISOString()).order('created_at').order('id').range(from,to)),
    loadAllRows<ReportExpense>((from,to)=>client.from('expenses').select('category,amount,spent_at').eq('branch_id',membership.branchId).gte('spent_at',start.toISOString()).lt('spent_at',end.toISOString()).order('spent_at').order('id').range(from,to)),
    loadAllRows<ReportRent>((from,to)=>client.from('rent_payments').select('amount,paid_at').eq('branch_id',membership.branchId).gte('paid_at',start.toISOString()).lt('paid_at',end.toISOString()).order('paid_at').order('id').range(from,to)),
    loadAllRows<{status:string}>((from,to)=>client.from('appointments').select('status').eq('branch_id',membership.branchId).gte('starts_at',start.toISOString()).lt('starts_at',end.toISOString()).order('starts_at').order('id').range(from,to)),
    loadAllRows<{total_amount:number;status:string}>((from,to)=>client.from('sales').select('total_amount,status').eq('branch_id',membership.branchId).gte('created_at',previousStart.toISOString()).lt('created_at',start.toISOString()).order('created_at').order('id').range(from,to)),
    loadAllRows<{amount:number}>((from,to)=>client.from('expenses').select('amount').eq('branch_id',membership.branchId).gte('spent_at',previousStart.toISOString()).lt('spent_at',start.toISOString()).order('spent_at').order('id').range(from,to)),
    loadAllRows<{amount:number}>((from,to)=>client.from('rent_payments').select('amount').eq('branch_id',membership.branchId).gte('paid_at',previousStart.toISOString()).lt('paid_at',start.toISOString()).order('paid_at').order('id').range(from,to)),
  ]).then(([s,e,r,a,ps,pe,pr])=>{if(!live)return;const err=s.error||e.error||r.error||a.error||ps.error||pe.error||pr.error;if(err)setError(err.message);setSales(s.data??[]);setExpenses(e.data??[]);setRent(r.data??[]);setPrevious({revenue:(ps.data??[]).filter(item=>item.status==='completed').reduce((sum,item)=>sum+Number(item.total_amount),0),expenses:(pe.data??[]).reduce((sum,item)=>sum+Number(item.amount),0),rent:(pr.data??[]).reduce((sum,item)=>sum+Number(item.amount),0)});const rows=a.data??[];setAppointmentCounts({completed:rows.filter(row=>row.status==='completed').length,noShow:rows.filter(row=>row.status==='no_show').length,cancelled:rows.filter(row=>row.status==='cancelled').length});setLoading(false)});return()=>{live=false}},[client,demo?.expenses,demo?.rentPayments,demo?.sales,membership,month,timeZone])
  const completedSales=sales.filter(item=>item.status==='completed');const revenue=completedSales.reduce((sum,item)=>sum+Number(item.total_amount),0);const expensesTotal=expenses.reduce((sum,item)=>sum+Number(item.amount),0);const rentTotal=rent.reduce((sum,item)=>sum+Number(item.amount),0);const net=revenue+rentTotal-expensesTotal
  const categoryTotals=useMemo(()=>Object.entries(expenses.reduce<Record<string,number>>((result,row)=>{result[row.category]=(result[row.category]??0)+Number(row.amount);return result},{})).sort((a,b)=>b[1]-a[1]),[expenses])
  if(!admin)return <Forbidden />
  const compare=(value:number,prior:number,label:string)=>{if(prior===0)return `${label}: sin base de comparación`;const difference=((value-prior)/Math.abs(prior))*100;return `${difference>=0?'+':''}${difference.toFixed(1)}% frente al mes anterior`}
  return <div className="business-module"><Header eyebrow="RESULTADOS DEL NEGOCIO" title="Reportes" description="Consulta ingresos, gastos y arriendos del mes seleccionado. Los montos se calculan desde ventas y pagos guardados." action={<label className="filter-select">Mes <input type="month" value={month} onChange={event=>setMonth(event.target.value)}/></label>}/><Notice error={error} onClose={()=>setError('')}/>
    <section className="stats-grid module-stats"><article className="stat-card"><span>Ventas completadas</span><strong>{loading?'…':money.format(revenue)}</strong><small>{compare(revenue,previous.revenue,`${completedSales.length} ventas`)}</small></article><article className="stat-card"><span>Gastos</span><strong>{loading?'…':money.format(expensesTotal)}</strong><small>{compare(expensesTotal,previous.expenses,`${expenses.length} registros`)}</small></article><article className="stat-card"><span>Arriendos cobrados</span><strong>{loading?'…':money.format(rentTotal)}</strong><small>{compare(rentTotal,previous.rent,'Pagos recibidos')}</small></article><article className="stat-card"><span>Resultado operativo</span><strong>{loading?'…':money.format(net)}</strong><small>{compare(net,previous.revenue+previous.rent-previous.expenses,'Ventas + arriendos − gastos')}</small></article></section>
    <section className="dashboard-grid"><article className="panel-card data-panel"><div className="panel-heading"><div><h2>Gastos por categoría</h2><p>Distribución de egresos del período</p></div><FileBarChart size={18}/></div>{categoryTotals.length?categoryTotals.map(([name,total])=><div className="service-line" key={name}><span><b>{name}</b><small>{expenses.filter(item=>item.category===name).length} registros</small></span><strong>{money.format(total)}</strong></div>):<div className="empty-state"><b>Sin gastos en este mes</b><span>Los gastos registrados aparecerán aquí.</span></div>}</article><article className="panel-card data-panel"><div className="panel-heading"><div><h2>Actividad de agenda</h2><p>Citas que comienzan dentro del período</p></div><CalendarDays size={18}/></div><div className="service-line"><span><b>Atendidas</b></span><strong>{appointmentCounts.completed}</strong></div><div className="service-line"><span><b>No asistieron</b></span><strong>{appointmentCounts.noShow}</strong></div><div className="service-line"><span><b>Canceladas</b></span><strong>{appointmentCounts.cancelled}</strong></div></article></section>
    <section className="panel-card data-panel"><div className="panel-heading table-panel-heading"><div><h2>Ventas del período</h2><p>Los reportes excluyen ventas anuladas.</p></div><ArrowUpRight size={18}/></div><div className="table-scroll"><table><thead><tr><th>Fecha</th><th>Venta</th><th>Estado</th><th>Total</th></tr></thead><tbody>{sales.map(sale=><tr key={sale.id}><td>{formatInTimeZone(new Date(sale.created_at),{dateStyle:'short',timeStyle:'short'},timeZone)}</td><td>Venta</td><td>{sale.status==='completed'?'Completada':'Anulada'}</td><td className="table-amount">{money.format(Number(sale.total_amount))}</td></tr>)}{!loading&&!sales.length&&<tr><td colSpan={4} className="no-results">No hay ventas en el período.</td></tr>}{loading&&<tr><td colSpan={4} className="no-results">Calculando reporte…</td></tr>}</tbody></table></div></section>
    <p className="module-footnote">El resultado operativo no incluye nómina, impuestos ni el valor de inventario, porque aún no se registran como gastos en el sistema.</p>
  </div>
}

type Branch = { id: string; name: string; address: string | null; phone: string | null; timezone: string; currency: string }
export function SettingsPage() {
  const {client,membership}=useAuth();const demo=useDemoStore();const [branch,setBranch]=useState<Branch|null>(null);const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [message,setMessage]=useState('');const admin=membership?.role==='admin'
  useEffect(()=>{if(!membership){setLoading(false);return};if(!client){setBranch(demo?.branch??null);setLoading(false);return};void client.from('branches').select('id,name,address,phone,timezone,currency').eq('id',membership.branchId).single().then(({data,error:loadError})=>{if(loadError)setError(loadError.message);setBranch(data as Branch|null);setLoading(false)})},[client,demo?.branch,membership])
  async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!membership)return;const form=new FormData(event.currentTarget);const values={name:String(form.get('name')).trim(),address:String(form.get('address')).trim()||null,phone:String(form.get('phone')).trim()||null,timezone:String(form.get('timezone')),currency:'USD'};if(!values.name){setError('El nombre del local es obligatorio.');return};setBusy(true);setError('');if(!client){const next={...values,id:membership.branchId};demo?.setBranch(next);setBranch(next);setMessage('Configuración guardada en la demo; no modifica Supabase.')}else{const {error:saveError}=await client.from('branches').update(values).eq('id',membership.branchId);if(saveError)setError(saveError.message);else{setBranch(current=>current?{...current,...values}:current);setMessage('Datos de la sucursal guardados.')}};setBusy(false)}
  if(!admin)return <Forbidden />
  return <div className="business-module"><Header eyebrow="DATOS DEL LOCAL" title="Configuración" description="Actualiza la información que identifica a tu sucursal. Los servicios y el equipo se administran en sus propias secciones."/><Notice error={error} message={message} onClose={()=>{setError('');setMessage('')}}/>
    <section className="settings-grid"><form className="panel-card settings-card" onSubmit={save}><div className="module-icon"><Building2 size={20}/></div><h2>Información de la sucursal</h2><p>{client?'Estos datos corresponden a la sucursal activa y se guardan en la base de datos.':'Prueba los cambios con datos locales; no se modifica Supabase.'}</p>{loading?<p>Cargando configuración…</p>:<><label className="modal-field">Nombre del local<input name="name" defaultValue={branch?.name??''} required/></label><label className="modal-field">Dirección<input name="address" defaultValue={branch?.address??''} placeholder="Dirección del local"/></label><div className="field-pair"><label className="modal-field">Teléfono<input name="phone" type="tel" defaultValue={branch?.phone??''} placeholder="Teléfono de contacto"/></label><label className="modal-field">Zona horaria<select name="timezone" defaultValue={branch?.timezone??'America/Guayaquil'}><option value="America/Guayaquil">Ecuador · America/Guayaquil</option><option value="America/Bogota">Colombia · America/Bogota</option><option value="America/Lima">Perú · America/Lima</option></select></label></div><div className="field-pair"><label className="modal-field">Moneda<input value="USD · Dólar estadounidense" readOnly/></label><label className="modal-field">Sucursal ID<input value={branch?.id??''} readOnly/></label></div><button className="button button-dark" disabled={busy}>{busy?'Guardando…':'Guardar cambios'}</button></>}</form>
      <article className="panel-card settings-card"><div className="module-icon"><Receipt size={20}/></div><h2>¿Dónde se administra cada cosa?</h2><p>Las secciones del menú están separadas por tarea para que no tengas que buscar ajustes duplicados.</p><div className="service-line"><span><b>Servicios</b><small>Nombre, precio y duración</small></span></div><div className="service-line"><span><b>Barberos</b><small>Invitar, activar o desactivar acceso</small></span></div><div className="service-line"><span><b>Productos</b><small>Precios, existencias y ajustes</small></span></div><div className="service-line"><span><b>Caja y Gastos</b><small>Turnos, cobros y egresos del local</small></span></div><div className="service-line"><span><b>Arriendos</b><small>Espacios, ocupantes y pagos</small></span></div></article></section>
  </div>
}
