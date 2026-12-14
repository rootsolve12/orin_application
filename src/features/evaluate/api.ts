import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { supabase } from '@/lib/supabase'

const fail = (e: Error) => toast.error(e.message)

/** My judge invitations and assignments, each with its event. */
export function useMyJudging() {
  const { session } = useAuth()
  const me = session?.user.id
  return useQuery({
    queryKey: ['evaluate', 'mine', me],
    enabled: Boolean(me),
    queryFn: async () => {
      const { data: rows, error } = await supabase.from('event_judges').select('*').eq('user_id', me!)
      if (error) throw error
      if (!rows.length) return []
      const { data: events, error: e2 } = await supabase.from('events').select('*').in('id', rows.map((r) => r.event_id))
      if (e2) throw e2
      return rows.flatMap((r) => {
        const event = events.find((e) => e.id === r.event_id)
        return event ? [{ ...r, event }] : []
      })
    },
  })
}

export function useRespondInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { event: string; accept: boolean }) => {
      const { error } = await supabase.rpc('respond_judge_invite', { p_event: v.event, p_accept: v.accept })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['evaluate'] }),
    onError: fail,
  })
}

export function useQueue(eventId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['evaluate', 'queue', eventId],
    enabled: Boolean(eventId) && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('judge_queue', { p_event: eventId! })
      if (error) throw error
      return data
    },
  })
}

export function useSubmission(submissionId: string | undefined) {
  return useQuery({
    queryKey: ['evaluate', 'submission', submissionId],
    enabled: Boolean(submissionId),
    queryFn: async () => {
      const [{ data: sub, error }, { data: draft, error: e2 }, { data: score, error: e3 }, { data: conflict, error: e4 }] = await Promise.all([
        supabase.from('submissions').select('*').eq('id', submissionId!).single(),
        supabase.from('score_drafts').select('*').eq('submission_id', submissionId!).maybeSingle(),
        supabase.from('scores').select('*').eq('submission_id', submissionId!).maybeSingle(),
        supabase.from('judge_conflicts').select('*').eq('submission_id', submissionId!).maybeSingle(),
      ])
      if (error) throw error
      if (e2) throw e2
      if (e3) throw e3
      if (e4) throw e4
      return { submission: sub, draft, score, conflict }
    },
  })
}

function useRefresh() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: ['evaluate'] })
  }
}

export function useSaveDraft(submissionId: string) {
  const { session } = useAuth()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: { criteria: Record<string, number>; comment: string }) => {
      const { error } = await supabase
        .from('score_drafts')
        .upsert({ submission_id: submissionId, judge_id: session!.user.id, criteria: v.criteria, comment: v.comment || null, updated_at: new Date().toISOString() }, { onConflict: 'submission_id,judge_id' })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Draft saved')
      refresh()
    },
    onError: fail,
  })
}

export function useSubmitEvaluation(submissionId: string) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: { criteria: Record<string, number>; comment: string }) => {
      const { error } = await supabase.rpc('submit_evaluation', { p_submission: submissionId, p_criteria: v.criteria, p_comment: v.comment })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Evaluation submitted')
      refresh()
    },
    onError: fail,
  })
}

export function useDeclareConflict(submissionId: string) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (reason: string) => {
      const { error } = await supabase.rpc('declare_conflict', { p_submission: submissionId, p_reason: reason })
      if (error) throw error
    },
    onSuccess: refresh,
    onError: fail,
  })
}
