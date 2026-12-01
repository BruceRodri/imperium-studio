import { ArrowUpRight, CalendarDays, ChartNoAxesCombined, KeyRound, Package, Receipt, Settings, Users, Wallet } from 'lucide-react'

const icons = { calendar: CalendarDays, receipt: Receipt, box: Package, users: Users, wallet: Wallet, key: KeyRound, chart: ChartNoAxesCombined, settings: Settings }
type Props = { title: string; subtitle: string; icon: keyof typeof icons }

export function ModulePage({ title, subtitle, icon }: Props) {
  const Icon = icons[icon]
  return <div className="module-page">
    <div className="page-heading-row"><div><div className="eyebrow">ADMINISTRACIÓN</div><h1>{title}</h1><p>{subtitle}</p></div></div>
    <section className="module-intro panel-card"><div className="module-icon"><Icon size={25} /></div><div><h2>Este módulo ya tiene su espacio.</h2><p>La estructura de navegación y permisos está preparada. Aquí conectaremos los registros reales de Supabase.</p></div></section>
    <section className="module-setup panel-card"><div className="module-setup-top"><span className="setup-chip">SIGUIENTE PASO</span><ArrowUpRight size={17} /></div><h3>Conectar datos y acciones</h3><p>En este apartado se integrarán las búsquedas, filtros, formularios y acciones permitidas para tu rol.</p></section>
  </div>
}
