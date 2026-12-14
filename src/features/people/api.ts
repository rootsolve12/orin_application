import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/** Signed-in members matching a name, headline, college or skill. Private portfolios are never listed. */
export function useSearchPeople(query: string) {
  const q = query.trim()
  return useQuery({
    queryKey: ['people', q],
    enabled: q.length >= 2,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('search_people', { p_query: q, p_limit: 30 })
      if (error) throw error
      return data
    },
  })
}
