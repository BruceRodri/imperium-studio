import { useEffect, useState, type FormEvent } from 'react'
import { Check, Clock3, Pencil, Plus, Scissors, Search, ToggleLeft, ToggleRight, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { useDemoStore, type DemoService } from '../shared/demo-store'

type Service = DemoService
const currency = new Intl.NumberFormat('es-EC',{style:'currency',currency:'USD'})

export function ServicesPage(){
  const {client,membership}=useAuth()
  const demo=useDemoStore()
  const admin=membership?.role==='admin'
  const [services,setServices]=useState<Service[]>([])
  const [search,setSearch]=useState('')
  const [editing,setEditing]=useState<Service|null>(null)
  const [modal,setModal]=useState(false)
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(Boolean(client))
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')

  useEffect(()=>{
    if(!client){setServices(demo?.services??[]);setLoading(false);return}
    if(!membership)return
    let live=true
    void client.from('services').select('id,name,price,duration_minutes,is_active').eq('branch_id',membership.branchId).order('name').then(({data,error:loadError})=>{
      if(!live)return
      if(loadError)setError(loadError.message)
      setServices((data??[]) as Service[])
      setLoading(false)
    })
    return()=>{live=false}
  },[client,membership,demo?.services])

  const visible=services.filter(service=>`${service.name} ${service.duration_minutes}`.toLowerCase().includes(search.toLowerCase()))

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!membership)return
    const form=new FormData(event.currentTarget)
    const values={name:String(form.get('name')).trim(),price:Number(form.get('price')),duration_minutes:Number(form.get('duration'))}
    if(!values.name||values.price<0||values.duration_minutes<5){setError('Revisa el nombre, precio y duración.');return}
    setSaving(true);setError('')
    if(client){
      const response=editing
        ? await client.from('services').update(values).eq('id',editing.id).eq('branch_id',membership.branchId)
        : await client.from('services').insert({...values,branch_id:membership.branchId})
      if(response.error){setError(response.error.message);setSaving(false);return}
      const {data}=await client.from('services').select('id,name,price,duration_minutes,is_active').eq('branch_id',membership.branchId).order('name')
      setServices((data??[]) as Service[])
    }else{
      const record:Service={id:editing?.id??`demo-svc-${Date.now()}`,...values,is_active:editing?.is_active??true}
      const next=editing?services.map(item=>item.id===editing.id?record:item):[record,...services]
      setServices(next);demo?.setServices(next)
    }
    setModal(false);setEditing(null);setSaving(false);setMessage(editing?'Servicio actualizado.':'Servicio creado y disponible para registrar ventas.')
  }

  async function toggle(service:Service){
    if(!membership)return
    const active=!service.is_active
    if(client){
      const {error:saveError}=await client.from('services').update({is_active:active}).eq('id',service.id).eq('branch_id',membership.branchId)
      if(saveError){setError(saveError.message);return}
    }
    const next=services.map(item=>item.id===service.id?{...item,is_active:active}:item)
    setServices(next);demo?.setServices(next);setMessage(active?'Servicio reactivado.':'Servicio desactivado; se conserva en el historial de ventas.')
  }

  if(!admin)return <div className="screen-center"><div className="notice-card"><b>Solo administración puede editar los servicios y precios.</b><p>Los servicios activos están disponibles al registrar un corte.</p></div></div>
  return <div className="business-module">
    <div className="page-heading-row module-page-heading"><div><div className="eyebrow">CATÁLOGO DEL NEGOCIO</div><h1>Servicios</h1><p>Define qué trabajos se pueden registrar y cuánto cuestan.</p></div><button className="button button-dark" onClick={()=>{setEditing(null);setModal(true)}}><Plus size={16}/>Nuevo servicio</button></div>
    {!client&&<div className="preview-banner module-demo-banner"><b>DEMO DE INTERFAZ</b><span>En esta vista puedes crear, editar y desactivar servicios de ejemplo.</span></div>}
    {error&&<div className="inline-notice error-notice">{error}<button onClick={()=>setError('')}><X size={14}/></button></div>}{message&&<div className="inline-notice"><Check size={15}/>{message}<button onClick={()=>setMessage('')}><X size={14}/></button></div>}
    <section className="stats-grid module-stats"><article className="stat-card"><span>Servicios activos</span><strong>{services.filter(item=>item.is_active).length}</strong><small>Disponibles al registrar ventas</small></article><article className="stat-card"><span>Desactivados</span><strong>{services.filter(item=>!item.is_active).length}</strong><small>Conservados por historial</small></article><article className="stat-card"><span>Precio promedio</span><strong>{currency.format(services.filter(item=>item.is_active).reduce((sum,item)=>sum+Number(item.price),0)/(services.filter(item=>item.is_active).length||1))}</strong><small>Servicios activos</small></article><article className="stat-card"><span>Duración media</span><strong>{Math.round(services.filter(item=>item.is_active).reduce((sum,item)=>sum+item.duration_minutes,0)/(services.filter(item=>item.is_active).length||1))} min</strong><small>Para organizar la agenda</small></article></section>
    <section className="panel-card data-panel"><div className="panel-heading table-panel-heading"><div><h2>Catálogo de servicios</h2><p>Los precios se copian a la venta al momento de registrar cada trabajo.</p></div><Scissors size={18}/></div><div className="table-tools"><label className="search-box"><Search size={15}/><input placeholder="Buscar servicio..." value={search} onChange={event=>setSearch(event.target.value)}/></label><span className="results-count">{visible.length} servicios</span></div><div className="table-scroll"><table><thead><tr><th>Servicio</th><th>Duración</th><th>Precio</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{visible.map(item=><tr key={item.id}><td data-label="Servicio"><b className="table-primary">{item.name}</b><small className="table-secondary">{item.is_active?'Disponible para venta':'No se ofrece actualmente'}</small></td><td data-label="Duración"><span className="service-duration"><Clock3 size={13}/>{item.duration_minutes} min</span></td><td data-label="Precio" className="table-amount">{currency.format(Number(item.price))}</td><td data-label="Estado"><span className={`status-tag ${item.is_active?'disponible':'agotado'}`}>{item.is_active?'Activo':'Desactivado'}</span></td><td data-label="Acciones"><div className="service-actions"><button className="row-action" onClick={()=>{setEditing(item);setModal(true)}}><Pencil size={13}/>Editar</button><button className="row-action" onClick={()=>void toggle(item)}>{item.is_active?<ToggleRight size={16}/>:<ToggleLeft size={16}/ >}{item.is_active?'Desactivar':'Reactivar'}</button></div></td></tr>)}{!loading&&visible.length===0&&<tr><td className="no-results" colSpan={5}>Aún no hay servicios. Agrega el primero para incluirlo en las ventas.</td></tr>}{loading&&<tr><td colSpan={5} className="no-results">Cargando servicios…</td></tr>}</tbody></table></div></section>
    {!client&&<p className="module-footnote">Al desactivar un servicio deja de aparecer en ventas nuevas; las ventas anteriores conservan el nombre y precio registrados.</p>}
    {modal&&<div className="modal-backdrop"><form className="modal-card" onSubmit={save}><div className="modal-head"><div><div className="eyebrow">CATÁLOGO</div><h2>{editing?'Editar servicio':'Nuevo servicio'}</h2><p>El precio y duración se usarán en agenda y ventas.</p></div><button type="button" className="icon-button" onClick={()=>setModal(false)}><X size={18}/></button></div><label className="modal-field">Nombre del servicio<input name="name" defaultValue={editing?.name??''} placeholder="Ej. Corte + barba" required/></label><div className="field-pair"><label className="modal-field">Precio (USD)<input name="price" type="number" min="0" step="0.01" defaultValue={editing?.price??''} placeholder="12.00" required/></label><label className="modal-field">Duración (minutos)<input name="duration" type="number" min="5" step="5" defaultValue={editing?.duration_minutes??30} required/></label></div>{error&&<div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="button button-light" onClick={()=>setModal(false)}>Cancelar</button><button className="button button-dark" disabled={saving}><Check size={15}/>{saving?'Guardando…':'Guardar servicio'}</button></div></form></div>}
  </div>
}
