import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { PortfolioSettings, Profile } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import { isUserId } from './portfolio'
import { detailsPayload, type DetailsForm } from './details'

export function useMyCertificates() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['certificates', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('certificates')
        .select('*')
        .eq('user_id', userId!)
        .order('issued_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export async function openCertificateFile(path: string) {
  const { data, error } = await supabase.storage.from('certificates').createSignedUrl(path, 60)
  if (error) {
    toast.error(error.message)
    return
  }
  window.open(data.signedUrl, '_blank', 'noopener')
}

export function useVerifyCertificate(code: string | undefined) {
  return useQuery({
    queryKey: ['verify', code],
    enabled: Boolean(code),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('verify_certificate', { p_code: code! })
      if (error) throw error
      return data[0] ?? null
    },
  })
}

/** How an event styles its certificates, or null when it uses the default look. */
export function useCertificateStyle(eventId: string | undefined) {
  return useQuery({
    queryKey: ['certificate-style', eventId],
    enabled: Boolean(eventId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('certificate_style', { p_event: eventId! })
      if (error) throw error
      return data[0] ?? null
    },
  })
}

/** Departments of one college, for pickers. Empty until the college admin adds some. */
export function useDepartments(collegeId: string | null | undefined) {
  return useQuery({
    queryKey: ['departments', collegeId],
    enabled: Boolean(collegeId),
    queryFn: async () => {
      const { data, error } = await supabase.from('departments').select('*').eq('college_id', collegeId!).order('name')
      if (error) throw error
      return data
    },
  })
}

/** A portfolio as its visitors see it, or null when it is hidden from the caller. */
export function usePublicPortfolio(userId: string | undefined) {
  return useQuery({
    queryKey: ['portfolio', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('public_portfolio', { p_user: userId! })
      if (error) throw error
      return data
    },
  })
}

/** The member id behind a portfolio link: the id itself, or the owner of a username. Null when nobody has it. */
export function usePortfolioUserId(handle: string | undefined) {
  const direct = handle && isUserId(handle) ? handle : undefined
  const byName = useQuery({
    queryKey: ['portfolio-handle', handle],
    enabled: Boolean(handle) && !direct,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('portfolio_user_by_username', { p_username: handle! })
      if (error) throw error
      return data
    },
  })
  return { userId: direct ?? byName.data ?? undefined, isPending: !direct && byName.isPending, notFound: !direct && byName.isSuccess && !byName.data }
}

export async function recordPortfolioView(userId: string) {
  await supabase.rpc('record_portfolio_view', { p_user: userId })
}

/** Daily view counts of my portfolio over the last two months. */
export function usePortfolioViews() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['portfolio-views', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const since = new Date()
      since.setDate(1)
      since.setMonth(since.getMonth() - 1)
      const { data, error } = await supabase
        .from('portfolio_views')
        .select('*')
        .eq('user_id', userId!)
        .gte('viewed_on', since.toISOString().slice(0, 10))
      if (error) throw error
      return data
    },
  })
}

export type PortfolioPatch = Partial<Omit<PortfolioSettings, 'user_id' | 'updated_at'>>

export function useSavePortfolioSettings() {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (patch: PortfolioPatch) => {
      const { error } = await supabase.from('portfolio_settings').upsert({ user_id: session!.user.id, ...patch })
      if (error?.code === '23505') throw new Error('That username is taken. Try another.')
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['portfolio'] }),
    onError: (e) => toast.error(e.message),
  })
}

export function useUpdateProfile(opts: { silent?: boolean } = {}) {
  const { session, refreshProfile } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (patch: Partial<Pick<Profile, 'full_name' | 'headline' | 'bio' | 'skills' | 'avatar_url' | 'department_id' | 'year_of_study'>>) => {
      const { error } = await supabase.from('profiles').update(patch).eq('id', session!.user.id)
      if (error) throw error
    },
    onSuccess: () => {
      if (!opts.silent) toast.success('Profile saved')
      void refreshProfile()
      void queryClient.invalidateQueries({ queryKey: ['profile-public'] })
      void queryClient.invalidateQueries({ queryKey: ['portfolio'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${userId}/avatar-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw error
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
}

/** The signed-in person's private sign-up details (phone, roll number, course and so on). */
export function useMyDetails() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['profile-details', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.from('profile_details').select('*').eq('user_id', userId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export async function saveMyDetails(userId: string, form: DetailsForm) {
  const { error } = await supabase.from('profile_details').upsert({ user_id: userId, ...detailsPayload(form) })
  if (error) throw error
}

export function useSaveMyDetails() {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (form: DetailsForm) => saveMyDetails(session!.user.id, form),
    onSuccess: () => {
      toast.success('Details saved')
      void queryClient.invalidateQueries({ queryKey: ['profile-details'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

/** Moves a student to another active college. Only students can; the database refuses everyone else. */
export function useChangeCollege() {
  const { refreshProfile } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (collegeId: string) => {
      const { error } = await supabase.rpc('change_my_college', { p_college: collegeId })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('College updated')
      void refreshProfile()
      void queryClient.invalidateQueries({ queryKey: ['departments'] })
      void queryClient.invalidateQueries({ queryKey: ['portfolio'] })
      void queryClient.invalidateQueries({ queryKey: ['profile-public'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export type PortfolioItemPatch = { event_id: string; image_url?: string | null; summary?: string | null; link?: string | null }

/** Saves a featured event's picture, description and link. */
export function useSavePortfolioItem() {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (patch: PortfolioItemPatch) => {
      const { error } = await supabase.from('portfolio_items').upsert({ user_id: session!.user.id, ...patch })
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['portfolio'] }),
    onError: (e) => toast.error(e.message),
  })
}

/** Uploads a featured event's picture into my own folder of the public avatars bucket. */
export async function uploadPortfolioImage(userId: string, eventId: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${userId}/work/${eventId}-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw error
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
}
