# Imperium Studio

Sistema interno para barbería y servicio de uñas. Frontend React + TypeScript + Tailwind CSS, PWA instalable y backend Supabase (Auth + PostgreSQL con RLS).

## Incluye

- Roles `admin` y `barber`, acceso condicionado por sucursal.
- Estructura inicial de agenda, servicios, ventas, comisiones, productos, compras, caja, gastos y arriendos.
- Migración SQL con políticas Row Level Security; el barbero consulta sus citas y sus líneas de venta, mientras que la administración gestiona los datos de la sucursal.
- Dashboard sensible al rol e interfaz adaptable a móvil.
- PWA con aviso de actualización. El caché de la app no debe guardar respuestas privadas de Supabase.

## Desarrollo local

1. Instala Node.js 22 o superior y Docker Desktop (para Supabase local).
2. `npm install`
3. `npx supabase start` (solo si usarás Supabase local; requiere Docker).
4. `npx supabase db reset` aplica migraciones locales.
5. Para el backend remoto, copia `.env.example` a `.env.local` e ingresa URL y publishable key desde el panel de Supabase.
6. Vincula el proyecto remoto con `npm run supabase:link` y aplica las migraciones con `npm run supabase:push`.
7. `npm run dev`

`npm run build` genera la versión web instalable en `dist/`. Para desplegar, configura las mismas variables públicas en el proveedor de hosting y publica `dist/`. No agregues claves `service_role` al frontend ni al repositorio.

## Primer acceso

La primera sucursal y el primer administrador deben crearse mediante una tarea de aprovisionamiento controlada en Supabase (después de crear el usuario administrador). No se habilita el alta pública de sucursales ni de miembros desde el navegador. El panel no mostrará datos reales hasta configurar el proyecto, aplicar la migración y asignar una membresía.

## Estado

La estructura y navegación inicial están preparadas. Los módulos de agenda, venta y CRUD todavía son espacios de interfaz; antes de operar el negocio hay que implementar sus formularios y conectar las funciones transaccionales (especialmente ventas y movimientos de inventario).
