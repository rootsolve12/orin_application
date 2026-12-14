import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import { AuthContext, type AuthState } from './useAuth'

export const SESSION_EXPIRED = 'orin:session-expired'
const MANUAL_SIGN_OUT = 'orin:manual-signout'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [initializing, setInitializing] = useState(true)
  const queryClient = useQueryClient()
  const hadSession = useRef(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setInitializing(false)
    })
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // A sign-out nobody asked for (expired or revoked session) gets an explanation on the sign-in page.
      if (event === 'SIGNED_OUT' && hadSession.current && !sessionStorage.getItem(MANUAL_SIGN_OUT)) sessionStorage.setItem(SESSION_EXPIRED, '1')
      if (event === 'SIGNED_OUT') sessionStorage.removeItem(MANUAL_SIGN_OUT)
      hadSession.current = next !== null
      setSession(next)
      setInitializing(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const profileQuery = useQuery({
    queryKey: ['profile', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId!).maybeSingle()
      if (error) throw error
      return data
    },
  })

  const value = useMemo<AuthState>(
    () => ({
      session,
      initializing,
      profile: userId ? profileQuery.data : null,
      profileLoading: Boolean(userId) && profileQuery.isPending,
      refreshProfile: () => profileQuery.refetch(),
      signOut: async () => {
        sessionStorage.setItem(MANUAL_SIGN_OUT, '1')
        await supabase.auth.signOut()
        queryClient.clear()
      },
    }),
    [session, initializing, userId, profileQuery, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
