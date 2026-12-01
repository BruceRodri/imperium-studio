# Imperium Studio

El repositorio está separado en dos carpetas principales:

- `frontend/`: aplicación web instalable PWA hecha con React, TypeScript, Tailwind CSS y Supabase JS.
- `backend/`: configuración y migraciones de Supabase (PostgreSQL, Auth y reglas RLS).

## Ver la interfaz

```powershell
cd frontend
npm install
npm run dev
```

Vite mostrará la dirección local (normalmente `http://localhost:5173`). En desarrollo se abre un dashboard de muestra con datos ficticios para revisar el diseño; el inicio de sesión y los módulos con datos reales requieren URL y publishable key en `frontend/.env.local`.

## Backend Supabase

Instala Docker Desktop para ejecutar Supabase local. Desde la carpeta `frontend` puedes usar `npm run supabase:start` y `npm run supabase:reset`; la configuración está en `backend/supabase/`. Consulta [backend/README.md](backend/README.md) para conectar un proyecto remoto.

No guardes en el frontend ni en Git una clave `service_role`.
