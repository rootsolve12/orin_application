import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Submission } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

export function useSubmissions(registrationId: string | undefined) {
  return useQuery({
    queryKey: ['submissions', registrationId],
    enabled: Boolean(registrationId),
    queryFn: async () => {
      const { data, error } = await supabase.from('submissions').select('*').eq('registration_id', registrationId!)
      if (error) throw error
      return new Map(data.map((s) => [s.round_id, s]))
    },
  })
}

export function useOutcomes(registrationId: string | undefined) {
  return useQuery({
    queryKey: ['outcomes', registrationId],
    enabled: Boolean(registrationId),
    queryFn: async () => {
      const { data, error } = await supabase.from('round_outcomes').select('*').eq('registration_id', registrationId!)
      if (error) throw error
      return new Map(data.map((o) => [o.round_id, o.outcome]))
    },
  })
}

export function useAnnouncements(eventId: string | undefined) {
  return useQuery({
    queryKey: ['announcements', eventId],
    enabled: Boolean(eventId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('announcements')
        .select('*')
        .eq('event_id', eventId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useSaveSubmission(registrationId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { roundId: string; existing?: Submission; content: string; links: Submission['links'] }) => {
      const payload = { content: input.content, links: input.links }
      const { error } = input.existing
        ? await supabase.from('submissions').update(payload).eq('id', input.existing.id)
        : await supabase
            .from('submissions')
            .insert({ ...payload, round_id: input.roundId, registration_id: registrationId })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Submission saved')
      void queryClient.invalidateQueries({ queryKey: ['submissions', registrationId] })
    },
    onError: (e) => toast.error(e.message),
  })
}
