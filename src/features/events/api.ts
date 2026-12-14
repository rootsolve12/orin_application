import { confetti } from '@/components/motion/confetti'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { EventMode, OrinEvent } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import { DISCOVERABLE } from './registration'

export type ExploreFilters = {
  search: string
  category: string
  mode: EventMode | ''
  when: 'upcoming' | 'past' | 'all'
}

export function useColleges() {
  return useQuery({
    queryKey: ['colleges'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('colleges').select('id, name, city, logo_url').order('name')
      if (error) throw error
      return new Map(data.map((c) => [c.id, c]))
    },
  })
}

export function useExploreEvents(filters: ExploreFilters) {
  return useQuery({
    queryKey: ['events', 'explore', filters],
    queryFn: async () => {
      let q = supabase.from('events').select('*').in('status', [...DISCOVERABLE])
      const now = new Date().toISOString()
      if (filters.when === 'upcoming') q = q.or(`ends_at.gte.${now},and(ends_at.is.null,starts_at.gte.${now}),starts_at.is.null`)
      if (filters.when === 'past') q = q.lt('ends_at', now)
      if (filters.search.trim()) q = q.ilike('title', `%${filters.search.trim().replace(/[%_,()]/g, ' ')}%`)
      if (filters.category) q = q.eq('category', filters.category)
      if (filters.mode) q = q.eq('mode', filters.mode)
      const { data, error } = await q
        .order('starts_at', { ascending: filters.when !== 'past', nullsFirst: false })
        .limit(60)
      if (error) throw error
      return data
    },
  })
}

export function useEventsByIds(ids: string[] | undefined) {
  return useQuery({
    queryKey: ['events', 'by-ids', ids],
    enabled: Boolean(ids?.length),
    queryFn: async () => {
      const { data, error } = await supabase.from('events').select('*').in('id', ids!)
      if (error) throw error
      return new Map(data.map((e) => [e.id, e]))
    },
  })
}

export function useRegistrationCounts(ids: string[] | undefined) {
  return useQuery({
    queryKey: ['events', 'counts', ids],
    enabled: Boolean(ids?.length),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('event_registration_counts', { p_events: ids! })
      if (error) throw error
      return new Map(data.map((r) => [r.event_id, Number(r.registrations)]))
    },
  })
}

export function useEvent(eventId: string | undefined) {
  return useQuery({
    queryKey: ['event', eventId],
    enabled: Boolean(eventId),
    queryFn: async () => {
      const { data, error } = await supabase.from('events').select('*').eq('id', eventId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useRounds(eventId: string | undefined) {
  return useQuery({
    queryKey: ['rounds', eventId],
    enabled: Boolean(eventId),
    queryFn: async () => {
      const { data, error } = await supabase.from('rounds').select('*').eq('event_id', eventId!).order('position')
      if (error) throw error
      return data
    },
  })
}

/** Count a view once per browser session, and record it in Recently Viewed. */
export function useTrackView(event: OrinEvent | null | undefined) {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!event) return
    const key = `orin:viewed:${event.id}`
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
    void supabase.rpc('track_event_view', { p_event: event.id }).then(() => {
      void queryClient.invalidateQueries({ queryKey: ['recently-viewed'] })
    })
  }, [event, queryClient])
}

export function useMyRegistration(eventId: string | undefined) {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['my-registration', eventId, userId],
    enabled: Boolean(eventId && userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('registrations')
        .select('*')
        .eq('event_id', eventId!)
        .eq('user_id', userId!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useMyRegistrations() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['my-registrations', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('registrations')
        .select('*')
        .eq('user_id', userId!)
        .neq('status', 'withdrawn')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useTeam(teamId: string | null | undefined) {
  return useQuery({
    queryKey: ['team', teamId],
    enabled: Boolean(teamId),
    queryFn: async () => {
      const [{ data: team, error: e1 }, { data: members, error: e2 }] = await Promise.all([
        supabase.from('teams').select('*').eq('id', teamId!).single(),
        supabase.from('team_members').select('*').eq('team_id', teamId!).order('joined_at'),
      ])
      if (e1) throw e1
      if (e2) throw e2
      const { data: people, error: e3 } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url')
        .in('id', members.map((m) => m.user_id))
      if (e3) throw e3
      return { team, members: people }
    },
  })
}

export function useWatchlist() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['watchlist', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('watchlist')
        .select('*')
        .eq('user_id', userId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useToggleWatch(eventId: string) {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  const userId = session?.user.id
  return useMutation({
    mutationFn: async (watching: boolean) => {
      if (!userId) throw new Error('Sign in to save events')
      const { error } = watching
        ? await supabase.from('watchlist').delete().eq('user_id', userId).eq('event_id', eventId)
        : await supabase.from('watchlist').insert({ user_id: userId, event_id: eventId })
      if (error) throw error
      return !watching
    },
    // The heart flips straight away; if the server says no, it flips back.
    onMutate: async (watching) => {
      const key = ['watchlist', userId]
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<Array<{ event_id: string }>>(key)
      queryClient.setQueryData<Array<Record<string, unknown>>>(key, (rows = []) =>
        watching ? rows.filter((r) => r.event_id !== eventId) : [{ user_id: userId, event_id: eventId, created_at: new Date().toISOString() }, ...rows],
      )
      return { before, key }
    },
    onSuccess: (nowWatching) => {
      if (nowWatching) toast.success('Added to your watchlist')
      else
        toast('Removed from your watchlist', {
          action: {
            label: 'Undo',
            onClick: () => {
              if (!userId) return
              void supabase
                .from('watchlist')
                .insert({ user_id: userId, event_id: eventId })
                .then(() => queryClient.invalidateQueries({ queryKey: ['watchlist'] }))
            },
          },
        })
    },
    onError: (e, _watching, ctx) => {
      if (ctx) queryClient.setQueryData(ctx.key, ctx.before)
      toast.error(e.message)
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['watchlist'] }),
  })
}

export function useRecentlyViewed() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['recently-viewed', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recently_viewed')
        .select('*')
        .eq('user_id', userId!)
        .order('viewed_at', { ascending: false })
        .limit(20)
      if (error) throw error
      return data
    },
  })
}

/** Rounds across every event I'm registered for that haven't ended yet, soonest deadline first. */
export function useMyRounds() {
  const regs = useMyRegistrations()
  const eventIds = regs.data?.filter((r) => r.status === 'approved' || r.status === 'pending').map((r) => r.event_id)
  return useQuery({
    queryKey: ['my-rounds', eventIds],
    enabled: regs.isSuccess,
    queryFn: async () => {
      if (!eventIds?.length) return []
      const { data, error } = await supabase
        .from('rounds')
        .select('*')
        .in('event_id', eventIds)
        .or(`ends_at.gte.${new Date().toISOString()},ends_at.is.null`)
        .order('ends_at', { ascending: true, nullsFirst: false })
      if (error) throw error
      return data
    },
  })
}

export function useRegister(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (
      input: (
        | { kind: 'solo' }
        | { kind: 'new-team'; teamName: string }
        | { kind: 'join-team'; code: string }
      ) & { answers?: Record<string, unknown> },
    ) => {
      const p_answers = input.answers ?? {}
      const res =
        input.kind === 'solo'
          ? await supabase.rpc('register_solo', { p_event: eventId, p_answers })
          : input.kind === 'new-team'
            ? await supabase.rpc('register_new_team', { p_event: eventId, p_team_name: input.teamName, p_answers })
            : await supabase.rpc('register_join_team', { p_join_code: input.code, p_answers })
      if (res.error) throw res.error
      return res.data
    },
    onSuccess: (reg) => {
      toast.success(reg.status === 'waitlisted' ? 'You’re on the waitlist' : 'You’re registered! Watch for approval.')
      if (reg.status !== 'waitlisted') confetti()
      void queryClient.invalidateQueries({ queryKey: ['my-registration'] })
      void queryClient.invalidateQueries({ queryKey: ['my-registrations'] })
      void queryClient.invalidateQueries({ queryKey: ['events', 'counts'] })
    },
  })
}

export function useWithdraw(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('withdraw_registration', { p_event: eventId })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('You’ve withdrawn from this event')
      void queryClient.invalidateQueries({ queryKey: ['my-registration'] })
      void queryClient.invalidateQueries({ queryKey: ['my-registrations'] })
      void queryClient.invalidateQueries({ queryKey: ['events', 'counts'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

/** The public profile of an organizer: their club, college and hosting record. */
export function useOrganizerProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ['organizer-profile', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('organizer_profile', { p_user: userId! })
      if (error) throw error
      return data
    },
  })
}
