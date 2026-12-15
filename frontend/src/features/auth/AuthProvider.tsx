import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import type { Session } from '@supabase/supabase-js'
import { createSupabaseClient } from '../../lib/supabase/client'
import type { AppRole, BranchMembership } from '../../lib/supabase/types'
import { AuthContext, type AuthContextValue } from './auth-context'

export function AuthProvider({ children }: PropsWithChildren) {
  const client = useMemo(createSupabaseClient, [])
  const [session, setSession] = useState<Session | null>(null)
  const currentSessionRef = useRef<Session | null>(null)
  const membershipUserIdRef = useRef<string | null>(null)
  const membershipRequestRef = useRef(0)
  const [membership, setMembership] = useState<BranchMembership | null>(null)
  const [mustChangePassword, setMustChangePassword] = useState(false)
  const [loading, setLoading] = useState(Boolean(client))

  const loadMembership = useCallback(async (activeSession: Session | null) => {
    const requestId = ++membershipRequestRef.current
    if (!client || !activeSession) {
      membershipUserIdRef.current = null
      setMembership(null)
      setMustChangePassword(false)
      setLoading(false)
      return
    }
    // Keep the mounted app visible when Supabase re-emits the current session
    // after a tab becomes active. Only block for the first load or a new user.
    if (membershipUserIdRef.current !== activeSession.user.id) setLoading(true)
    const { data, error } = await client
      .from('branch_memberships')
      .select('branch_id, role, branches(id, name, timezone)')
      .eq('user_id', activeSession.user.id)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle()

    if (requestId !== membershipRequestRef.current) return

    if (error) console.error('No se pudo cargar el acceso a la sucursal:', error.message)
    const branch = Array.isArray(data?.branches) ? data.branches[0] : data?.branches
    setMembership(data && branch ? {
      branchId: data.branch_id,
      branchName: branch.name,
      timezone: branch.timezone || 'America/Guayaquil',
      role: data.role as AppRole,
      userId: activeSession.user.id,
    } : null)
    if (data?.role === 'barber') {
      const { data: profile, error: profileError } = await client.from('profiles').select('must_change_password').eq('user_id', activeSession.user.id).maybeSingle()
      if (requestId !== membershipRequestRef.current) return
      if (profileError) console.error('No se pudo comprobar el cambio de contraseña requerido:', profileError.message)
      setMustChangePassword(Boolean(profile?.must_change_password))
    } else {
      setMustChangePassword(false)
    }
    membershipUserIdRef.current = activeSession.user.id
    setLoading(false)
  }, [client])

  const refreshPasswordRequirement = useCallback(async (activeSession: Session) => {
    if (!client) return
    const { data, error } = await client.from('profiles')
      .select('must_change_password')
      .eq('user_id', activeSession.user.id)
      .maybeSingle()
    if (!error) setMustChangePassword(Boolean(data?.must_change_password))
  }, [client])

  useEffect(() => {
    if (!client) return
    let mounted = true
    client.auth.getSession().then(({ data }) => {
      if (!mounted) return
      currentSessionRef.current = data.session
      setSession(data.session)
      void loadMembership(data.session)
    })
    const { data: subscription } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return
      if (event === 'TOKEN_REFRESHED' && currentSessionRef.current?.user.id === nextSession?.user.id) {
        currentSessionRef.current = nextSession
        setSession(nextSession)
        if (nextSession) void refreshPasswordRequirement(nextSession)
        return
      }
      currentSessionRef.current = nextSession
      setSession(nextSession)
      void loadMembership(nextSession)
    })
    const refreshBranchMembership = () => {
      const activeSession = currentSessionRef.current
      if (activeSession) void loadMembership(activeSession)
    }
    window.addEventListener('mercier:branch-settings-updated', refreshBranchMembership)
    return () => {
      mounted = false
      window.removeEventListener('mercier:branch-settings-updated', refreshBranchMembership)
      subscription.subscription.unsubscribe()
    }
  }, [client, loadMembership, refreshPasswordRequirement])

  const value: AuthContextValue = {
    client,
    loading,
    session,
    membership,
    mustChangePassword,
    signIn: async (email, password) => {
      if (!client) throw new Error('Configura Supabase antes de iniciar sesión.')
      const { error } = await client.auth.signInWithPassword({ email, password })
      if (error) throw error
    },
    signOut: async () => {
      if (!client) return
      const { error } = await client.auth.signOut()
      if (error) throw error
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
