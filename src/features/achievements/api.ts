import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { AchievementKind } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

export const KIND_LABEL: Record<AchievementKind, string> = {
  academic: 'Academic',
  competition: 'Competition',
  publication: 'Publication',
  scholarship: 'Scholarship',
  other: 'Other',
}

export type NewAchievement = {
  title: string
  kind: AchievementKind
  issuer: string | null
  achieved_on: string | null
  link: string | null
  details: string | null
}

/** The signed-in student's own achievements. */
export function useMyAchievements() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['achievements', 'mine', session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      const { data, error } = await supabase.from('achievements').select('*').eq('user_id', session!.user.id).order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useAddAchievement() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (a: NewAchievement) => {
      const { error } = await supabase.from('achievements').insert(a)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Added. Your college admin will verify it.')
      void qc.invalidateQueries({ queryKey: ['achievements'] })
    },
    onError: (e: Error) => toast.error(e.message.includes('check constraint') ? 'Check the link: it must start with http:// or https://' : e.message),
  })
}

export function useDeleteAchievement() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('achievements').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['achievements'] }),
    onError: (e: Error) => toast.error(e.message),
  })
}

/** For a college admin: every achievement of their students (row-level security does the filtering). */
export function useCollegeAchievements() {
  return useQuery({
    queryKey: ['achievements', 'college'],
    queryFn: async () => {
      const { data, error } = await supabase.from('achievements').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useReviewAchievement() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; approve: boolean; note?: string }) => {
      const { error } = await supabase.rpc('review_achievement', { p_id: v.id, p_approve: v.approve, p_note: v.note || null })
      if (error) throw error
    },
    onSuccess: (_d, v) => {
      toast.success(v.approve ? 'Verified' : 'Declined')
      void qc.invalidateQueries({ queryKey: ['achievements'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}
