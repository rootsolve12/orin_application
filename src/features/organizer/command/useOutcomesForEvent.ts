import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/** Registrations eliminated in any of the given rounds. */
export function useOutcomesForEvent(roundIds: string[]) {
  return useQuery({
    queryKey: ['organizer', 'eliminated', roundIds],
    queryFn: async () => {
      if (!roundIds.length) return new Set<string>()
      const { data, error } = await supabase
        .from('round_outcomes')
        .select('registration_id')
        .in('round_id', roundIds)
        .eq('outcome', 'eliminated')
      if (error) throw error
      return new Set(data.map((o) => o.registration_id))
    },
  })
}
