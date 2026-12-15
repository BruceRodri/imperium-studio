# Backend Supabase

La infraestructura de Supabase como código está en `backend/supabase/`:

- `config.toml`: proyecto local, API, Auth y puertos.
- `migrations/`: esquema, funciones SQL y políticas RLS.
- `functions/create-admin/`: Edge Function para crear administradores con validación de permisos.
- `functions/create-barber/`: Edge Function para crear cuentas de barberos con verificación de sesión y rol administrador.
- `functions/manage-barber/`: Edge Function para actualizar y administrar cuentas del equipo con validación de permisos.
- `seed.sql`: datos opcionales para desarrollo local.

## Desarrollo local

Requiere Docker Desktop. Ejecuta desde `frontend/`:

```powershell
pnpm install
pnpm supabase:start
pnpm supabase:reset
```

El reset aplica las migraciones y carga `seed.sql` si contiene datos. La app local usa las credenciales impresas por `supabase start`; guárdalas en `frontend/.env` como `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Conectar un proyecto remoto

1. Crea un proyecto en Supabase Dashboard y copia su URL y publishable key a `frontend/.env` (puedes partir de `frontend/.env.example`). Nunca pongas una `service_role` o secret key en el frontend.
2. Desde `frontend/`, vincula el proyecto con su referencia:

   ```powershell
   pnpm supabase:link
   ```

   La CLI pedirá la referencia del proyecto y, si corresponde, la contraseña de la base.
3. Revisa las migraciones pendientes y publícalas:

   ```powershell
   pnpm supabase:push
   ```

4. Despliega las funciones de administración del equipo cuando vayas a usarlas:

   ```powershell
   pnpm exec supabase --workdir ../backend functions deploy create-admin
   pnpm supabase:deploy-create-barber
   pnpm exec supabase --workdir ../backend functions deploy manage-barber
   ```

La app usa `@supabase/supabase-js` para Auth y consultas. Servicios, ventas, productos, membresías y barberos consumen tablas y RPC protegidas por RLS. Para registrar el primer administrador, crea el usuario en Authentication y asígnale su membresía `admin` desde SQL Editor con acceso al Dashboard; no se exponen claves privilegiadas en el cliente.

`record_sale` guarda el precio vigente como snapshot, atribuye cada línea al barbero y descuenta el inventario en la misma transacción. `create_product` y `adjust_inventory` escriben en el libro de movimientos. La baja de barberos es lógica para conservar el historial.
