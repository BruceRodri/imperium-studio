# Imperium Studio

El repositorio está separado en dos carpetas principales:

- `frontend/`: aplicación web instalable PWA hecha con React, TypeScript, Tailwind CSS y Supabase JS.
- `backend/`: configuración y migraciones de Supabase (PostgreSQL, Auth, reglas RLS y Edge Functions).

## Ver la interfaz

```powershell
cd frontend
npm install
npm run dev
```

Vite mostrará la dirección local (normalmente `http://localhost:5173`). En desarrollo puedes revisar los paneles de servicios, ventas, productos y equipo con datos de muestra; ventas de ejemplo también actualizan el stock dentro de esa sesión. El inicio de sesión y los datos reales requieren URL y publishable key en `frontend/.env.local`.

## Backend Supabase

Instala Docker Desktop para ejecutar Supabase local. Desde la carpeta `frontend` puedes usar `npm run supabase:start` y `npm run supabase:reset`; la configuración está en `backend/supabase/`. Consulta [backend/README.md](backend/README.md) para conectar un proyecto remoto.

No guardes en el frontend ni en Git una clave `service_role`.
