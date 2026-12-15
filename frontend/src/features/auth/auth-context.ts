import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { SupabaseClientInstance } from '../../lib/supabase/client'
import type { BranchMembership } from '../../lib/supabase/types'

export type AuthContextValue = {
  client: SupabaseClientInstance | null
  loading: boolean
  session: Session | null
  membership: BranchMembership | null
  mustChangePassword: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
