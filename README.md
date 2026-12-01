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

## Flujo GitHub: `staging` → `main`

Trabaja y sube cambios a `staging`. El workflow `.github/workflows/deploy.yml` avanza `main` solo cuando `staging` contiene a `main` (fast-forward); después aplica migraciones y despliega `create-barber` en Supabase, y publica el frontend en Vercel. Los pushes directos a `main` también despliegan. Si las ramas divergen, el workflow se detiene sin sobrescribir `main`; integra `main` en `staging` y vuelve a subir. Si faltan secrets de despliegue, compila el frontend, deja una advertencia y omite Supabase/Vercel hasta que estén configurados.

En **GitHub → Settings → Secrets and variables → Actions**, configura estos repository secrets:

- `SUPABASE_ACCESS_TOKEN`: token de acceso Supabase con permisos para migraciones y Edge Functions.
- `SUPABASE_PROJECT_REF`: referencia del proyecto remoto.
- `SUPABASE_DB_PASSWORD`: contraseña de la base de datos del proyecto.
- `VERCEL_TOKEN`, `VERCEL_ORG_ID` y `VERCEL_PROJECT_ID`: credenciales del proyecto Vercel.

En Vercel, configura también `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` como variables de producción. El workflow importa esas variables antes de compilar. Habilita permiso de escritura de `GITHUB_TOKEN` para Actions; no protejas `main` con reglas que bloqueen el push automático de la rama `staging`.
