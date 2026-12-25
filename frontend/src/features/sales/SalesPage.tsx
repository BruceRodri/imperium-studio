import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Check, CircleDollarSign, Plus, Search, ShoppingBag, Scissors, Trash2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { useDemoStore, type DemoProduct, type DemoSale, type DemoService } from '../shared/demo-store'
import { loadAllRows } from '../shared/load-all-rows'
import { hasOpenCashSessionForToday } from '../shared/cash-session'
import { addDaysInTimeZone, dateKeyInTimeZone, formatInTimeZone, parseDateTimeInputInTimeZone } from '../shared/time-zone'

type SaleLine={kind:'service'|'product';id:string;quantity:number}
type Seller={id:string;name:string}
type SaleRow={id:string;customer:string;items:string[];barberId:string|null;barberName:string;total:number;method:string;date:string;createdAt:string;source:'sale'|'appointment';status:'Registrada'|'Atendida';serviceUnits:number;productUnits:number}
const money=new Intl.NumberFormat('es-EC',{style:'currency',currency:'USD',maximumFractionDigits:2})
const methods=[['cash','Efectivo'],['transfer','Transferencia']] as const

export function SalesPage(){
 const {client,membership}=useAuth();const store=useDemoStore();const admin=membership?.role==='admin'
 const initialDate=dateKeyInTimeZone(new Date())
 const [rows,setRows]=useState<SaleRow[]>([]);const [services,setServices]=useState<DemoService[]>([]);const [products,setProducts]=useState<DemoProduct[]>([]);const [sellers,setSellers]=useState<Seller[]>([])
 const [dateFrom,setDateFrom]=useState(initialDate);const [dateTo,setDateTo]=useState(initialDate)
 const [loading,setLoading]=useState(Boolean(client));const [error,setError]=useState('');const [cashBlocked,setCashBlocked]=useState(false);const [search,setSearch]=useState('');const [filterBarber,setFilterBarber]=useState('');const [filterType,setFilterType]=useState('all');const [modal,setModal]=useState(false);const [customer,setCustomer]=useState('');const [method,setMethod]=useState<'cash'|'transfer'>('cash');const [seller,setSeller]=useState('');const [kind,setKind]=useState<'service'|'product'>('service');const [itemId,setItemId]=useState('');const [quantity,setQuantity]=useState(1);const [cart,setCart]=useState<SaleLine[]>([]);const [saving,setSaving]=useState(false);const [notice,setNotice]=useState('')

 const reload=useCallback(async()=>{
  const timeZone=membership?.timezone??'America/Guayaquil'
  if(!dateFrom||!dateTo||dateFrom>dateTo){setError('Elige un rango de fechas válido.');setLoading(false);return}
  const start=parseDateTimeInputInTimeZone(`${dateFrom}T00:00`,timeZone)
  const endBase=parseDateTimeInputInTimeZone(`${dateTo}T00:00`,timeZone)
  const end=addDaysInTimeZone(endBase,1,timeZone)
  if(Number.isNaN(start.getTime())||Number.isNaN(end.getTime())){setError('Elige un rango de fechas válido.');setLoading(false);return}
  if(!client){
   const demoServices=store?.services??[];const demoProducts=store?.products??[]
   const barberList=(store?.barbers??[]).filter(item=>item.active).map(item=>({id:item.id,name:item.name}));setSellers(barberList)
   setServices(demoServices);setProducts(demoProducts)
   const visibleSales:SaleRow[]=(store?.sales??[]).filter(item=>admin||item.barberId===membership?.userId).flatMap(sale=>{
    const createdAt=sale.createdAt??new Date().toISOString()
    const serviceItems=sale.items.filter(name=>demoServices.some(item=>name.includes(item.name)))
    const productUnits=sale.items.filter(name=>demoProducts.some(item=>name.includes(item.name))).length
    if(!admin&&!serviceItems.length)return []
    const serviceTotal=!admin?serviceItems.reduce((sum,name)=>{const item=demoServices.find(service=>name.includes(service.name));const quantity=Number(name.match(/ × (\d+)$/)?.[1]??1);return sum+Number(item?.price??0)*quantity},0):Number(sale.total)
    return[{id:sale.id,customer:sale.customer,items:admin?sale.items:serviceItems,barberId:sale.barberId||null,barberName:sale.barberName,total:serviceTotal,method:sale.method,date:sale.date,createdAt,source:'sale' as const,status:'Registrada' as const,serviceUnits:serviceItems.length,productUnits:admin?productUnits:0}]
   }).filter(row=>new Date(row.createdAt)>=start&&new Date(row.createdAt)<end)
   const attendedDemo:SaleRow[]=!admin&&dateFrom===dateTo&&dateFrom===dateKeyInTimeZone(new Date(),timeZone)?[{id:'demo-attended-appointment',customer:'José López',items:['Corte clásico'],barberId:membership?.userId??null,barberName:'Mateo Rivera',total:Number(demoServices.find(item=>item.name==='Corte clásico')?.price??12),method:'—',date:formatInTimeZone(new Date(),{dateStyle:'medium',timeStyle:'short'},timeZone),createdAt:new Date().toISOString(),source:'appointment',status:'Atendida',serviceUnits:1,productUnits:0}]:[]
   setRows([...visibleSales,...attendedDemo].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)));setLoading(false);return
  }
  if(!membership)return
  setLoading(true);setError('')
  const branchId=membership.branchId;const startIso=start.toISOString();const endIso=end.toISOString()
  const [saleResult,serviceResult,productResult,memberResult,appointmentResult]=await Promise.all([
   loadAllRows<RecordRow>((from,to)=>client.from('sales').select('id,customer_name,total_amount,status,created_at,sale_items!inner(item_name,item_type,quantity,line_total,barber_user_id),sale_payments(method)').eq('branch_id',branchId).eq('status','completed').gte('created_at',startIso).lt('created_at',endIso).order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to)),
   loadAllRows<DemoService>((from,to)=>client.from('services').select('id,name,price,is_active').eq('branch_id',branchId).order('name').range(from,to)),
   loadAllRows<DemoProduct>((from,to)=>client.from('products').select('id,name,sale_price,stock_on_hand,is_active').eq('branch_id',branchId).order('name').range(from,to)),
   loadAllRows<{user_id:string}>((from,to)=>client.from('branch_memberships').select('user_id').eq('branch_id',branchId).eq('role','barber').eq('is_active',true).order('user_id').range(from,to)),
   admin?Promise.resolve({data:[],error:null}):loadAllRows<AttendedAppointment>((from,to)=>client.from('appointments').select('id,service_id,customer_name,starts_at,service_price').eq('branch_id',branchId).eq('barber_user_id',membership.userId).eq('status','completed').gte('starts_at',startIso).lt('starts_at',endIso).order('starts_at',{ascending:false}).range(from,to)),
  ])
  if(saleResult.error)setError(saleResult.error.message)
  if(appointmentResult.error&&!saleResult.error)setError(appointmentResult.error.message)
  const memberIds=(memberResult.data??[]).map(item=>item.user_id)
  const profileResult=memberIds.length?await client.from('profiles').select('user_id,full_name').in('user_id',memberIds):{data:[],error:null}
  const names=new Map((profileResult.data??[]).map(profile=>[profile.user_id,profile.full_name||'Barbero']))
  const currentBarberName=names.get(membership.userId)||'Barbero'
  type Item={item_name:string;item_type:string;quantity:number;line_total:number;barber_user_id:string|null}
  type RecordRow={id:string;customer_name:string|null;total_amount:number;created_at:string;sale_items:Item[];sale_payments?:{method:string}[]}
  type AttendedAppointment={id:string;service_id:string;customer_name:string;starts_at:string;service_price:number}
  const serviceNames=new Map((serviceResult.data??[]).map(item=>[item.id,item.name]))
  const saleRows:SaleRow[]=((saleResult.data??[]) as unknown as RecordRow[]).flatMap(sale=>{
   const saleItems=admin?sale.sale_items:sale.sale_items.filter(item=>item.barber_user_id===membership.userId&&item.item_type==='service')
   if(!saleItems.length)return[]
   const barberIds=[...new Set(saleItems.map(item=>item.barber_user_id).filter((value):value is string=>Boolean(value)))]
   const payment=sale.sale_payments?.[0]?.method
   const amount=admin?Number(sale.total_amount):saleItems.reduce((sum,item)=>sum+Number(item.line_total),0)
   return [{id:sale.id,customer:sale.customer_name||'Venta mostrador',items:saleItems.map(item=>`${item.item_name}${Number(item.quantity)>1?` × ${item.quantity}`:''}`),barberId:admin?(barberIds.length===1?barberIds[0]:null):membership.userId,barberName:admin?(barberIds.length>1?'Varios barberos':barberIds[0]?names.get(barberIds[0])||'Barbero':'Administración'):currentBarberName,total:amount,method:payment?methods.find(([key])=>key===payment)?.[1]??payment:'—',date:formatInTimeZone(new Date(sale.created_at),{dateStyle:'medium',timeStyle:'short'},timeZone),createdAt:sale.created_at,source:'sale',status:'Registrada',serviceUnits:saleItems.filter(item=>item.item_type==='service').reduce((sum,item)=>sum+Number(item.quantity),0),productUnits:saleItems.filter(item=>item.item_type==='product').reduce((sum,item)=>sum+Number(item.quantity),0)}]
  })
  const attendedRows:SaleRow[]=(appointmentResult.data??[]).map(item=>({id:`appointment-${item.id}`,customer:item.customer_name,items:[serviceNames.get(item.service_id)||'Servicio reservado'],barberId:membership.userId,barberName:currentBarberName,total:Number(item.service_price),method:'—',date:formatInTimeZone(new Date(item.starts_at),{dateStyle:'medium',timeStyle:'short'},timeZone),createdAt:item.starts_at,source:'appointment',status:'Atendida',serviceUnits:1,productUnits:0}))
  setRows([...saleRows,...attendedRows].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)))
  setServices((serviceResult.data??[]) as DemoService[]);setProducts((productResult.data??[]) as DemoProduct[]);setSellers((memberResult.data??[]).map(person=>({id:person.user_id,name:names.get(person.user_id)||'Barbero'})));setLoading(false)
 },[admin,client,dateFrom,dateTo,membership,store])

 useEffect(()=>{void reload()},[reload])
 useEffect(()=>{
  const refresh=(event:Event)=>{const detail=(event as CustomEvent<{table?:string}>).detail;if(detail?.table==='sales'||detail?.table==='appointments')void reload()}
  window.addEventListener('mercier:branch-data-changed',refresh);return()=>window.removeEventListener('mercier:branch-data-changed',refresh)
 },[reload])
 const available=kind==='service'||!admin?services.filter(item=>item.is_active):products.filter(item=>item.is_active&&item.stock_on_hand>0)
 useEffect(()=>{if(itemId&&!available.some(item=>item.id===itemId))setItemId('')},[available,itemId])
 const cartTotal=cart.reduce((sum,line)=>{const price=line.kind==='service'?services.find(entry=>entry.id===line.id)?.price:products.find(entry=>entry.id===line.id)?.sale_price;return sum+(Number(price??0)*line.quantity)},0)
 const visible=useMemo(()=>rows.filter(row=>(!filterBarber||row.barberId===filterBarber)&&(!search||`${row.customer} ${row.items.join(' ')} ${row.barberName} ${row.id}`.toLowerCase().includes(search.toLowerCase()))&&(filterType==='all'||(filterType==='product'?row.productUnits>0:row.serviceUnits>0))),[rows,search,filterBarber,filterType])
 const total=visible.reduce((sum,row)=>sum+row.total,0)
 const serviceCount=visible.reduce((sum,row)=>sum+row.serviceUnits,0)
 const productCount=visible.reduce((sum,row)=>sum+row.productUnits,0)

 function addLine(){
  if(!admin&&kind==='product'){setError('Los productos los registra administración.');return}
  if(!itemId){setError(kind==='service'?'Primero agrega un servicio activo.':'No hay productos disponibles.');return}
  const product=kind==='product'?products.find(item=>item.id===itemId):undefined
  const inCart=cart.filter(line=>line.kind==='product'&&line.id===itemId).reduce((sum,line)=>sum+line.quantity,0)
  if(product&&quantity+inCart>product.stock_on_hand){setError(`Solo quedan ${product.stock_on_hand} unidades de ${product.name}.`);return}
  setCart([...cart,{kind,id:itemId,quantity}]);setError('');setKind('service');setItemId('');setQuantity(1)
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setCashBlocked(false);if(!membership||cart.length===0){setError('Agrega al menos un servicio o producto.');return}
  if(!admin&&cart.some(line=>line.kind==='product')){setError('Los productos los registra administración.');return}
  const barberUserId=admin?seller||null:membership.userId
  if(!admin&&!barberUserId){setError('No pudimos identificar al barbero.');return}
  if(!admin&&cart.some(line=>line.kind==='service')&&!barberUserId){setError('Cada servicio debe quedar asignado a un barbero.');return}
  if(admin&&cart.some(line=>line.kind==='service')&&!barberUserId){setError('Selecciona el barbero que realizó el servicio.');return}
  if(!client&&!hasOpenCashSessionForToday(store?.cashSessions,membership.timezone??'America/Guayaquil')){setCashBlocked(true);return}
  setSaving(true);setError('')
  const payload=cart.map(line=>({item_type:line.kind,service_id:line.kind==='service'?line.id:null,product_id:line.kind==='product'?line.id:null,quantity:line.quantity,barber_user_id:barberUserId}))
  if(client){
   const {data,error:rpcError}=await client.rpc('record_sale',{p_branch_id:membership.branchId,p_customer_name:customer.trim()||null,p_discount:0,p_payment_method:method,p_items:payload})
   if(rpcError){if(rpcError.message==='CASH_SESSION_REQUIRED')setCashBlocked(true);else setError(rpcError.message);setSaving(false);return}
   setNotice(admin?`Venta ${String(data).slice(0,8)} registrada. El inventario se actualizó.`:'Servicio registrado.')
   setCart([]);setCustomer('');setModal(false);setSaving(false);await reload();return
  }
  const createdAt=new Date().toISOString()
  const productLines=cart.filter(line=>line.kind==='product')
  const serviceLines=cart.filter(line=>line.kind==='service')
  const serviceTotal=serviceLines.reduce((sum,line)=>sum+Number(services.find(item=>item.id===line.id)?.price??0)*line.quantity,0)
  const rowToAdd:SaleRow[]=[]
  if(admin||serviceLines.length){
   const savedLines=admin?cart:serviceLines
   const savedTotal=admin?cartTotal:serviceTotal
   const nextProducts=admin?products.map(product=>{const sold=productLines.filter(line=>line.id===product.id).reduce((sum,line)=>sum+line.quantity,0);return sold?{...product,stock_on_hand:product.stock_on_hand-sold}:product}):products
   const labels=savedLines.map(line=>{const item=line.kind==='service'?services.find(entry=>entry.id===line.id):products.find(entry=>entry.id===line.id);return`${item?.name??'Artículo'}${line.quantity>1?` × ${line.quantity}`:''}`})
   const record:DemoSale={id:String(1049+rows.length),customer:customer.trim()||'Venta mostrador',items:labels,barberId:admin?(seller||''):barberUserId||'',barberName:admin?(sellers.find(item=>item.id===seller)?.name||'Administración'):sellers.find(item=>item.id===barberUserId)?.name||'Barbero',total:savedTotal,method:methods.find(([value])=>value===method)?.[1]??'Efectivo',date:'Ahora',createdAt}
   rowToAdd.push({...record,createdAt,barberId:record.barberId||null,source:'sale',status:'Registrada',serviceUnits:savedLines.filter(line=>line.kind==='service').reduce((sum,line)=>sum+line.quantity,0),productUnits:savedLines.filter(line=>line.kind==='product').reduce((sum,line)=>sum+line.quantity,0)})
   if(admin){store?.setProducts(nextProducts);store?.setCashPayments(payments=>[{id:`demo-payment-${Date.now()}`,method,amount:cartTotal,created_at:createdAt},...payments]);setProducts(nextProducts)}
   store?.setSales([record,...(store?.sales??[])])
  }
  setRows([...rowToAdd,...rows]);setNotice(admin?'Venta registrada por administración y existencias actualizadas.':'Servicio registrado.');setCart([]);setCustomer('');setModal(false);setSaving(false)
 }

 const itemDetails=cart.map((line,index)=>{const item=line.kind==='service'?services.find(entry=>entry.id===line.id):products.find(entry=>entry.id===line.id);return{line,item,index,price:Number(line.kind==='service'?(item as DemoService|undefined)?.price:(item as DemoProduct|undefined)?.sale_price??0)}})
 return <div className="business-module">
  <div className="page-heading-row module-page-heading"><div><div className="eyebrow">REGISTRO Y ATRIBUCIÓN</div><h1>{admin?'Ventas':'Mis servicios'}</h1><p>{admin?'Registra servicios y productos que te informe el equipo.':'Registra y consulta únicamente los servicios que realizaste.'}</p></div><button className="button button-dark" onClick={()=>{setCashBlocked(false);setCart([]);setKind('service');setItemId('');setModal(true)}}><Plus size={16}/>{admin?'Nueva venta':'Registrar servicio'}</button></div>
  {!client&&<div className="preview-banner module-demo-banner"><b>DEMO DE VENTAS</b><span>Registra servicios. Las ventas de productos las ingresa el administrador.</span></div>}
  {error&&<div className="inline-notice error-notice" role="alert">{error}<button onClick={()=>setError('')} aria-label="Cerrar aviso"><X size={14}/></button></div>}{notice&&<div className="inline-notice"><Check size={15}/>{notice}<button onClick={()=>setNotice('')}><X size={14}/></button></div>}
  <section className="stats-grid module-stats"><article className="stat-card"><div className="stat-card-top"><span>{admin?'Ventas registradas':'Mis ingresos'}</span><span className="stat-icon sage"><CircleDollarSign size={17}/></span></div><strong>{money.format(total)}</strong><small>Importe de los registros visibles</small></article><article className="stat-card"><div className="stat-card-top"><span>Servicios realizados</span><span className="stat-icon blue"><Scissors size={17}/></span></div><strong>{serviceCount}</strong><small>Atendidos o registrados</small></article>{admin&&<article className="stat-card"><div className="stat-card-top"><span>Productos vendidos</span><span className="stat-icon clay"><ShoppingBag size={17}/></span></div><strong>{productCount}</strong><small>Unidades vendidas</small></article>}</section>
  <section className="panel-card data-panel"><div className="panel-heading table-panel-heading"><div><h2>{admin?'Historial de ventas de la barbería':'Historial de mis servicios'}</h2><p>{admin?'Puedes identificar quién hizo cada servicio y revisar las ventas de productos.':'Aquí solo aparecen los servicios que realizaste o atendiste.'}</p></div><CircleDollarSign size={18}/></div><div className="table-tools"><label className="search-box"><Search size={15}/><input placeholder="Buscar cliente, servicio o barbero..." value={search} onChange={event=>setSearch(event.target.value)}/></label><label className="filter-date">Desde<input type="date" value={dateFrom} max={dateTo} onChange={event=>setDateFrom(event.target.value)}/></label><label className="filter-date">Hasta<input type="date" value={dateTo} min={dateFrom} onChange={event=>setDateTo(event.target.value)}/></label>{admin&&<><select className="filter-select" value={filterBarber} onChange={event=>setFilterBarber(event.target.value)}><option value="">Todos los barberos</option>{sellers.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select><select className="filter-select" value={filterType} onChange={event=>setFilterType(event.target.value)}><option value="all">Servicios y productos</option><option value="service">Servicios</option><option value="product">Productos</option></select></>}<span className="results-count">{visible.length} operaciones</span></div><div className="table-scroll"><table><thead><tr><th>Fecha</th><th>Cliente y detalle</th><th>Barbero / vendedor</th><th>Pago</th><th>Estado</th><th>Total</th></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td data-label="Fecha" className="table-time">{row.date}</td><td data-label="Cliente y detalle"><b className="table-primary">{row.customer}</b><small className="table-secondary">{row.items.join(' · ')}</small></td><td data-label="Barbero / vendedor">{row.barberName}</td><td data-label="Pago">{row.method}</td><td data-label="Estado"><span className="status-tag completada">{row.status}</span></td><td data-label="Total" className="table-amount">{money.format(row.total)}</td></tr>)}{!loading&&visible.length===0&&<tr><td className="no-results" colSpan={6}>No hay operaciones para mostrar en este rango.</td></tr>}</tbody></table></div></section>
  <p className="module-footnote">{admin?'El administrador registra las ventas de productos y los servicios realizados por el equipo.':'Las ventas de productos las registra administración; aquí solo aparecen tus servicios.'}</p>
  {modal&&<div className="modal-backdrop"><form className="modal-card sale-modal" onSubmit={submit}><div className="modal-head"><div><div className="eyebrow">NUEVA OPERACIÓN</div><h2>{admin?'Registrar servicio o producto':'Registrar servicio'}</h2><p>{admin?'Ingresa los servicios y productos que realice o venda el equipo.':'Registra únicamente el servicio que realizaste.'}</p></div><button type="button" className="icon-button" onClick={()=>setModal(false)} aria-label="Cerrar"><X size={18}/></button></div>{cashBlocked&&<div className="cash-action-warning" role="alert"><div><b>Debes iniciar la caja antes de registrar esta operación.</b><small>Las secciones siguen disponibles. Abre Caja y vuelve aquí para continuar.</small></div><Link className="button button-dark" to="/caja">Ir a Caja</Link></div>}<label className="modal-field">Cliente (opcional)<input value={customer} onChange={event=>setCustomer(event.target.value)} placeholder="Nombre del cliente"/></label>{admin?<label className="modal-field">Barbero responsable / vendedor<select className="modal-select" value={seller} onChange={event=>setSeller(event.target.value)}><option value="">Venta de administración / sin barbero</option>{sellers.map(person=><option value={person.id} key={person.id}>{person.name}</option>)}</select></label>:<label className="modal-field">Barbero<div className="readonly-value">{membership?.userId==='preview-barber-mateo'?'Mateo Rivera':'Tu usuario'}</div></label>}{admin&&<label className="modal-field">Tipo<select className="modal-select" value={kind} onChange={event=>{setKind(event.target.value as 'service'|'product');setItemId('')}}><option value="service">Servicio realizado</option><option value="product">Producto vendido</option></select></label>}<div className="cart-add-line"><label className="modal-field">Artículo<select className="modal-select" value={itemId} onChange={event=>setItemId(event.target.value)}><option value="">Selecciona un artículo</option>{available.map(item=><option value={item.id} key={item.id}>{item.name} · {money.format(kind==='service'?Number((item as DemoService).price):Number((item as DemoProduct).sale_price))}{admin&&kind==='product'?` · stock ${(item as DemoProduct).stock_on_hand}`:''}</option>)}</select></label><label className="modal-field qty-field">Cant.<input type="number" min="1" step="1" value={quantity} onChange={event=>setQuantity(Math.max(1,Number(event.target.value)))}/></label><button type="button" className="button button-light cart-add-button" onClick={addLine}><Plus size={14}/>Agregar al detalle</button></div>
  {cart.length>0&&<div className="cart-lines">{itemDetails.map(({line,item,index,price})=><div className="cart-line" key={`${line.id}-${index}`}><span><b>{item?.name}</b><small>{line.kind==='service'?'Servicio':'Producto'} · {line.quantity} × {money.format(price)}</small></span><strong>{money.format(price*line.quantity)}</strong><button type="button" onClick={()=>setCart(cart.filter((_,i)=>i!==index))} aria-label="Quitar artículo"><Trash2 size={14}/></button></div>)}<div className="cart-total"><span>Total a cobrar</span><b>{money.format(cartTotal)}</b></div></div>}
  <label className="modal-field">Método de pago<select className="modal-select" value={method} onChange={event=>setMethod(event.target.value as typeof method)}>{methods.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>{error&&<div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="button button-light" onClick={()=>setModal(false)}>Cancelar</button><button className="button button-dark" disabled={saving||cart.length===0}><Check size={15}/>{saving?'Guardando…':admin?'Registrar venta':'Registrar servicio'}</button></div></form></div>}
 </div>
}
