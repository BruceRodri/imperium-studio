import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Banknote, Check, CircleDollarSign, Plus, Search, ShoppingBag, Scissors, Trash2, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { useDemoStore, type DemoProduct, type DemoSale, type DemoService } from '../shared/demo-store'
import { loadAllRows } from '../shared/load-all-rows'
import { formatInTimeZone } from '../shared/time-zone'

type SaleLine={kind:'service'|'product';id:string;quantity:number}
type Seller={id:string;name:string}
type SaleRow={id:string;customer:string;items:string[];barberId:string|null;barberName:string;total:number;method:string;date:string}
const money=new Intl.NumberFormat('es-EC',{style:'currency',currency:'USD',maximumFractionDigits:2})
const methods=[['cash','Efectivo'],['transfer','Transferencia']] as const

export function SalesPage(){
 const {client,membership}=useAuth();const store=useDemoStore();const admin=membership?.role==='admin'
 const [rows,setRows]=useState<SaleRow[]>([]);const [services,setServices]=useState<DemoService[]>([]);const [products,setProducts]=useState<DemoProduct[]>([]);const [sellers,setSellers]=useState<Seller[]>([])
 const [loading,setLoading]=useState(Boolean(client));const [error,setError]=useState('');const [search,setSearch]=useState('');const [filterBarber,setFilterBarber]=useState('');const [filterType,setFilterType]=useState('all');const [modal,setModal]=useState(false);const [customer,setCustomer]=useState('');const [method,setMethod]=useState<'cash'|'transfer'>('cash');const [seller,setSeller]=useState('');const [kind,setKind]=useState<'service'|'product'>('service');const [itemId,setItemId]=useState('');const [quantity,setQuantity]=useState(1);const [cart,setCart]=useState<SaleLine[]>([]);const [saving,setSaving]=useState(false);const [notice,setNotice]=useState('')

 const reload=useCallback(async()=>{
  if(!client){
   setServices(store?.services??[]);setProducts(store?.products??[])
   const barberList=(store?.barbers??[]).filter(item=>item.active).map(item=>({id:item.id,name:item.name}));setSellers(barberList)
   const visible=(store?.sales??[]).filter(item=>admin||item.barberId===membership?.userId).map(item=>({...item,barberId:item.barberId||null}))
   setRows(visible);setLoading(false);return
  }
  if(!membership)return
  setLoading(true);setError('')
  const branchId=membership.branchId
  const [saleResult,serviceResult,productResult,memberResult]=await Promise.all([
   loadAllRows<RecordRow>((from,to)=>client.from('sales').select('id,customer_name,total_amount,status,created_at,sale_items!inner(item_name,item_type,quantity,line_total,barber_user_id),sale_payments(method)').eq('branch_id',branchId).eq('status','completed').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to)),
   loadAllRows<DemoService>((from,to)=>client.from('services').select('id,name,price,duration_minutes,is_active').eq('branch_id',branchId).eq('is_active',true).order('name').range(from,to)),
   loadAllRows<DemoProduct>((from,to)=>client.from('products').select('id,name,sale_price,stock_on_hand,is_active').eq('branch_id',branchId).eq('is_active',true).order('name').range(from,to)),
   loadAllRows<{user_id:string}>((from,to)=>client.from('branch_memberships').select('user_id').eq('branch_id',branchId).eq('role','barber').eq('is_active',true).order('user_id').range(from,to)),
  ])
  if(saleResult.error)setError(saleResult.error.message)
  const memberIds=(memberResult.data??[]).map(item=>item.user_id)
  const profileResult=memberIds.length?await client.from('profiles').select('user_id,full_name').in('user_id',memberIds):{data:[],error:null}
  const names=new Map((profileResult.data??[]).map(profile=>[profile.user_id,profile.full_name||'Barbero']))
  type Item={item_name:string;item_type:string;quantity:number;line_total:number;barber_user_id:string|null}
  type RecordRow={id:string;customer_name:string|null;total_amount:number;created_at:string;sale_items:Item[];sale_payments?:{method:string}[]}
  const salesData=(saleResult.data??[]) as unknown as RecordRow[]
  setRows(salesData.map(sale=>{const barber=sale.sale_items.find(item=>item.barber_user_id)?.barber_user_id??null;const payment=sale.sale_payments?.[0]?.method;return{id:sale.id,customer:sale.customer_name||'Venta mostrador',items:sale.sale_items.map(item=>`${item.item_name}${Number(item.quantity)>1?` × ${item.quantity}`:''}`),barberId:barber,barberName:barber?names.get(barber)||'Barbero':'Administración',total:Number(sale.total_amount),method:payment?methods.find(([key])=>key===payment)?.[1]??payment:'—',date:formatInTimeZone(new Date(sale.created_at),{dateStyle:'medium',timeStyle:'short'},membership.timezone)}}))
  setServices((serviceResult.data??[]) as DemoService[]);setProducts((productResult.data??[]) as DemoProduct[]);setSellers((memberResult.data??[]).map(person=>({id:person.user_id,name:names.get(person.user_id)||'Barbero'})));setLoading(false)
 },[admin,client,membership,store])

 useEffect(()=>{void reload()},[reload])
 const available=kind==='service'?services.filter(item=>item.is_active):products.filter(item=>item.is_active&&item.stock_on_hand>0)
 useEffect(()=>{if(itemId&&!available.some(item=>item.id===itemId))setItemId('')},[available,itemId])
 const cartTotal=cart.reduce((sum,line)=>{const price=line.kind==='service'?services.find(entry=>entry.id===line.id)?.price:products.find(entry=>entry.id===line.id)?.sale_price;return sum+(Number(price??0)*line.quantity)},0)
 const visible=useMemo(()=>rows.filter(row=>(!filterBarber||row.barberId===filterBarber)&&(!search||`${row.customer} ${row.items.join(' ')} ${row.barberName} ${row.id}`.toLowerCase().includes(search.toLowerCase()))&&(filterType==='all'||row.items.some(item=>filterType==='product'?products.some(product=>item.includes(product.name)):services.some(service=>item.includes(service.name))))),[rows,search,filterBarber,filterType,products,services])
 const total=visible.reduce((sum,row)=>sum+row.total,0)
 const serviceCount=visible.filter(row=>row.items.some(item=>services.some(service=>item.includes(service.name)))).length
 const productCount=visible.filter(row=>row.items.some(item=>products.some(product=>item.includes(product.name)))).length

 function addLine(){
  if(!itemId){setError(kind==='service'?'Primero agrega un servicio activo.':'No hay productos disponibles.');return}
  const product=kind==='product'?products.find(item=>item.id===itemId):undefined
  const inCart=cart.filter(line=>line.kind==='product'&&line.id===itemId).reduce((sum,line)=>sum+line.quantity,0)
  if(product&&quantity+inCart>product.stock_on_hand){setError(`Solo quedan ${product.stock_on_hand} unidades de ${product.name}.`);return}
  setCart([...cart,{kind,id:itemId,quantity}]);setError('');setKind('service');setItemId('');setQuantity(1)
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!membership||cart.length===0){setError('Agrega al menos un servicio o producto.');return}
  const barberUserId=admin?seller||null:membership.userId
  if(!admin&&!barberUserId){setError('No pudimos identificar al barbero.');return}
  if(!admin&&cart.some(line=>line.kind==='service')&&!barberUserId){setError('Cada servicio debe quedar asignado a un barbero.');return}
  if(admin&&cart.some(line=>line.kind==='service')&&!barberUserId){setError('Selecciona el barbero que realizó el servicio.');return}
  setSaving(true);setError('')
  const payload=cart.map(line=>({item_type:line.kind,service_id:line.kind==='service'?line.id:null,product_id:line.kind==='product'?line.id:null,quantity:line.quantity,barber_user_id:barberUserId}))
  if(client){
   const {data,error:rpcError}=await client.rpc('record_sale',{p_branch_id:membership.branchId,p_customer_name:customer.trim()||null,p_discount:0,p_payment_method:method,p_items:payload})
   if(rpcError){setError(rpcError.message);setSaving(false);return}
   setNotice(`Venta ${String(data).slice(0,8)} registrada. Quedó atribuida al barbero y el stock se actualizó.`)
   setCart([]);setCustomer('');setModal(false);setSaving(false);await reload();return
  }
  const nextProducts=products.map(product=>{const sold=cart.filter(line=>line.kind==='product'&&line.id===product.id).reduce((sum,line)=>sum+line.quantity,0);return sold?{...product,stock_on_hand:product.stock_on_hand-sold}:product})
  const labels=cart.map(line=>{const item=line.kind==='service'?services.find(entry=>entry.id===line.id):products.find(entry=>entry.id===line.id);return`${item?.name??'Artículo'}${line.quantity>1?` × ${line.quantity}`:''}`})
   const createdAt=new Date().toISOString()
   const record:DemoSale={id:String(1049+rows.length),customer:customer.trim()||'Venta mostrador',items:labels,barberId:barberUserId||'',barberName:sellers.find(item=>item.id===barberUserId)?.name||'Administración',total:cartTotal,method:methods.find(([value])=>value===method)?.[1]??'Efectivo',date:'Ahora',createdAt}
   store?.setProducts(nextProducts);store?.setSales([record,...(store?.sales??[])]);store?.setCashPayments(payments=>[{id:`demo-payment-${Date.now()}`,method,amount:cartTotal,created_at:createdAt},...payments]);setProducts(nextProducts);setRows(admin?[record,...rows]:[record,...rows]);setNotice(`Venta registrada para ${record.barberName}. El inventario de productos se descontó.`);setCart([]);setCustomer('');setModal(false);setSaving(false)
 }

 const itemDetails=cart.map((line,index)=>{const item=line.kind==='service'?services.find(entry=>entry.id===line.id):products.find(entry=>entry.id===line.id);return{line,item,index,price:Number(line.kind==='service'?(item as DemoService|undefined)?.price:(item as DemoProduct|undefined)?.sale_price??0)}})
 return <div className="business-module">
  <div className="page-heading-row module-page-heading"><div><div className="eyebrow">REGISTRO Y ATRIBUCIÓN</div><h1>{admin?'Ventas':'Mis servicios y ventas'}</h1><p>{admin?'Cada operación queda relacionada con el usuario que hizo el servicio o vendió el producto.':'Registra tu corte o las ventas de producto hechas por ti.'}</p></div><button className="button button-dark" onClick={()=>{setCart([]);setModal(true)}}><Plus size={16}/>{admin?'Nueva venta':'Registrar venta'}</button></div>
  {!client&&<div className="preview-banner module-demo-banner"><b>DEMO DE VENTAS</b><span>Prueba los servicios, registra productos y observa cómo baja el stock y aparece el barbero.</span></div>}
  {error&&<div className="inline-notice error-notice">{error}<button onClick={()=>setError('')}><X size={14}/></button></div>}{notice&&<div className="inline-notice"><Check size={15}/>{notice}<button onClick={()=>setNotice('')}><X size={14}/></button></div>}
  <section className="stats-grid module-stats"><article className="stat-card"><div className="stat-card-top"><span>{admin?'Ventas registradas':'Mis ventas'}</span><span className="stat-icon sage"><CircleDollarSign size={17}/></span></div><strong>{money.format(total)}</strong><small>Importe de los registros visibles</small></article><article className="stat-card"><div className="stat-card-top"><span>Servicios realizados</span><span className="stat-icon blue"><Scissors size={17}/></span></div><strong>{serviceCount}</strong><small>Con barbero asignado</small></article><article className="stat-card"><div className="stat-card-top"><span>Productos vendidos</span><span className="stat-icon clay"><ShoppingBag size={17}/></span></div><strong>{productCount}</strong><small>Existencias descontadas</small></article><article className="stat-card"><div className="stat-card-top"><span>Registros</span><span className="stat-icon slate"><Banknote size={17}/></span></div><strong>{visible.length}</strong><small>Con filtros aplicados</small></article></section>
  <section className="panel-card data-panel"><div className="panel-heading table-panel-heading"><div><h2>{admin?'Historial de ventas de la sucursal':'Historial de mis ventas'}</h2><p>{admin?'Puedes identificar quién hizo cada servicio y quién vendió cada producto.':'Solo ves las operaciones atribuidas a tu usuario.'}</p></div><CircleDollarSign size={18}/></div><div className="table-tools"><label className="search-box"><Search size={15}/><input placeholder="Buscar cliente, servicio o barbero..." value={search} onChange={event=>setSearch(event.target.value)}/></label>{admin&&<><select className="filter-select" value={filterBarber} onChange={event=>setFilterBarber(event.target.value)}><option value="">Todos los barberos</option>{sellers.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</select><select className="filter-select" value={filterType} onChange={event=>setFilterType(event.target.value)}><option value="all">Servicios y productos</option><option value="service">Servicios</option><option value="product">Productos</option></select></>}<span className="results-count">{visible.length} ventas</span></div><div className="table-scroll"><table><thead><tr><th>Fecha</th><th>Cliente y detalle</th><th>Barbero / vendedor</th><th>Pago</th><th>Estado</th><th>Total</th></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td data-label="Fecha" className="table-time">{row.date}</td><td data-label="Cliente y detalle"><b className="table-primary">{row.customer}</b><small className="table-secondary">{row.items.join(' · ')}</small></td><td data-label="Barbero / vendedor">{row.barberName}</td><td data-label="Pago">{row.method}</td><td data-label="Estado"><span className="status-tag completada">Registrada</span></td><td data-label="Total" className="table-amount">{money.format(row.total)}</td></tr>)}{loading&&<tr><td className="no-results" colSpan={6}>Cargando ventas…</td></tr>}{!loading&&visible.length===0&&<tr><td className="no-results" colSpan={6}>No hay ventas para mostrar.</td></tr>}</tbody></table></div></section>
  <p className="module-footnote">La venta se guarda como una sola operación: conserva el precio aplicado, registra quién la hizo y descuenta del stock los productos incluidos.</p>
  {modal&&<div className="modal-backdrop"><form className="modal-card sale-modal" onSubmit={submit}><div className="modal-head"><div><div className="eyebrow">NUEVA OPERACIÓN</div><h2>Registrar servicio o producto</h2><p>La venta queda vinculada al barbero. El producto vendido baja del inventario automáticamente.</p></div><button type="button" className="icon-button" onClick={()=>setModal(false)}><X size={18}/></button></div><label className="modal-field">Cliente (opcional)<input value={customer} onChange={event=>setCustomer(event.target.value)} placeholder="Nombre del cliente"/></label><label className="modal-field">{admin?'Barbero responsable / vendedor':'Barbero'}{admin?<select className="modal-select" value={seller} onChange={event=>setSeller(event.target.value)}><option value="">Venta de administración / sin barbero</option>{sellers.map(person=><option value={person.id} key={person.id}>{person.name}</option>)}</select>:<div className="readonly-value">{membership?.userId==='preview-barber-mateo'?'Mateo Rivera':'Tu usuario'}</div>}</label><div className="cart-add-line"><label className="modal-field">Tipo<select className="modal-select" value={kind} onChange={event=>{setKind(event.target.value as 'service'|'product');setItemId('')}}><option value="service">Servicio realizado</option><option value="product">Producto vendido</option></select></label><label className="modal-field">Artículo<select className="modal-select" value={itemId} onChange={event=>setItemId(event.target.value)}><option value="">Selecciona un artículo</option>{available.map(item=><option value={item.id} key={item.id}>{item.name} · {money.format(kind==='service'?Number((item as DemoService).price):Number((item as DemoProduct).sale_price))}{kind==='product'?` · stock ${(item as DemoProduct).stock_on_hand}`:''}</option>)}</select></label><label className="modal-field qty-field">Cant.<input type="number" min="1" step="1" value={quantity} onChange={event=>setQuantity(Math.max(1,Number(event.target.value)))}/></label><button type="button" className="button button-light cart-add-button" onClick={addLine}><Plus size={14}/>Agregar al detalle</button></div>
  {cart.length>0&&<div className="cart-lines">{itemDetails.map(({line,item,index,price})=><div className="cart-line" key={`${line.id}-${index}`}><span><b>{item?.name}</b><small>{line.kind==='service'?'Servicio':'Producto'} · {line.quantity} × {money.format(price)}</small></span><strong>{money.format(price*line.quantity)}</strong><button type="button" onClick={()=>setCart(cart.filter((_,i)=>i!==index))} aria-label="Quitar artículo"><Trash2 size={14}/></button></div>)}<div className="cart-total"><span>Total a cobrar</span><b>{money.format(cartTotal)}</b></div></div>}
  <label className="modal-field">Método de pago<select className="modal-select" value={method} onChange={event=>setMethod(event.target.value as typeof method)}>{methods.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>{error&&<div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="button button-light" onClick={()=>setModal(false)}>Cancelar</button><button className="button button-dark" disabled={saving||cart.length===0}><Check size={15}/>{saving?'Registrando…':'Confirmar venta'}</button></div></form></div>}
 </div>
}
