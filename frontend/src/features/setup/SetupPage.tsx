import { ArrowUpRight, Database, KeyRound, Smartphone } from 'lucide-react'
import { Link } from 'react-router-dom'

export function SetupPage() {
  return (
    <main className="setup-screen">
      <img className="setup-mark mercier-setup-logo" src="/mercier-logo.png" alt="Mercier Barberi" />
      <div className="eyebrow">PROYECTO PREPARADO</div>
      <h1>Conectemos tu espacio de trabajo.</h1>
      <p className="setup-copy">La estructura de Mercier Barberi ya está lista. Para activar el inicio de sesión y guardar la información real, falta conectar un proyecto de Supabase.</p>
      <div className="setup-steps">
        <div><span><Database size={18} /></span><b>1. Crear el proyecto Supabase</b><small>Base de datos, usuarios e inventario.</small></div>
        <div><span><KeyRound size={18} /></span><b>2. Añadir las claves públicas</b><small>En el archivo local <code>.env.local</code>.</small></div>
        <div><span><Smartphone size={18} /></span><b>3. Instalar y usar</b><small>Desde el navegador del celular o computadora.</small></div>
      </div>
      <a className="button button-dark" href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">Abrir Supabase <ArrowUpRight size={16} /></a>
      {import.meta.env.DEV && <Link className="button preview-button" to="/preview">Ver vista previa de la interfaz <ArrowUpRight size={16} /></Link>}
      <p className="setup-footnote">No se muestran datos de prueba como si fueran datos reales.</p>
    </main>
  )
}
