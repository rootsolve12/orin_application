import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { PostKind } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

function useInvalidate() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['circles'] })
}
const fail = (e: Error) => toast.error(e.message)

/** All circles with member counts, and whether I'm in each. */
export function useCircles() {
  const { session } = useAuth()
  const me = session?.user.id
  return useQuery({
    queryKey: ['circles', 'list', me],
    enabled: Boolean(me),
    queryFn: async () => {
      const [{ data: circles, error: e1 }, { data: members, error: e2 }] = await Promise.all([
        supabase.from('circles').select('*').order('name'),
        supabase.from('circle_members').select('circle_id, user_id'),
      ])
      if (e1) throw e1
      if (e2) throw e2
      return circles.map((c) => {
        const m = members.filter((x) => x.circle_id === c.id)
        return { ...c, memberCount: m.length, joined: m.some((x) => x.user_id === me) }
      })
    },
  })
}

export function useCreateCircle() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: async (v: { name: string; description: string }) => {
      const { data, error } = await supabase.from('circles').insert({ name: v.name.trim(), description: v.description.trim() || null }).select().single()
      if (error) throw error
      return data
    },
    onSuccess: inv,
    onError: fail,
  })
}

export function useMembership(circleId: string) {
  const { session } = useAuth()
  const me = session?.user.id
  const inv = useInvalidate()
  const join = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('circle_members').insert({ circle_id: circleId })
      if (error) throw error
    },
    onSuccess: inv,
    onError: fail,
  })
  const leave = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('circle_members').delete().eq('circle_id', circleId).eq('user_id', me!)
      if (error) throw error
    },
    onSuccess: inv,
    onError: fail,
  })
  return { join, leave }
}

export type PostRow = {
  id: string
  circle_id: string
  kind: PostKind
  title: string
  body: string
  created_at: string
  author_id: string
  authorName: string
  authorAvatar: string | null
  votes: number
  voted: boolean
  replies: number
}

export function usePosts(circleId: string) {
  const { session } = useAuth()
  const me = session?.user.id
  return useQuery({
    queryKey: ['circles', 'posts', circleId, me],
    queryFn: async (): Promise<PostRow[]> => {
      const { data: posts, error } = await supabase.from('circle_posts').select('*').eq('circle_id', circleId).order('created_at', { ascending: false })
      if (error) throw error
      if (!posts.length) return []
      const ids = posts.map((p) => p.id)
      const authors = [...new Set(posts.map((p) => p.author_id))]
      const [{ data: votes, error: e1 }, { data: replies, error: e2 }, { data: people, error: e3 }] = await Promise.all([
        supabase.from('circle_votes').select('post_id, user_id').in('post_id', ids),
        supabase.from('circle_replies').select('post_id').in('post_id', ids),
        supabase.from('profiles').select('id, full_name, avatar_url').in('id', authors),
      ])
      if (e1) throw e1
      if (e2) throw e2
      if (e3) throw e3
      return posts.map((p) => {
        const who = people.find((x) => x.id === p.author_id)
        return {
          ...p,
          authorName: who?.full_name || 'Student',
          authorAvatar: who?.avatar_url ?? null,
          votes: votes.filter((v) => v.post_id === p.id).length,
          voted: votes.some((v) => v.post_id === p.id && v.user_id === me),
          replies: replies.filter((r) => r.post_id === p.id).length,
        }
      })
    },
  })
}

export function useCreatePost(circleId: string) {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: async (v: { kind: PostKind; title: string; body: string }) => {
      const { error } = await supabase.from('circle_posts').insert({ circle_id: circleId, kind: v.kind, title: v.title.trim(), body: v.body.trim() })
      if (error) throw error
    },
    onSuccess: inv,
    onError: fail,
  })
}

export function useDeletePost() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('circle_posts').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: inv,
    onError: fail,
  })
}

export function useToggleVote() {
  const { session } = useAuth()
  const inv = useInvalidate()
  return useMutation({
    mutationFn: async (v: { postId: string; voted: boolean }) => {
      const q = v.voted
        ? supabase.from('circle_votes').delete().eq('post_id', v.postId).eq('user_id', session!.user.id)
        : supabase.from('circle_votes').insert({ post_id: v.postId })
      const { error } = await q
      if (error) throw error
    },
    onSuccess: inv,
    onError: fail,
  })
}

export function useReplies(postId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['circles', 'replies', postId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('circle_replies').select('*').eq('post_id', postId).order('created_at')
      if (error) throw error
      const ids = [...new Set(data.map((r) => r.author_id))]
      const { data: people, error: e2 } = ids.length ? await supabase.from('profiles').select('id, full_name, avatar_url').in('id', ids) : { data: [], error: null }
      if (e2) throw e2
      return data.map((r) => {
        const who = people.find((x) => x.id === r.author_id)
        return { ...r, authorName: who?.full_name || 'Student', authorAvatar: who?.avatar_url ?? null }
      })
    },
  })
}

export function useReply(postId: string) {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: async (body: string) => {
      const { error } = await supabase.from('circle_replies').insert({ post_id: postId, body: body.trim() })
      if (error) throw error
    },
    onSuccess: inv,
    onError: fail,
  })
}
