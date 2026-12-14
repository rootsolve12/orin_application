import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

export function useQuizQuestions(roundId: string) {
  return useQuery({
    queryKey: ['organizer', 'quiz-questions', roundId],
    queryFn: async () => {
      const { data, error } = await supabase.from('quiz_questions').select('*').eq('round_id', roundId).order('position')
      if (error) throw error
      return data
    },
  })
}

export type QuestionDraft = { id?: string; prompt: string; options: string[]; correct_index: number; marks: number }

export function useSaveQuestion(roundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ draft, position }: { draft: QuestionDraft; position: number }) => {
      const row = { prompt: draft.prompt.trim(), options: draft.options.map((o) => o.trim()), correct_index: draft.correct_index, marks: draft.marks }
      const { error } = draft.id
        ? await supabase.from('quiz_questions').update(row).eq('id', draft.id)
        : await supabase.from('quiz_questions').insert({ ...row, round_id: roundId, position })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['organizer', 'quiz-questions', roundId] }),
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useDeleteQuestion(roundId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('quiz_questions').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['organizer', 'quiz-questions', roundId] }),
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useSetQuizMinutes(roundId: string, eventId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (minutes: number | null) => {
      const { error } = await supabase.from('rounds').update({ quiz_minutes: minutes }).eq('id', roundId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Time limit saved')
      void qc.invalidateQueries({ queryKey: ['rounds', eventId] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

/** Attempts for a quiz round with each entrant's name, best first. */
export function useQuizAttempts(roundId: string) {
  return useQuery({
    queryKey: ['organizer', 'quiz-attempts', roundId],
    queryFn: async () => {
      const { data, error } = await supabase.from('quiz_attempts').select('*').eq('round_id', roundId)
      if (error) throw error
      return data
    },
  })
}
