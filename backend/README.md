# Backend Supabase

La configuración vive en `backend/supabase/`:

- `config.toml`: configuración local de Supabase CLI.
- `migrations/`: esquema SQL y políticas RLS para los roles `admin` y `barber`.
- `seed.sql`: reservado para datos de desarrollo.

Desde `frontend/`, ejecuta `npm run supabase:start` y luego `npm run supabase:reset` para iniciar la base local (necesita Docker Desktop).

Para Supabase remoto, ejecuta desde `frontend/` `npm run supabase:link` y `npm run supabase:push`. Copia `frontend/.env.example` a `frontend/.env.local` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.

El esquema ya contempla sucursales, usuarios, servicios, agenda, ventas, pagos, productos, compras, inventario, caja, gastos y espacios arrendados. Las pantallas CRUD y las operaciones de negocio aún deben implementarse antes del uso diario.
