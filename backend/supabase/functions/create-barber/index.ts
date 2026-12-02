import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return respond({ error: 'Método no permitido' }, 405)

  try {
    const authorization = request.headers.get('Authorization')
    const url = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!authorization || !url || !anonKey || !serviceRoleKey) return respond({ error: 'Falta configuración de Supabase o sesión.' }, 401)

    const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } })
    const { data: { user }, error: authError } = await userClient.auth.getUser()
    if (authError || !user) return respond({ error: 'Sesión no válida.' }, 401)

    const body = await request.json()
    const branchId = String(body.branch_id || '')
    const fullName = String(body.full_name || '').trim()
    const email = String(body.email || '').trim().toLowerCase()
    const phone = String(body.phone || '').trim()
    const normalizedPhone = phone.replace(/\D/g, '')
    if (!branchId || !fullName || !email || normalizedPhone.length !== 10) {
      return respond({ error: 'Revisa sucursal, nombre, correo y celular (debe tener 10 dígitos).' }, 400)
    }

    const adminClient = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: adminMembership, error: membershipError } = await adminClient
      .from('branch_memberships').select('role,is_active').eq('branch_id', branchId).eq('user_id', user.id).maybeSingle()
    if (membershipError || !adminMembership?.is_active || adminMembership.role !== 'admin') {
      return respond({ error: 'Solo el administrador activo de esta sucursal puede crear barberos.' }, 403)
    }

    const { data: account, error: createError } = await adminClient.auth.admin.createUser({
      email, password: normalizedPhone, email_confirm: true, user_metadata: { full_name: fullName, phone: normalizedPhone },
    })
    if (createError || !account.user) return respond({ error: createError?.message || 'No se pudo crear la cuenta.' }, 400)

    const { error: insertError } = await adminClient.from('branch_memberships').insert({
      branch_id: branchId, user_id: account.user.id, role: 'barber', is_active: true,
    })
    if (insertError) {
      await adminClient.auth.admin.deleteUser(account.user.id)
      return respond({ error: insertError.message }, 400)
    }
    const { error: profileError } = await adminClient.from('profiles').upsert({
      user_id: account.user.id, full_name: fullName, phone: normalizedPhone,
    })
    if (profileError) {
      await adminClient.from('branch_memberships').delete().eq('branch_id', branchId).eq('user_id', account.user.id)
      await adminClient.auth.admin.deleteUser(account.user.id)
      return respond({ error: profileError.message }, 400)
    }
    return respond({ user_id: account.user.id, message: 'Cuenta de barbero creada.' }, 200)
  } catch (error) {
    return respond({ error: error instanceof Error ? error.message : 'Error inesperado.' }, 500)
  }
})

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}
