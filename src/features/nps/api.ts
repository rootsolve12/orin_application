import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { supabase } from '@/lib/supabase'
import { addUsage, readUsage, usedEnough, type Usage } from './rules'

const TICK_SECONDS = 15

/** Time spent in the app on this device, counted only while the tab is visible. */
function useUsage(userId: string | undefined) {
  const key = `orin:nps:use:${userId}`
  const [usage, setUsage] = useState<Usage>(() => readUsage(typeof localStorage === 'undefined' ? null : localStorage.getItem(key)))
  useEffect(() => {
    if (!userId) return
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      const next = addUsage(readUsage(localStorage.getItem(key)), TICK_SECONDS, new Date().toISOString().slice(0, 10))
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // Storage can be blocked; the count then lives only for this visit.
      }
      setUsage(next)
    }, TICK_SECONDS * 1000)
    return () => window.clearInterval(id)
  }, [userId, key])
  return usage
}

/** Should the card show? The database says whether the timing rules allow it; the client adds profile and use. */
export function useNpsPrompt() {
  const { session, profile } = useAuth()
  const userId = session?.user.id
  const usage = useUsage(userId)
  const ready = Boolean(userId && profile?.onboarded_at && usedEnough(usage))
  const can = useQuery({
    queryKey: ['nps', 'can-ask', userId],
    enabled: ready,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('nps_can_ask')
      if (error) throw error
      return data
    },
  })
  return { show: ready && can.data === true }
}

export function useSubmitNps() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { score: number; reason: string }) => {
      const { error } = await supabase.rpc('nps_submit', { p_score: v.score, p_reason: v.reason.trim() || null })
      if (error) throw error
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['nps', 'can-ask'] }),
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useDismissNps() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('nps_dismiss')
      if (error) throw error
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['nps', 'can-ask'] }),
  })
}

export function useNpsSummary() {
  return useQuery({
    queryKey: ['admin', 'nps'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_nps_summary')
      if (error) throw error
      return data
    },
  })
}
