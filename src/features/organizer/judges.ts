import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

export function useEventJudges(eventId: string) {
  return useQuery({
    queryKey: ['organizer', 'judges', eventId],
    queryFn: async () => {
      const [{ data: rows, error }, { data: conflicts, error: e2 }, { data: scores, error: e3 }] = await Promise.all([
        supabase.from('event_judges').select('*').eq('event_id', eventId),
        supabase.from('judge_conflicts').select('judge_id'),
        supabase.from('scores').select('judge_id'),
      ])
      if (error) throw error
      if (e2) throw e2
      if (e3) throw e3
      const ids = rows.map((r) => r.user_id)
      const { data: people, error: e4 } = ids.length ? await supabase.from('profiles').select('id, full_name, headline').in('id', ids) : { data: [], error: null }
      if (e4) throw e4
      return rows.map((r) => ({
        ...r,
        name: people.find((p) => p.id === r.user_id)?.full_name || 'Evaluator',
        headline: people.find((p) => p.id === r.user_id)?.headline ?? null,
        conflicts: conflicts.filter((c) => c.judge_id === r.user_id).length,
        evaluations: scores.filter((c) => c.judge_id === r.user_id).length,
      }))
    },
  })
}

export function useInviteJudge(eventId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.rpc('invite_judge', { p_event: eventId, p_email: email })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Invitation sent')
      void qc.invalidateQueries({ queryKey: ['organizer', 'judges', eventId] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useRemoveJudge(eventId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.from('event_judges').delete().eq('event_id', eventId).eq('user_id', userId)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['organizer', 'judges', eventId] }),
    onError: (e: Error) => toast.error(e.message),
  })
}
