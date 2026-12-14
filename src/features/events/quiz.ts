import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

export function useQuiz(roundId: string | undefined) {
  return useQuery({
    queryKey: ['quiz', roundId],
    enabled: Boolean(roundId),
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('quiz_start', { p_round: roundId! })
      if (error) throw error
      return data
    },
  })
}

export function useSaveAnswer(roundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { attempt: string; question: string; choice: number | null; flag: boolean }) => {
      const { error } = await supabase.rpc('quiz_save', { p_attempt: v.attempt, p_question: v.question, p_choice: v.choice, p_flag: v.flag })
      if (error) throw error
    },
    onError: (e: Error) => {
      toast.error(e.message)
      qc.invalidateQueries({ queryKey: ['quiz', roundId] })
    },
  })
}

export function useSubmitQuiz(roundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (attempt: string) => {
      const { data, error } = await supabase.rpc('quiz_submit', { p_attempt: attempt })
      if (error) throw error
      return data
    },
    onSuccess: (data) => qc.setQueryData(['quiz', roundId], data),
    onError: (e: Error) => toast.error(e.message),
  })
}
