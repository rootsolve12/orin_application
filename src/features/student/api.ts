import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { NotificationCategory } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

function useUserId() {
  const { session } = useAuth()
  return session?.user.id
}

export function useSavedLists() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['saved-lists', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const [{ data: lists, error: e1 }, { data: items, error: e2 }] = await Promise.all([
        supabase.from('saved_lists').select('*').eq('user_id', userId!).order('created_at'),
        supabase.from('saved_list_items').select('*'),
      ])
      if (e1) throw e1
      if (e2) throw e2
      return lists.map((l) => ({ ...l, eventIds: items.filter((i) => i.list_id === l.id).map((i) => i.event_id) }))
    },
  })
}

export function useCreateList() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await supabase.from('saved_lists').insert({ user_id: userId!, name: name.trim() }).select().single()
      if (error) throw error.code === '23505' ? new Error('You already have a list with that name') : error
      return data
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['saved-lists'] }),
    onError: (e) => toast.error(e.message),
  })
}

export function useDeleteList() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (listId: string) => {
      const { error } = await supabase.from('saved_lists').delete().eq('id', listId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('List deleted. The events stay saved.')
      void queryClient.invalidateQueries({ queryKey: ['saved-lists'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useToggleListItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { listId: string; eventId: string; inList: boolean }) => {
      const { error } = input.inList
        ? await supabase.from('saved_list_items').delete().eq('list_id', input.listId).eq('event_id', input.eventId)
        : await supabase.from('saved_list_items').insert({ list_id: input.listId, event_id: input.eventId })
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['saved-lists'] }),
    onError: (e) => toast.error(e.message),
  })
}

export function useUnsave() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (eventId: string) => {
      const { error } = await supabase.from('watchlist').delete().eq('user_id', userId!).eq('event_id', eventId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Removed from Saved')
      void queryClient.invalidateQueries({ queryKey: ['watchlist'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

/** Every registration I have made, including withdrawn and rejected ones, for My Journey. */
export function useJourney() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['journey', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data: regs, error } = await supabase
        .from('registrations')
        .select('*')
        .eq('user_id', userId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      const eventIds = regs.map((r) => r.event_id)
      const teamIds = regs.flatMap((r) => (r.team_id ? [r.team_id] : []))
      const [events, rounds, teams, members, outcomes] = await Promise.all([
        eventIds.length ? supabase.from('events').select('*').in('id', eventIds) : { data: [], error: null },
        eventIds.length ? supabase.from('rounds').select('*').in('event_id', eventIds).order('position') : { data: [], error: null },
        teamIds.length ? supabase.from('teams').select('*').in('id', teamIds) : { data: [], error: null },
        teamIds.length ? supabase.from('team_members').select('team_id, user_id').in('team_id', teamIds) : { data: [], error: null },
        regs.length
          ? supabase.from('round_outcomes').select('*').in('registration_id', regs.map((r) => r.id))
          : { data: [], error: null },
      ])
      for (const r of [events, rounds, teams, members, outcomes]) if (r.error) throw r.error
      return {
        registrations: regs,
        events: events.data ?? [],
        rounds: rounds.data ?? [],
        teams: teams.data ?? [],
        members: members.data ?? [],
        outcomes: outcomes.data ?? [],
      }
    },
  })
}

export function useNotificationPreferences() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['notification-preferences', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.from('notification_preferences').select('*').eq('user_id', userId!).maybeSingle()
      if (error) throw error
      return data?.muted ?? []
    },
  })
}

export function useSetMuted() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (muted: NotificationCategory[]) => {
      const { error } = await supabase
        .from('notification_preferences')
        .upsert({ user_id: userId!, muted, updated_at: new Date().toISOString() })
      if (error) throw error
    },
    onMutate: (muted) => queryClient.setQueryData(['notification-preferences', userId], muted),
    onSuccess: () => toast.success('Notification settings saved'),
    onError: (e) => {
      toast.error(e.message)
      void queryClient.invalidateQueries({ queryKey: ['notification-preferences'] })
    },
  })
}
