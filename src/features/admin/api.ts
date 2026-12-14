import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { AppRole, CollegeStatus } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

// Every query here relies on row-level security: only a super admin gets all rows back.

export function useCollegeAdminRequestQueue() {
  return useQuery({
    queryKey: ['admin', 'college-requests'],
    queryFn: async () => {
      const { data, error } = await supabase.from('college_admin_requests').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useAllColleges() {
  return useQuery({
    queryKey: ['admin', 'colleges'],
    queryFn: async () => {
      const { data, error } = await supabase.from('colleges').select('*').order('name')
      if (error) throw error
      return data
    },
  })
}

/** Event counts per college and status, for the platform stats and the colleges table. */
export function usePlatformEvents() {
  return useQuery({
    queryKey: ['admin', 'events'],
    queryFn: async () => {
      const { data, error } = await supabase.from('events').select('id, title, college_id, status, starts_at')
      if (error) throw error
      return data
    },
  })
}

export function useEventFlags() {
  return useQuery({
    queryKey: ['admin', 'flags'],
    queryFn: async () => {
      const { data, error } = await supabase.from('event_flags').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export const AUDIT_PAGE_SIZE = 50

export function useAuditLog(page: number, action: string) {
  return useQuery({
    queryKey: ['admin', 'audit', page, action],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let q = supabase
        .from('audit_log')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(page * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE + AUDIT_PAGE_SIZE - 1)
      if (action) q = q.like('action', `${action}%`)
      const { data, error, count } = await q
      if (error) throw error
      return { rows: data, total: count ?? 0 }
    },
  })
}

export function useRecentAudit(limit = 8) {
  return useQuery({
    queryKey: ['admin', 'audit', 'recent', limit],
    queryFn: async () => {
      const { data, error } = await supabase.from('audit_log').select('*').order('created_at', { ascending: false }).limit(limit)
      if (error) throw error
      return data
    },
  })
}

function useInvalidateAdmin() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['admin'] })
    void queryClient.invalidateQueries({ queryKey: ['event'] })
  }
}

export function useReviewCollegeAdminRequest() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: async (input: { requestId: string; approve: boolean; note?: string }) => {
      const { error } = await supabase.rpc('review_college_admin_request', {
        p_request: input.requestId,
        p_approve: input.approve,
        p_note: input.note || undefined,
      })
      if (error) throw error
    },
    onSuccess: (_, input) => {
      toast.success(input.approve ? 'College admin approved' : 'Request declined')
      invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useSetCollegeStatus() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: async (input: { collegeId: string; status: CollegeStatus; reason: string }) => {
      const { error } = await supabase.rpc('set_college_status', {
        p_college: input.collegeId,
        p_status: input.status,
        p_reason: input.reason,
      })
      if (error) throw error
    },
    onSuccess: (_, input) => {
      toast.success(input.status === 'suspended' ? 'College suspended' : 'College restored')
      invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useReviewFlag() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: async (input: { flagId: string; unpublish: boolean; note?: string }) => {
      const { error } = await supabase.rpc('review_event_flag', {
        p_flag: input.flagId,
        p_unpublish: input.unpublish,
        p_note: input.note || undefined,
      })
      if (error) throw error
    },
    onSuccess: (_, input) => {
      toast.success(input.unpublish ? 'Event unpublished' : 'Report dismissed')
      invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
}

/** Any signed-in person can report an event they can see. */
export function useReportEvent() {
  return useMutation({
    mutationFn: async (input: { eventId: string; reporterId: string; reason: string }) => {
      const { error } = await supabase
        .from('event_flags')
        .insert({ event_id: input.eventId, reporter_id: input.reporterId, reason: input.reason })
      if (error) throw error
    },
    onSuccess: () => toast.success('Thanks. The Orin team will review this event.'),
    onError: (e) => toast.error(e.message),
  })
}

export function useAdminUsers(search: string) {
  return useQuery({
    queryKey: ['admin', 'users', search],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_users', { p_search: search.trim() || null, p_limit: 100 })
      if (error) throw error
      return data
    },
  })
}

export function useSetUserRole() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { user: string; role: AppRole; reason: string }) => {
      const { error } = await supabase.rpc('set_user_role', { p_user: v.user, p_role: v.role, p_reason: v.reason })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Role updated and logged')
      void qc.invalidateQueries({ queryKey: ['admin'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function usePlatformStats() {
  return useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_platform_stats')
      if (error) throw error
      return data
    },
  })
}
