import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const passwordAlphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return respond({ error: 'Método no permitido' }, 405)

  try {
    const authorization = request.headers.get('Authorization')
    const url = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!authorization || !url || !anonKey || !serviceRoleKey) {
      return respond({ error: 'Falta configuración de Supabase o sesión.' }, 401)
    }

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: { user }, error: authError } = await userClient.auth.getUser()
    if (authError || !user) return respond({ error: 'Sesión no válida.' }, 401)

    const body = await request.json()
    const action = String(body.action ?? '')
    const branchId = String(body.branch_id ?? '')
    const barberId = String(body.user_id ?? '')
    if (!branchId || !barberId || !['get_email', 'update', 'reset_password'].includes(action)) {
      return respond({ error: 'Solicitud incompleta.' }, 400)
    }

    const adminClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: adminMembership, error: adminError } = await adminClient
      .from('branch_memberships')
      .select('role,is_active')
      .eq('branch_id', branchId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (adminError || adminMembership?.role !== 'admin' || !adminMembership.is_active) {
      return respond({ error: 'Solo el administrador activo de esta sucursal puede gestionar barberos.' }, 403)
    }

    const { data: barberMembership, error: barberError } = await adminClient
      .from('branch_memberships')
      .select('user_id')
      .eq('branch_id', branchId)
      .eq('user_id', barberId)
      .eq('role', 'barber')
      .maybeSingle()
    if (barberError || !barberMembership) {
      return respond({ error: 'El barbero no pertenece a esta sucursal.' }, 404)
    }

    if (action === 'get_email') {
      const { data: targetResult, error: targetReadError } = await adminClient.auth.admin.getUserById(barberId)
      if (targetReadError || !targetResult.user) return respond({ error: 'No se encontró la cuenta del barbero.' }, 404)
      return respond({ email: targetResult.user.email ?? '' })
    }

    if (action === 'update') {
      const fullName = String(body.full_name ?? '').trim()
      const phone = String(body.phone ?? '').trim()
      if (fullName.length < 2 || fullName.length > 100 || !/^\d{10}$/.test(phone)) {
        return respond({ error: 'Escribe el nombre completo y un celular de exactamente 10 dígitos, solo números.' }, 400)
      }

      const { data: profile, error: profileReadError } = await adminClient
        .from('profiles')
        .select('full_name,phone,must_change_password')
        .eq('user_id', barberId)
        .maybeSingle()
      if (profileReadError || !profile) return respond({ error: 'No se encontró el perfil del barbero.' }, 404)

      const { data: targetResult, error: targetReadError } = await adminClient.auth.admin.getUserById(barberId)
      if (targetReadError || !targetResult.user) return respond({ error: 'No se encontró la cuenta del barbero.' }, 404)
      const oldMetadata = targetResult.user.user_metadata ?? {}

      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(barberId, {
        user_metadata: { ...oldMetadata, full_name: fullName, phone },
      })
      if (authUpdateError) return respond({ error: authUpdateError.message }, 400)

      const { error: profileUpdateError } = await adminClient.from('profiles').update({
        full_name: fullName,
        phone,
      }).eq('user_id', barberId)
      if (profileUpdateError) {
        const { error: rollbackError } = await adminClient.auth.admin.updateUserById(barberId, { user_metadata: oldMetadata })
        return respond({
          error: rollbackError
            ? `No se pudo guardar el perfil y tampoco revertir los datos de cuenta: ${profileUpdateError.message}`
            : `No se pudo guardar el perfil; se revirtieron los datos de cuenta: ${profileUpdateError.message}`,
        }, 500)
      }
      return respond({ ok: true })
    }

    const temporaryPassword = generateTemporaryPassword()
    const { error: passwordError } = await adminClient.auth.admin.updateUserById(barberId, { password: temporaryPassword })
    if (passwordError) return respond({ error: passwordError.message }, 400)

    // Auth's password-change trigger clears this flag; set it after saving the temporary password.
    const { error: flagError } = await adminClient.from('profiles')
      .update({ must_change_password: true })
      .eq('user_id', barberId)
    if (flagError) return respond({ error: `La clave temporal se guardó, pero no se pudo exigir el cambio al ingresar: ${flagError.message}` }, 500)

    return respond({ temporary_password: temporaryPassword })
  } catch (error) {
    return respond({ error: error instanceof Error ? error.message : 'Error inesperado.' }, 500)
  }
})

function generateTemporaryPassword() {
  const random = new Uint8Array(24)
  crypto.getRandomValues(random)
  return Array.from(random, value => passwordAlphabet[value]).join('')
}

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}
