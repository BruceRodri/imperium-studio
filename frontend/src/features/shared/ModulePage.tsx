import { useMemo, useState, type FormEvent } from 'react'
import {
  ArrowDownLeft, ArrowRight, ArrowUpRight, Banknote, CalendarDays, ChartNoAxesCombined,
  Check, ChevronDown, CreditCard, Download, Filter, KeyRound, Package,
  Plus, Receipt, Search, Settings, ShoppingBag, Scissors, Users, Wallet, X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from '../auth/useAuth'

const icons = { calendar: CalendarDays, receipt: Receipt, box: Package, users: Users, wallet: Wallet, key: KeyRound, chart: ChartNoAxesCombined, settings: Settings }
type IconKey = keyof typeof icons
type Props = { title: string; subtitle: string; icon: IconKey }
type Row = { primary: string; secondary: string; person: string; state: string; amount: string; time: string }
type ModuleKey = 'Agenda' | 'Ventas' | 'Productos' | 'Barberos' | 'Caja' | 'Gastos' | 'Arriendos' | 'Reportes' | 'Configuración'

const seed: Record<ModuleKey, Row[]> = {
  Agenda: [
    { time: '09:00', primary: 'Corte clásico', secondary: 'Andrés M. · 099 321 4850', person: 'Mateo R.', state: 'Confirmada', amount: '$12,00' },
    { time: '10:00', primary: 'Fade + barba', secondary: 'Carlos V. · 098 214 7601', person: 'Diego P.', state: 'Pendiente', amount: '$18,00' },
    { time: '11:30', primary: 'Corte + diseño', secondary: 'José L. · 096 832 1410', person: 'Mateo R.', state: 'Confirmada', amount: '$16,00' },
    { time: '14:00', primary: 'Corte infantil', secondary: 'Santiago G. · 099 412 0240', person: 'Luis A.', state: 'Pendiente', amount: '$10,00' },
    { time: '15:30', primary: 'Barba premium', secondary: 'Miguel C. · 098 522 9132', person: 'Diego P.', state: 'Confirmada', amount: '$9,00' },
  ],
  Ventas: [
    { time: 'Hoy · 10:42', primary: 'Corte + perfilado', secondary: 'Venta #1048 · efectivo', person: 'Mateo R.', state: 'Completada', amount: '$18,00' },
    { time: 'Hoy · 10:18', primary: 'Pomada mate × 1', secondary: 'Venta #1047 · transferencia', person: 'Diego P.', state: 'Completada', amount: '$14,00' },
    { time: 'Hoy · 09:55', primary: 'Corte clásico', secondary: 'Venta #1046 · tarjeta', person: 'Luis A.', state: 'Completada', amount: '$12,00' },
    { time: 'Ayer · 18:36', primary: 'Fade + barba', secondary: 'Venta #1045 · efectivo', person: 'Mateo R.', state: 'Completada', amount: '$18,00' },
  ],
  Productos: [
    { time: 'PR-001', primary: 'Pomada mate Imperium', secondary: 'Cuidado capilar · 100 g', person: '12 unidades', state: 'Disponible', amount: '$14,00' },
    { time: 'PR-002', primary: 'Cera de fijación', secondary: 'Peinado · 120 ml', person: '8 unidades', state: 'Disponible', amount: '$11,50' },
    { time: 'PR-003', primary: 'Aceite para barba', secondary: 'Barba · 30 ml', person: '2 unidades', state: 'Stock bajo', amount: '$9,00' },
    { time: 'PR-004', primary: 'Shampoo carbón', secondary: 'Limpieza · 250 ml', person: '0 unidades', state: 'Agotado', amount: '$12,00' },
    { time: 'PR-005', primary: 'Polvo texturizador', secondary: 'Peinado · 20 g', person: '6 unidades', state: 'Disponible', amount: '$16,00' },
  ],
  Barberos: [
    { time: 'BR-01', primary: 'Mateo Rivera', secondary: 'Especialista en fades', person: '22 servicios', state: 'En turno', amount: '$318' },
    { time: 'BR-02', primary: 'Diego Pérez', secondary: 'Corte y cuidado de barba', person: '18 servicios', state: 'En turno', amount: '$276' },
    { time: 'BR-03', primary: 'Luis Andrade', secondary: 'Cortes clásicos y modernos', person: '15 servicios', state: 'Fuera de turno', amount: '$204' },
  ],
  Caja: [
    { time: '10:42', primary: 'Venta #1048', secondary: 'Corte + perfilado', person: 'Efectivo', state: 'Ingreso', amount: '+$18,00' },
    { time: '10:18', primary: 'Venta #1047', secondary: 'Pomada mate', person: 'Transferencia', state: 'Ingreso', amount: '+$14,00' },
    { time: '09:20', primary: 'Compra de insumos', secondary: 'Desinfectante y capas', person: 'Efectivo', state: 'Egreso', amount: '−$22,50' },
    { time: '09:00', primary: 'Apertura de caja', secondary: 'Fondo inicial', person: 'Efectivo', state: 'Apertura', amount: '+$50,00' },
  ],
  Gastos: [
    { time: 'Hoy · 09:20', primary: 'Insumos de limpieza', secondary: 'Desinfectante, toallas y capas', person: 'Administración', state: 'Insumos', amount: '$22,50' },
    { time: 'Ayer · 16:10', primary: 'Servicio de internet', secondary: 'Plan mensual del local', person: 'Administración', state: 'Servicios', amount: '$28,00' },
    { time: '28 nov · 11:30', primary: 'Reparación de silla', secondary: 'Mantenimiento estación 2', person: 'Administración', state: 'Mantenimiento', amount: '$35,00' },
  ],
  Arriendos: [
    { time: 'ESP-01', primary: 'Cabina de uñas', secondary: 'Área frontal · 4,5 m²', person: 'Valeria López', state: 'Al día', amount: '$180/mes' },
    { time: 'ESP-02', primary: 'Espacio disponible', secondary: 'Pared posterior · 3 m²', person: 'Sin arrendatario', state: 'Disponible', amount: '$120/mes' },
  ],
  Reportes: [
    { time: '01', primary: 'Servicios de barbería', secondary: 'Cortes, barba y tratamientos', person: '68 servicios', state: 'Ingresos', amount: '$1.086' },
    { time: '02', primary: 'Venta de productos', secondary: 'Productos de cuidado personal', person: '14 unidades', state: 'Ingresos', amount: '$196' },
    { time: '03', primary: 'Arriendos', secondary: 'Cobros de espacios del local', person: '1 espacio', state: 'Ingresos', amount: '$180' },
    { time: '04', primary: 'Gastos del local', secondary: 'Insumos, servicios y mantenimiento', person: '8 registros', state: 'Egresos', amount: '−$264' },
  ],
  Configuración: [
    { time: '01', primary: 'Corte clásico', secondary: 'Servicio · 30 minutos', person: 'Activo', state: 'Barbería', amount: '$12,00' },
    { time: '02', primary: 'Fade + barba', secondary: 'Servicio · 50 minutos', person: 'Activo', state: 'Barbería', amount: '$18,00' },
    { time: '03', primary: 'Corte infantil', secondary: 'Servicio · 30 minutos', person: 'Activo', state: 'Barbería', amount: '$10,00' },
    { time: '04', primary: 'Manicure básica', secondary: 'Servicio · 45 minutos', person: 'Activo', state: 'Uñas', amount: '$15,00' },
  ],
}

const labels: Record<ModuleKey, [string, string, string, string]> = {
  Agenda: ['Citas de hoy', 'Por confirmar', 'Servicios agendados', 'En atención'],
  Ventas: ['Ventas de hoy', 'Servicios', 'Productos', 'Ticket promedio'],
  Productos: ['Productos activos', 'Stock bajo', 'Agotados', 'Valor inventario'],
  Barberos: ['Equipo activo', 'Servicios del mes', 'Comisiones estimadas', 'Mejor día'],
  Caja: ['Fondo inicial', 'Ingresos', 'Egresos', 'Saldo esperado'],
  Gastos: ['Gastos del mes', 'Este semana', 'Categoría principal', 'Registros'],
  Arriendos: ['Espacios', 'Arrendados', 'Disponibles', 'Cobros del mes'],
  Reportes: ['Ingresos brutos', 'Gastos', 'Arriendos', 'Resultado estimado'],
  Configuración: ['Sucursal', 'Servicios activos', 'Equipo', 'Métodos de pago'],
}

const values: Record<ModuleKey, [string, string, string, string]> = {
  Agenda: ['8', '3', '$126', '2'], Ventas: ['$248', '18', '7', '$13,78'], Productos: ['24', '3', '1', '$842'],
  Barberos: ['3', '55', '$240', 'Viernes'], Caja: ['$50', '$248', '$47', '$251'], Gastos: ['$264', '$86', 'Insumos', '8'],
  Arriendos: ['2', '1', '1', '$180'], Reportes: ['$1.462', '$264', '$180', '$1.378'], Configuración: ['Principal', '8', '3', '3'],
}

export function ModulePage({ title, subtitle, icon }: Props) {
  const { membership } = useAuth()
  const admin = membership?.role === 'admin'
  const key = title as ModuleKey
  const Icon = icons[icon]
  const adminOnly = ['Barberos', 'Caja', 'Gastos', 'Arriendos', 'Reportes', 'Configuración'].includes(key)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('Todos')
  const [modalOpen, setModalOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [rows, setRows] = useState(seed[key] ?? [])
  const [tab, setTab] = useState('Resumen')
  const [cashOpen, setCashOpen] = useState(true)
  const [weekOffset, setWeekOffset] = useState(0)

  const filteredRows = useMemo(() => rows.filter(row => {
    const searchMatch = `${row.primary} ${row.secondary} ${row.person} ${row.state}`.toLowerCase().includes(query.toLowerCase())
    const statusMatch = filter === 'Todos' || row.state === filter
    return searchMatch && statusMatch
  }), [filter, query, rows])

  const actions: Partial<Record<ModuleKey, string>> = {
    Agenda: admin ? 'Nueva cita' : 'Ver semana', Ventas: admin ? 'Nueva venta' : 'Mis servicios',
    Productos: admin ? 'Agregar producto' : 'Ver catálogo', Barberos: 'Agregar barbero',
    Caja: cashOpen ? 'Cerrar caja' : 'Abrir caja', Gastos: 'Registrar gasto', Arriendos: 'Nuevo espacio',
    Reportes: 'Exportar reporte', Configuración: 'Guardar cambios',
  }
  const action = actions[key]
  const rowAction = (key === 'Agenda' && admin) || (key === 'Productos' && admin) || (key === 'Arriendos' && admin)

  if (!admin && adminOnly) return <section className="panel-card module-no-access"><div className="module-icon"><Icon size={22}/></div><h1>Sección de administración</h1><p>Esta sección está disponible solo para el administrador de la sucursal.</p></section>

  function handleAction() {
    if (key === 'Caja') { setCashOpen(!cashOpen); setNotice(cashOpen ? 'Caja cerrada en la vista de muestra.' : 'Caja abierta en la vista de muestra.'); return }
    if (key === 'Reportes') { setNotice('Reporte de muestra listo para exportar cuando se conecte Supabase.'); return }
    if (key === 'Configuración') { setNotice('Cambios guardados solo en esta vista previa.'); return }
    if (key === 'Ventas' && !admin) { setNotice('Aquí aparecerá tu historial personal de servicios.'); return }
    if (key === 'Productos' && !admin) { setNotice('El catálogo está disponible en modo consulta para el barbero.'); return }
    if (key === 'Agenda' && !admin) { setWeekOffset(weekOffset + 1); return }
    setModalOpen(true)
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const primary = String(form.get('name') || 'Nuevo registro')
    const amount = String(form.get('amount') || '$0,00')
    setRows([{ time: 'Nuevo', primary, secondary: 'Registro de demostración', person: 'Equipo', state: 'Pendiente', amount }, ...rows])
    setModalOpen(false)
    setNotice('Registro agregado a la vista previa. Aún no se guardó en una base de datos.')
  }

  const header = key === 'Agenda' ? ['Hora', 'Cliente y servicio', 'Barbero', 'Estado', 'Precio']
    : key === 'Productos' ? ['Código', 'Producto', 'Existencias', 'Estado', 'Precio']
    : key === 'Barberos' ? ['Equipo', 'Especialidad', 'Actividad', 'Estado', 'Ventas']
    : key === 'Caja' ? ['Hora', 'Movimiento', 'Método', 'Tipo', 'Valor']
    : key === 'Arriendos' ? ['Espacio', 'Detalle', 'Arrendatario', 'Estado', 'Renta']
    : key === 'Reportes' ? ['#', 'Concepto', 'Detalle', 'Tipo', 'Total']
    : key === 'Configuración' ? ['#', 'Servicio', 'Duración', 'Categoría', 'Precio']
    : ['Fecha', 'Concepto', 'Responsable', 'Estado', 'Total']

  return <div className="business-module">
    <div className="page-heading-row module-page-heading">
      <div><div className="eyebrow">{key === 'Agenda' || key === 'Ventas' ? 'OPERACIÓN DIARIA' : 'ADMINISTRACIÓN'}</div><h1>{title}</h1><p>{subtitle}</p></div>
      {action && <button className="button button-dark" onClick={handleAction}>{key === 'Reportes' ? <Download size={15} /> : key === 'Caja' ? <Wallet size={15} /> : <Plus size={16} />}{action}</button>}
    </div>
    <div className="preview-banner module-demo-banner"><b>DEMO DE INTERFAZ</b><span>Los registros mostrados son de ejemplo y no se guardan.</span><Icon size={16} /></div>
    {notice && <div className="inline-notice"><Check size={15} />{notice}<button onClick={() => setNotice('')} aria-label="Cerrar aviso"><X size={14} /></button></div>}
    {key === 'Configuración' && <div className="settings-tabs">{['Resumen', 'Servicios', 'Equipo', 'Sucursal', 'Permisos'].map(item => <button className={tab === item ? 'selected' : ''} key={item} onClick={() => setTab(item)}>{item}</button>)}</div>}
    {key === 'Agenda' && <div className="week-switch"><button onClick={() => setWeekOffset(weekOffset - 1)}>‹</button><b>{weekOffset === 0 ? 'Lunes, 30 de noviembre' : weekOffset < 0 ? 'Semana anterior' : 'Semana siguiente'}</b><button onClick={() => setWeekOffset(weekOffset + 1)}>›</button><span>Hoy</span></div>}
    <section className="stats-grid module-stats">{labels[key]?.map((originalLabel, index) => { const label = !admin && key === 'Ventas' ? ['Mis ingresos del mes','Mis servicios','Productos vendidos','Ticket promedio'][index] : !admin && key === 'Agenda' ? ['Citas de hoy','Por confirmar','Servicios asignados','Próximo turno'][index] : originalLabel; const value = !admin && key === 'Ventas' ? ['$276','18','3','$15,33'][index] : !admin && key === 'Agenda' ? ['4','2','6','10:00'][index] : values[key]?.[index]; return <article className="stat-card" key={label}><div className="stat-card-top"><span>{label}</span><span className={`stat-icon ${['sage','blue','clay','slate'][index]}`}><MetricIcon index={index} /></span></div><strong>{value}</strong><small>{key === 'Caja' && index === 3 ? (cashOpen ? 'Turno abierto' : 'Turno cerrado') : key === 'Arriendos' && index === 2 ? 'Listos para arrendar' : 'Período actual'}</small></article>})}</section>
    {key === 'Reportes' && <section className="report-chart panel-card"><div className="panel-heading"><div><h2>Ingresos y gastos</h2><p>Comparativo de las últimas seis semanas</p></div><button className="filter-button">Este mes <ChevronDown size={14} /></button></div><div className="chart-area">{[['S1',42,24],['S2',58,31],['S3',47,26],['S4',75,38],['S5',62,30],['S6',90,35]].map(([label,income,expense])=><div className="chart-column" key={label}><div className="bars"><i style={{height:`${income}%`}}/><b style={{height:`${expense}%`}}/></div><small>{label}</small></div>)}</div><div className="chart-legend"><span><i/>Ingresos</span><span><i/>Gastos</span></div></section>}
    {key === 'Configuración' && <section className="settings-grid"><article className="panel-card settings-card"><div className="module-icon"><Settings size={20}/></div><h2>{tab === 'Servicios' ? 'Catálogo de servicios' : tab === 'Equipo' ? 'Usuarios y equipo' : tab === 'Sucursal' ? 'Datos del local' : tab === 'Permisos' ? 'Roles y permisos' : 'Preferencias del negocio'}</h2><p>{tab === 'Permisos' ? 'Administra qué puede consultar el barbero y qué acciones quedan reservadas para administración.' : 'Ajustes de Imperium Studio para organizar la operación de la sucursal.'}</p><div className="field-pair"><label>Nombre del negocio<input defaultValue="Imperium Studio" /></label><label>Sucursal<input defaultValue="Local principal" /></label></div><div className="field-pair"><label>Moneda<select defaultValue="USD"><option>USD</option></select></label><label>Zona horaria<select defaultValue="America/Guayaquil"><option>America/Guayaquil</option></select></label></div><button className="button button-dark" onClick={handleAction}>Guardar configuración</button></article><article className="panel-card services-card"><div className="panel-heading"><div><h2>Servicios y precios</h2><p>Catálogo visible al registrar una venta</p></div><Scissors size={18}/></div>{seed.Configuración.slice(0,3).map(row=><div className="service-line" key={row.time}><span><b>{row.primary}</b><small>{row.secondary}</small></span><strong>{row.amount}</strong></div>)}</article></section>}
    {key !== 'Reportes' && key !== 'Configuración' && <section className="panel-card data-panel">
      <div className="panel-heading table-panel-heading"><div><h2>{key === 'Agenda' ? 'Agenda del día' : key === 'Ventas' ? 'Movimientos recientes' : key === 'Productos' ? 'Inventario' : key === 'Barberos' ? 'Rendimiento del equipo' : key === 'Caja' ? 'Movimientos de caja' : key === 'Gastos' ? 'Gastos recientes' : 'Espacios y arrendatarios'}</h2><p>{key === 'Agenda' ? 'Gestiona turnos y citas de la sucursal' : key === 'Productos' ? 'Existencias y alertas de reposición' : 'Detalle del período seleccionado'}</p></div><button className="filter-button"><Filter size={14}/> Filtros <ChevronDown size={14}/></button></div>
      <div className="table-tools"><label className="search-box"><Search size={15}/><input placeholder="Buscar..." value={query} onChange={event => setQuery(event.target.value)}/></label>{key === 'Productos' && <select className="filter-select" value={filter} onChange={event=>setFilter(event.target.value)}><option>Todos</option><option>Disponible</option><option>Stock bajo</option><option>Agotado</option></select>}{key === 'Agenda' && <select className="filter-select" value={filter} onChange={event=>setFilter(event.target.value)}><option>Todos</option><option>Confirmada</option><option>Pendiente</option></select>}<span className="results-count">{filteredRows.length} registros</span></div>
      <div className="table-scroll"><table><thead><tr>{header.map(item=><th key={item}>{item}</th>)}<th/></tr></thead><tbody>{filteredRows.map((row,index)=><tr key={`${row.primary}-${index}`}><td data-label={header[0]} className="table-time">{row.time}</td><td data-label={header[1]}><b className="table-primary">{row.primary}</b><small className="table-secondary">{row.secondary}</small></td><td data-label={header[2]}>{row.person}</td><td data-label={header[3]}><span className={`status-tag ${row.state.toLowerCase().replaceAll(' ','-')}`}>{row.state}</span></td><td data-label={header[4]} className="table-amount">{row.amount}</td><td data-label="Acción">{rowAction && <button className="row-action" onClick={()=>{const target=filteredRows[index]?.primary;setRows(rows.map(item=>item.primary===target?{...item,state:key==='Agenda'?'Confirmada':key==='Productos'?'Revisado':'Al día'}:item));setNotice('Estado actualizado en esta vista previa.')}}>{key==='Agenda'?'Confirmar':key==='Productos'?'Editar':'Cobrar'} <ArrowRight size={13}/></button>}</td></tr>)}{filteredRows.length===0&&<tr><td colSpan={6} className="no-results">No hay registros que coincidan con la búsqueda.</td></tr>}</tbody></table></div>
      <div className="table-footer"><span>Mostrando {filteredRows.length} de {rows.length} registros</span><div><button disabled>Anterior</button><button className="current-page">1</button><button>Siguiente</button></div></div>
    </section>}
    {key === 'Caja' && <div className="cash-summary"><span><Banknote size={17}/> Efectivo esperado <b>$138,00</b></span><span><CreditCard size={17}/> Tarjeta y transferencias <b>$113,50</b></span><span><ArrowDownLeft size={17}/> Último movimiento <b>hace 3 min</b></span></div>}
    <p className="module-footnote">{key === 'Productos' ? 'El inventario se ajusta al registrar compras, ventas o ajustes autorizados.' : key === 'Arriendos' ? 'Los cobros por arriendo se controlan aparte de las ventas del local.' : 'Vista de demostración. Los datos reales se conectarán después a Supabase.'}</p>
    {modalOpen && <div className="modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)setModalOpen(false)}}><form className="modal-card" onSubmit={submitForm}><div className="modal-head"><div><div className="eyebrow">IMPERIUM STUDIO</div><h2>{action}</h2><p>Completa los datos para probar el flujo de esta pantalla.</p></div><button type="button" className="icon-button" onClick={()=>setModalOpen(false)} aria-label="Cerrar"><X size={19}/></button></div><label className="modal-field">{key==='Agenda'?'Nombre del cliente':key==='Productos'?'Nombre del producto':key==='Barberos'?'Nombre del barbero':key==='Arriendos'?'Nombre del espacio':'Descripción'}<input name="name" required placeholder={key==='Agenda'?'Ej. Andrés Morales':key==='Productos'?'Ej. Pomada mate':'Nombre'} /></label><div className="field-pair"><label className="modal-field">{key==='Agenda'?'Servicio':key==='Productos'?'Existencia inicial':key==='Arriendos'?'Arrendatario':'Detalle'}<input required placeholder={key==='Agenda'?'Corte clásico':'Ingresa un valor'} /></label><label className="modal-field">{key==='Agenda'?'Hora':key==='Productos'?'Precio de venta':'Valor'}<input name="amount" placeholder={key==='Agenda'?'10:30':'$0,00'} /></label></div><div className="modal-actions"><button type="button" className="button button-light" onClick={()=>setModalOpen(false)}>Cancelar</button><button type="submit" className="button button-dark"><Check size={15}/>Guardar en muestra</button></div></form></div>}
  </div>
}

function MetricIcon({index}:{index:number}) { const icons:LucideIcon[]=[ChartNoAxesCombined,CalendarDays,ShoppingBag,ArrowUpRight]; const Icon=icons[index]; return <Icon size={17}/> }
