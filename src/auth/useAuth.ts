import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import type { Profile } from '@/lib/database.types'

export interface AuthState {
  session: Session | null
  /** True until the stored session has been read. */
  initializing: boolean
  profile: Profile | null | undefined
  profileLoading: boolean
  refreshProfile: () => Promise<unknown>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
