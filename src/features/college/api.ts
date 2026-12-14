import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { EventStatus, ReportSchedule, SavedReport } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

/** The college the signed-in college admin manages. Row-level security limits every query below to it. */
function useCollegeId() {
  const { profile } = useAuth()
  return profile?.college_id ?? undefined
}

export function useCollege() {
  const collegeId = useCollegeId()
  return useQuery({
    queryKey: ['college', collegeId],
    enabled: Boolean(collegeId),
    queryFn: async () => {
      const { data, error } = await supabase.from('colleges').select('*').eq('id', collegeId!).single()
      if (error) throw error
      return data
    },
  })
}

export function useOrganizerRequestQueue() {
  const collegeId = useCollegeId()
  return useQuery({
    queryKey: ['college', 'organizer-requests', collegeId],
    enabled: Boolean(collegeId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('organizer_requests')
        .select('*')
        .eq('college_id', collegeId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useCollegeOrganizers() {
  const collegeId = useCollegeId()
  return useQuery({
    queryKey: ['college', 'organizers', collegeId],
    enabled: Boolean(collegeId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, headline, created_at')
        .eq('college_id', collegeId!)
        .eq('role', 'organizer')
        .order('full_name')
      if (error) throw error
      return data
    },
  })
}

export function useCollegeEvents() {
  const collegeId = useCollegeId()
  return useQuery({
    queryKey: ['college', 'events', collegeId],
    enabled: Boolean(collegeId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('college_id', collegeId!)
        .neq('status', 'draft')
        .order('starts_at', { ascending: false, nullsFirst: false })
      if (error) throw error
      return data
    },
  })
}

function useInvalidateCollege() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['college'] })
    void queryClient.invalidateQueries({ queryKey: ['event'] })
  }
}

export function useReviewOrganizerRequest() {
  const invalidate = useInvalidateCollege()
  return useMutation({
    mutationFn: async (input: { requestId: string; approve: boolean; note?: string }) => {
      const { error } = await supabase.rpc('review_organizer_request', {
        p_request: input.requestId,
        p_approve: input.approve,
        p_note: input.note || undefined,
      })
      if (error) throw error
    },
    onSuccess: (_, input) => {
      toast.success(input.approve ? 'Organizer approved' : 'Request declined')
      invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useRevokeOrganizer() {
  const invalidate = useInvalidateCollege()
  return useMutation({
    mutationFn: async (input: { userId: string; reason: string }) => {
      const { error } = await supabase.rpc('revoke_organizer', { p_user: input.userId, p_reason: input.reason })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Organizer access removed')
      invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useReviewEvent() {
  const invalidate = useInvalidateCollege()
  return useMutation({
    mutationFn: async (input: { eventId: string; to: EventStatus; note?: string }) => {
      const { error } = await supabase.rpc('transition_event_status', {
        p_event: input.eventId,
        p_to: input.to,
        p_note: input.note || undefined,
      })
      if (error) throw error
    },
    onSuccess: (_, input) => {
      toast.success(input.to === 'published' ? 'Event approved and published' : 'Event sent back to the organizer')
      invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
}

/** Names and avatars for a set of people. The typed client has no relationships, so this replaces a join. */
export function usePeople(ids: string[] | undefined) {
  const unique = ids ? [...new Set(ids)].sort() : undefined
  return useQuery({
    queryKey: ['college', 'people', unique],
    enabled: Boolean(unique?.length),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, headline')
        .in('id', unique!)
      if (error) throw error
      return new Map(data.map((p) => [p.id, p]))
    },
  })
}

export function useCollegeStudents() {
  const collegeId = useCollegeId()
  return useQuery({
    queryKey: ['college', 'students', collegeId],
    enabled: Boolean(collegeId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('college_students')
      if (error) throw error
      return data
    },
  })
}

export function useUpdateCollege() {
  const collegeId = useCollegeId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { name: string; city: string; logo_url: string }) => {
      const { error } = await supabase.from('colleges').update({ name: v.name.trim(), city: v.city.trim() || null, logo_url: v.logo_url.trim() || null }).eq('id', collegeId!)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Institution profile saved')
      void qc.invalidateQueries({ queryKey: ['college', collegeId] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useDepartmentRollup() {
  const collegeId = useCollegeId()
  return useQuery({
    queryKey: ['college', 'departments', collegeId],
    enabled: Boolean(collegeId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('department_rollup')
      if (error) throw error
      return data
    },
  })
}

export function useAddDepartment() {
  const collegeId = useCollegeId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase.from('departments').insert({ college_id: collegeId!, name: name.trim() })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Department added')
      void queryClient.invalidateQueries({ queryKey: ['college', 'departments'] })
      void queryClient.invalidateQueries({ queryKey: ['departments'] })
    },
    onError: (e) => toast.error(e.message.includes('departments_name_idx') ? 'You already have a department with that name' : e.message),
  })
}

export function useRemoveDepartment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('departments').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Department removed. Students and events in it keep their other details.')
      void queryClient.invalidateQueries({ queryKey: ['college', 'departments'] })
      void queryClient.invalidateQueries({ queryKey: ['departments'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useSavedReports() {
  const collegeId = useCollegeId()
  return useQuery({
    queryKey: ['college', 'saved-reports', collegeId],
    enabled: Boolean(collegeId),
    queryFn: async () => {
      const { data, error } = await supabase.from('saved_reports').select('*').eq('college_id', collegeId!).order('name')
      if (error) throw error
      return data
    },
  })
}

export type NewSavedReport = Pick<SavedReport, 'name' | 'dataset' | 'hidden_columns' | 'search' | 'date_from' | 'date_to'>

/** Weekly or monthly in-app reminder that opens the saved report with current numbers. */
export function useSetReportSchedule() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; schedule: ReportSchedule }) => {
      const { error } = await supabase.rpc('set_report_schedule', { p_report: input.id, p_schedule: input.schedule })
      if (error) throw error
    },
    onSuccess: (_d, input) => {
      toast.success(input.schedule === 'off' ? 'Schedule turned off' : `You will get a ${input.schedule} notification for this report`)
      void queryClient.invalidateQueries({ queryKey: ['college', 'saved-reports'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useSaveReport() {
  const collegeId = useCollegeId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (r: NewSavedReport) => {
      const { error } = await supabase.from('saved_reports').insert({ ...r, college_id: collegeId! })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Report saved')
      void queryClient.invalidateQueries({ queryKey: ['college', 'saved-reports'] })
    },
    onError: (e) => toast.error(e.message.includes('saved_reports_name_idx') ? 'A saved report with that name already exists' : e.message),
  })
}

export function useDeleteSavedReport() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('saved_reports').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['college', 'saved-reports'] }),
    onError: (e) => toast.error(e.message),
  })
}
