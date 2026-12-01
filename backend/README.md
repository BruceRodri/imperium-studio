# Backend Supabase

La configuración vive en `backend/supabase/`:

- `config.toml`: configuración local de Supabase CLI.
- `migrations/`: esquema SQL y políticas RLS para los roles `admin` y `barber`.
- `functions/create-barber/`: creación segura de cuentas de barbero; comprueba que quien la crea sea admin de la sucursal.
- `seed.sql`: reservado para datos de desarrollo.

Desde `frontend/`, ejecuta `npm run supabase:start` y luego `npm run supabase:reset` para iniciar la base local (necesita Docker Desktop).

Para Supabase remoto, ejecuta desde `frontend/` `npm run supabase:link` y `npm run supabase:push`. Copia `frontend/.env.example` a `frontend/.env.local` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.

Despliega el alta directa de barberos con `npm run supabase:deploy-create-barber` después de vincular el proyecto. El administrador define una contraseña temporal y se la comparte al barbero por privado.

La función `record_sale` guarda el precio vigente como snapshot, atribuye cada línea al barbero y descuenta los productos del inventario en la misma transacción. `create_product` y `adjust_inventory` escriben en el libro de movimientos. Para dar de baja a un barbero, se marca `branch_memberships.is_active = false`; la política SQL revoca el borrado físico de membresías y conserva ventas y citas históricas.

El esquema contempla sucursales, usuarios, servicios, agenda, ventas, pagos, productos, compras, inventario, caja, gastos y espacios arrendados. La interfaz demo deja revisar servicios, ventas, productos y equipo sin una cuenta; los demás módulos aún necesitan integración antes de uso diario.
