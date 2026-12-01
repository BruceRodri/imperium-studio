# Imperium Studio

El repositorio está separado en dos carpetas principales:

- `frontend/`: aplicación web instalable PWA hecha con React, TypeScript, Tailwind CSS y Supabase JS.
- `backend/`: configuración y migraciones de Supabase (PostgreSQL, Auth, reglas RLS y Edge Functions).

## Ver la interfaz

```powershell
cd frontend
pnpm install
pnpm dev
```

Vite mostrará la dirección local (normalmente `http://localhost:5173`). En desarrollo puedes revisar los paneles de servicios, ventas, productos y equipo con datos de muestra; ventas de ejemplo también actualizan el stock dentro de esa sesión. Para conectar Supabase, completa `frontend/.env` con la URL y publishable key del proyecto (puedes partir de `frontend/.env.example`).

## Backend Supabase

Instala Docker Desktop para ejecutar Supabase local. Desde `frontend/` usa `pnpm supabase:start` y `pnpm supabase:reset`; la configuración, migraciones y Edge Function están versionadas en `backend/supabase/`. Consulta [backend/README.md](backend/README.md) para conectar un proyecto remoto.

No guardes en el frontend ni en Git una clave `service_role`.

## Despliegue en Vercel

Importa el repositorio en Vercel y configura **Root Directory** como `frontend`. Vercel detecta Vite y los comandos de `frontend/package.json`; usa `pnpm install --frozen-lockfile`, `pnpm build` y `dist` si configuras esos campos manualmente. `frontend/vercel.json` incluye el rewrite para que las rutas del SPA abran directamente.

En **Project Settings → Environment Variables**, crea `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` para los entornos que usarás. Deben corresponder al mismo proyecto Supabase al que aplicaste las migraciones. Luego vuelve a desplegar para que Vite las incluya en la build.

El usuario de prueba compartido está en [`users.md`](users.md).
