import { useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import type { Session } from '@supabase/supabase-js'
import { createSupabaseClient } from '../../lib/supabase/client'
import type { AppRole, BranchMembership } from '../../lib/supabase/types'
import { AuthContext, type AuthContextValue } from './auth-context'

export function AuthProvider({ children }: PropsWithChildren) {
  const client = useMemo(createSupabaseClient, [])
  const [session, setSession] = useState<Session | null>(null)
  const [membership, setMembership] = useState<BranchMembership | null>(null)
  const [loading, setLoading] = useState(Boolean(client))

  const loadMembership = useCallback(async (activeSession: Session | null) => {
    if (!client || !activeSession) {
      setMembership(null)
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error } = await client
      .from('branch_memberships')
      .select('branch_id, role, branches(id, name, timezone)')
      .eq('user_id', activeSession.user.id)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle()

    if (error) console.error('No se pudo cargar el acceso a la sucursal:', error.message)
    const branch = Array.isArray(data?.branches) ? data.branches[0] : data?.branches
    setMembership(data && branch ? {
      branchId: data.branch_id,
      branchName: branch.name,
      timezone: branch.timezone || 'America/Guayaquil',
      role: data.role as AppRole,
      userId: activeSession.user.id,
    } : null)
    setLoading(false)
  }, [client])

  useEffect(() => {
    if (!client) return
    let mounted = true
    client.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      void loadMembership(data.session)
    })
    const { data: subscription } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setSession(nextSession)
      void loadMembership(nextSession)
    })
    return () => {
      mounted = false
      subscription.subscription.unsubscribe()
    }
  }, [client, loadMembership])

  const value: AuthContextValue = {
    client,
    loading,
    session,
    membership,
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
