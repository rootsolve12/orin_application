import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId } from 'react'
import { useAuth } from '@/auth/useAuth'
import { supabase } from '@/lib/supabase'

/** Live updates: new notifications arrive without a refresh. Mount once per page. */
export function useNotificationsRealtime() {
  const { session } = useAuth()
  const userId = session?.user.id
  const queryClient = useQueryClient()
  const instance = useId()
  useEffect(() => {
    if (!userId) return
    const channel = supabase
      .channel(`notifications:${userId}:${instance}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        () => void queryClient.invalidateQueries({ queryKey: ['notifications', userId] }),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [userId, queryClient, instance])
}

export function useNotifications() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['notifications', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId!)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })
}

export function useMarkRead() {
  const { session } = useAuth()
  const userId = session?.user.id
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[] | 'all') => {
      let q = supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null)
      q = ids === 'all' ? q.eq('user_id', userId!) : q.in('id', ids)
      const { error } = await q
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications', userId] }),
  })
}
