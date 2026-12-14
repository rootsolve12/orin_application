import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { supabase } from '@/lib/supabase'

const KEY = ['mentor-requests'] as const

/** Requests I made (students) or, for organizers and college admins, the requests of my college. Row-level security decides. */
export function useMentorRequests() {
  const { session } = useAuth()
  return useQuery({
    queryKey: [...KEY, session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      const { data, error } = await supabase.from('mentor_requests').select('*').order('created_at', { ascending: false })
      if (error) throw error
      const ids = [...new Set(data.map((r) => r.requester_id))]
      const { data: people, error: e2 } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids) : { data: [], error: null }
      if (e2) throw e2
      return data.map((r) => ({ ...r, requester: people.find((p) => p.id === r.requester_id)?.full_name || 'Student' }))
    },
  })
}

export function useAskMentor() {
  const qc = useQueryClient()
  const { profile } = useAuth()
  return useMutation({
    mutationFn: async (input: { topic: string; message: string }) => {
      if (!profile?.college_id) throw new Error('Add your college to your profile first.')
      const { error } = await supabase.from('mentor_requests').insert({ college_id: profile.college_id, topic: input.topic.trim(), message: input.message.trim() })
      if (error) throw error
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEY })
      toast.success('Request sent. A mentor from your college will pick it up.')
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

function useAction<T>(run: (input: T) => PromiseLike<{ error: { message: string } | null }>, done: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: T) => {
      const { error } = await run(input)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEY })
      toast.success(done)
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export const useClaimRequest = () => useAction((id: string) => supabase.rpc('mentor_claim', { p_request: id }), 'Request is yours.')
export const useAnswerRequest = () =>
  useAction((i: { id: string; answer: string }) => supabase.rpc('mentor_answer', { p_request: i.id, p_answer: i.answer }), 'Answer sent.')
export const useCloseRequest = () => useAction((id: string) => supabase.rpc('mentor_close', { p_request: id }), 'Request closed.')
