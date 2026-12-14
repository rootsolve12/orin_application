import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { IncidentSeverity, IncidentStatus, PlatformIncident } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

const KEY = ['platform-incidents']

/** Public incident log, newest first. Readable without signing in. */
export function useIncidents() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<PlatformIncident[]> => {
      const { data, error } = await supabase
        .from('platform_incidents')
        .select('*')
        .order('started_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data ?? []
    },
  })
}

export function useReportIncident() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { title: string; details: string; severity: IncidentSeverity }) => {
      const { error } = await supabase
        .from('platform_incidents')
        .insert({ title: input.title.trim(), details: input.details.trim() || null, severity: input.severity })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEY })
      toast.success('Incident posted on the trust page.')
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useSetIncidentStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; status: IncidentStatus }) => {
      const { error } = await supabase.from('platform_incidents').update({ status: input.status }).eq('id', input.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
    onError: (e: Error) => toast.error(e.message),
  })
}
