import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { supabase } from '@/lib/supabase'

export function useMyOrganizerRequests() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['organizer-requests', 'mine', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('organizer_requests')
        .select('*')
        .eq('user_id', userId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useMyCollegeAdminRequests() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['college-admin-requests', 'mine', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('college_admin_requests')
        .select('*')
        .eq('user_id', userId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useSubmitOrganizerRequest() {
  const { session, profile } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { clubName: string; reason: string }) => {
      const { error } = await supabase.from('organizer_requests').insert({
        user_id: session!.user.id,
        college_id: profile!.college_id!,
        club_name: input.clubName,
        reason: input.reason || null,
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Request sent to your college admin')
      void queryClient.invalidateQueries({ queryKey: ['organizer-requests'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useSubmitCollegeAdminRequest() {
  const { session, profile } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { collegeName: string; city: string; designation: string; proofUrl: string }) => {
      const { error } = await supabase.from('college_admin_requests').insert({
        user_id: session!.user.id,
        college_id: profile?.college_id ?? null,
        college_name: input.collegeName,
        college_city: input.city || null,
        designation: input.designation,
        proof_url: input.proofUrl || null,
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Request sent to the Orin team')
      void queryClient.invalidateQueries({ queryKey: ['college-admin-requests'] })
    },
    onError: (e) => toast.error(e.message),
  })
}
