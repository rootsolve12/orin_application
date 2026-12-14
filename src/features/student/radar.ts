import { useQuery } from '@tanstack/react-query'
import { DISCOVERABLE } from '@/features/events/registration'
import type { EventMode, OrinEvent, Profile } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

export type RadarSort = 'match' | 'soonest' | 'newest'

export type RadarFilters = {
  q: string
  categories: string[]
  modes: EventMode[]
  myCollege: boolean
  teamOnly: boolean
  from: string
  to: string
  sort: RadarSort
  includePast: boolean
}

const list = (v: string | null) => (v ? v.split(',').filter(Boolean) : [])

export function readRadarFilters(p: URLSearchParams): RadarFilters {
  const sort = p.get('sort')
  return {
    q: p.get('q') ?? '',
    categories: list(p.get('category')),
    modes: list(p.get('mode')).filter((m): m is EventMode => m === 'online' || m === 'offline' || m === 'hybrid'),
    myCollege: p.get('mine') === '1',
    teamOnly: p.get('team') === '1',
    from: p.get('from') ?? '',
    to: p.get('to') ?? '',
    sort: sort === 'soonest' || sort === 'newest' ? sort : 'match',
    includePast: p.get('past') === '1',
  }
}

/** Server-side filtering for Find events. Ranking by match happens in the browser. */
export function useRadarEvents(f: RadarFilters, collegeId: string | null | undefined) {
  return useQuery({
    queryKey: ['radar', f, collegeId],
    queryFn: async () => {
      let q = supabase.from('events').select('*').in('status', [...DISCOVERABLE])
      const now = new Date().toISOString()
      if (!f.includePast) q = q.or(`ends_at.gte.${now},and(ends_at.is.null,starts_at.gte.${now}),starts_at.is.null`)
      const term = f.q.trim().replace(/[%_,()]/g, ' ')
      if (term) q = q.or(`title.ilike.%${term}%,summary.ilike.%${term}%,category.ilike.%${term}%`)
      if (f.categories.length) q = q.in('category', f.categories)
      if (f.modes.length) q = q.in('mode', f.modes)
      if (f.myCollege && collegeId) q = q.eq('college_id', collegeId)
      if (f.teamOnly) q = q.gt('team_max', 1)
      if (f.from) q = q.gte('starts_at', new Date(f.from).toISOString())
      if (f.to) q = q.lte('starts_at', new Date(`${f.to}T23:59:59`).toISOString())
      const { data, error } = await q.order(f.sort === 'newest' ? 'published_at' : 'starts_at', {
        ascending: f.sort !== 'newest',
        nullsFirst: false,
      }).limit(120)
      if (error) throw error
      return data
    },
  })
}

export type Match = { score: number; reason: string }

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9+#.]+/).filter((w) => w.length > 1)

/**
 * A transparent relevance score from what Orin knows: your skills against the event's text and
 * tracks, your college, and categories you have joined before. It is a ranking aid, not a promise.
 */
export function matchScore(
  event: Pick<OrinEvent, 'title' | 'summary' | 'category' | 'theme_tracks' | 'college_id' | 'about_text'>,
  profile: Pick<Profile, 'skills' | 'college_id'> | null | undefined,
  pastCategories: string[],
): Match {
  const text = new Set(words([event.title, event.summary, event.about_text, event.category, ...event.theme_tracks.map((t) => `${t.title} ${t.description ?? ''}`)].filter(Boolean).join(' ')))
  const skills = (profile?.skills ?? []).filter((s) => words(s).some((w) => text.has(w)))
  let score = 40
  const reasons: string[] = []
  if (skills.length) {
    score += Math.min(35, skills.length * 15)
    reasons.push(`${skills.slice(0, 2).join(' + ')} match`)
  }
  if (event.category && pastCategories.includes(event.category)) {
    score += 15
    reasons.push(`You joined ${event.category.toLowerCase()}s before`)
  }
  if (profile?.college_id && event.college_id === profile.college_id) {
    score += 10
    reasons.push('At your college')
  }
  return { score: Math.min(99, score), reason: reasons[0] ?? 'Open to you' }
}
