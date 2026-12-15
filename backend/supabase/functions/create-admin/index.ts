import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const passwordAlphabet = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!_-'

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return respond({ ok: true })
  if (request.method !== 'POST') return respond({ error: 'Método no permitido.' }, 405)

  try {
    const authorization = request.headers.get('Authorization')
    const url = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const creationPassword = Deno.env.get('ADMIN_CREATION_PASSWORD')
    if (!authorization || !url || !anonKey || !serviceRoleKey || !creationPassword) {
      return respond({ error: 'Falta configuración de sesión o de acceso seguro.' }, 503)
    }

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: { user }, error: authError } = await userClient.auth.getUser()
    if (authError || !user) return respond({ error: 'Tu sesión no es válida. Inicia sesión otra vez.' }, 401)

    const body = await request.json()
    const branchId = String(body.branch_id ?? '')
    const action = String(body.action ?? '')
    const suppliedPassword = String(body.access_password ?? '')
    if (!branchId || !['verify', 'create'].includes(action)) return respond({ error: 'Solicitud incompleta.' }, 400)

    const adminClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: membership, error: membershipError } = await adminClient
      .from('branch_memberships')
      .select('role,is_active')
      .eq('branch_id', branchId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (membershipError || membership?.role !== 'admin' || !membership.is_active) {
      return respond({ error: 'Solo un administrador activo puede añadir administradores.' }, 403)
    }
    if (suppliedPassword !== creationPassword) return respond({ error: 'La contraseña de autorización no es correcta.' }, 403)
    if (action === 'verify') return respond({ ok: true })

    const fullName = String(body.full_name ?? '').trim()
    const email = String(body.email ?? '').trim().toLowerCase()
    if (fullName.length < 2 || fullName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return respond({ error: 'Escribe un nombre completo y un correo válido.' }, 400)
    }

    const temporaryPassword = generateTemporaryPassword()
    const { data: account, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    })
    let targetUserId = account.user?.id ?? ''
    let existingAccount = false
    let oldMetadata: Record<string, unknown> | null = null
    if (createError) {
      const duplicateEmail = createError.code === 'email_exists' || /already (?:been )?registered|already exists/i.test(createError.message)
      if (!duplicateEmail) return respond({ error: createError.message || 'No se pudo crear la cuenta.' }, 400)
      const { data: users, error: usersError } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 })
      if (usersError) return respond({ error: `El correo ya tiene una cuenta, pero no pudimos localizarla: ${usersError.message}` }, 400)
      const existingUser = users.users.find(candidate => candidate.email?.toLowerCase() === email)
      if (!existingUser) return respond({ error: 'El correo ya tiene una cuenta, pero no pudimos localizarla. Verifica el correo e inténtalo de nuevo.' }, 404)
      targetUserId = existingUser.id
      existingAccount = true
      oldMetadata = (existingUser.user_metadata ?? {}) as Record<string, unknown>
    }
    if (!targetUserId) return respond({ error: 'No se pudo localizar la cuenta creada.' }, 500)

    const { data: previousProfile, error: previousProfileError } = await adminClient.from('profiles')
      .select('full_name').eq('user_id', targetUserId).maybeSingle()
    if (previousProfileError) {
      if (!existingAccount) await adminClient.auth.admin.deleteUser(targetUserId)
      return respond({ error: `No se pudo comprobar el perfil: ${previousProfileError.message}` }, 400)
    }
    const { data: previousMembership, error: previousMembershipError } = await adminClient.from('branch_memberships')
      .select('role,is_active').eq('branch_id', branchId).eq('user_id', targetUserId).maybeSingle()
    if (previousMembershipError) {
      if (!existingAccount) await adminClient.auth.admin.deleteUser(targetUserId)
      return respond({ error: `No se pudo comprobar el acceso actual: ${previousMembershipError.message}` }, 400)
    }

    const { error: profileError } = await adminClient.from('profiles').upsert({ user_id: targetUserId, full_name: fullName })
    if (profileError) {
      if (!existingAccount) await adminClient.auth.admin.deleteUser(targetUserId)
      return respond({ error: `No se pudo guardar el perfil: ${profileError.message}` }, 400)
    }

    if (existingAccount) {
      const { error: metadataError } = await adminClient.auth.admin.updateUserById(targetUserId, {
        user_metadata: { ...(oldMetadata ?? {}), full_name: fullName },
      })
      if (metadataError) {
        if (previousProfile) await adminClient.from('profiles').update({ full_name: previousProfile.full_name }).eq('user_id', targetUserId)
        else await adminClient.from('profiles').delete().eq('user_id', targetUserId)
        return respond({ error: `No se pudo actualizar el nombre de la cuenta: ${metadataError.message}` }, 400)
      }
    }

    const { error: membershipInsertError } = await adminClient.from('branch_memberships').upsert({
      branch_id: branchId,
      user_id: targetUserId,
      role: 'admin',
      is_active: true,
    }, { onConflict: 'branch_id,user_id' })
    if (membershipInsertError) {
      if (existingAccount && oldMetadata) await adminClient.auth.admin.updateUserById(targetUserId, { user_metadata: oldMetadata })
      if (previousProfile) await adminClient.from('profiles').update({ full_name: previousProfile.full_name }).eq('user_id', targetUserId)
      else await adminClient.from('profiles').delete().eq('user_id', targetUserId)
      if (!existingAccount) await adminClient.auth.admin.deleteUser(targetUserId)
      return respond({ error: membershipInsertError.message }, 400)
    }

    return respond({ user_id: targetUserId, existing_account: existingAccount, ...(!existingAccount ? { temporary_password: temporaryPassword } : {}) })
  } catch (error) {
    return respond({ error: error instanceof Error ? error.message : 'No se pudo completar la operación.' }, 500)
  }
})

function generateTemporaryPassword() {
  const random = new Uint8Array(28)
  crypto.getRandomValues(random)
  return Array.from(random, value => passwordAlphabet[value % passwordAlphabet.length]).join('')
}

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}
