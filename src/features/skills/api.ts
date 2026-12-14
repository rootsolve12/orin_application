import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/auth/useAuth'
import { supabase } from '@/lib/supabase'
import { buildPassport } from './passport'

/** My skills: what I claim on my profile plus what my certificates evidence. */
export function useSkillPassport() {
  const { session, profile } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['skill-passport', userId, profile?.skills],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data: certs, error } = await supabase.from('certificates').select('event_id, issued_at').eq('user_id', userId!)
      if (error) throw error
      const ids = [...new Set(certs.map((c) => c.event_id))]
      const { data: events, error: e2 } = ids.length ? await supabase.from('events').select('id, title, skills').in('id', ids) : { data: [], error: null }
      if (e2) throw e2
      const certified = events.map((e) => ({
        title: e.title,
        skills: e.skills,
        date: certs.filter((c) => c.event_id === e.id).map((c) => c.issued_at).sort().at(-1) ?? '',
      }))
      return { skills: buildPassport(profile?.skills ?? [], certified), certificates: certs.length, events: events.length }
    },
  })
}
