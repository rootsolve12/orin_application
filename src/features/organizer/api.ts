import { confetti } from '@/components/motion/confetti'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { CertificateStyle, EventStatus, OrinEvent, RegistrationStatus, Round } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

/** Events I organize (owner or co-organizer), newest first. */
export function useMyOrganizedEvents() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['organizer', 'events', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data: links, error } = await supabase.from('event_organizers').select('event_id').eq('user_id', userId!)
      if (error) throw error
      if (!links.length) return []
      const { data, error: e2 } = await supabase
        .from('events')
        .select('*')
        .in('id', links.map((l) => l.event_id))
        .order('updated_at', { ascending: false })
      if (e2) throw e2
      return data
    },
  })
}

export function useEventRegistrations(eventId: string | undefined) {
  return useQuery({
    queryKey: ['organizer', 'registrations', eventId],
    enabled: Boolean(eventId),
    queryFn: async () => {
      const { data: regs, error } = await supabase
        .from('registrations')
        .select('*')
        .eq('event_id', eventId!)
        .order('created_at')
      if (error) throw error
      const userIds = [...new Set(regs.map((r) => r.user_id))]
      const teamIds = [...new Set(regs.map((r) => r.team_id).filter((t): t is string => Boolean(t)))]
      const [people, teams] = await Promise.all([
        userIds.length
          ? supabase.from('profiles').select('id, full_name, avatar_url, headline, year_of_study').in('id', userIds)
          : Promise.resolve({ data: [], error: null }),
        teamIds.length
          ? supabase.from('teams').select('id, name').in('id', teamIds)
          : Promise.resolve({ data: [], error: null }),
      ])
      if (people.error) throw people.error
      if (teams.error) throw teams.error
      const personById = new Map(people.data.map((p) => [p.id, p]))
      const teamById = new Map(teams.data.map((t) => [t.id, t.name]))
      return regs.map((r) => ({
        ...r,
        name: personById.get(r.user_id)?.full_name || 'Unnamed',
        headline: personById.get(r.user_id)?.headline ?? null,
        year: personById.get(r.user_id)?.year_of_study ?? null,
        teamName: r.team_id ? (teamById.get(r.team_id) ?? null) : null,
      }))
    },
  })
}
export type RegistrationRow = NonNullable<ReturnType<typeof useEventRegistrations>['data']>[number]

/** Registration counts by status for many events at once (overview stats). */
export function useRegistrationStats(eventIds: string[] | undefined) {
  return useQuery({
    queryKey: ['organizer', 'reg-stats', eventIds],
    enabled: Boolean(eventIds?.length),
    queryFn: async () => {
      const { data, error } = await supabase.from('registrations').select('event_id, status').in('event_id', eventIds!)
      if (error) throw error
      const stats = new Map<string, Record<RegistrationStatus, number>>()
      for (const r of data) {
        const s = stats.get(r.event_id) ?? { pending: 0, approved: 0, waitlisted: 0, rejected: 0, withdrawn: 0 }
        s[r.status] += 1
        stats.set(r.event_id, s)
      }
      return stats
    },
  })
}

function useInvalidateEvent() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['organizer'] })
    void queryClient.invalidateQueries({ queryKey: ['event'] })
    void queryClient.invalidateQueries({ queryKey: ['rounds'] })
  }
}

export function useTransition(eventId: string) {
  const invalidate = useInvalidateEvent()
  return useMutation({
    mutationFn: async ({ to, note }: { to: EventStatus; note?: string }) => {
      const { data, error } = await supabase.rpc('transition_event_status', { p_event: eventId, p_to: to, p_note: note })
      if (error) throw error
      return data
    },
    onSuccess: (_data, v) => {
      invalidate()
      if (v.to === 'published') confetti()
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useSaveEvent() {
  const { profile } = useAuth()
  const invalidate = useInvalidateEvent()
  return useMutation({
    mutationFn: async ({ id, patch }: { id?: string; patch: Partial<OrinEvent> }) => {
      if (id) {
        const { data, error } = await supabase.from('events').update(patch).eq('id', id).select('*').single()
        if (error) throw error
        return data
      }
      const { data, error } = await supabase
        .from('events')
        .insert({ ...patch, title: patch.title!, college_id: profile!.college_id! })
        .select('*')
        .single()
      if (error) throw error
      return data
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(e.message),
  })
}

export function useSaveRounds(eventId: string) {
  const invalidate = useInvalidateEvent()
  return useMutation({
    mutationFn: async (rounds: Partial<Round>[]) => {
      const { data, error } = await supabase.rpc('save_rounds', { p_event: eventId, p_rounds: rounds })
      if (error) throw error
      return data
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(e.message),
  })
}

export function useDuplicate() {
  const invalidate = useInvalidateEvent()
  return useMutation({
    mutationFn: async (eventId: string) => {
      const { data, error } = await supabase.rpc('duplicate_event', { p_event: eventId })
      if (error) throw error
      return data
    },
    onSuccess: () => {
      toast.success('Copied into a new draft')
      invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useEventOrganizers(eventId: string | undefined) {
  return useQuery({
    queryKey: ['organizer', 'team', eventId],
    enabled: Boolean(eventId),
    queryFn: async () => {
      const { data, error } = await supabase.from('event_organizers').select('*').eq('event_id', eventId!)
      if (error) throw error
      const { data: people, error: e2 } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url')
        .in('id', data.map((o) => o.user_id))
      if (e2) throw e2
      const byId = new Map(people.map((p) => [p.id, p]))
      return data.map((o) => ({ ...o, name: byId.get(o.user_id)?.full_name || 'Organizer' }))
    },
  })
}

export function useAddCoOrganizer(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (email: string) => {
      const { data, error } = await supabase.rpc('add_co_organizer', { p_event: eventId, p_email: email })
      if (error) throw error
      return data[0]
    },
    onSuccess: (p) => {
      toast.success(`${p?.full_name || 'They'} can now help run this event`)
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'team', eventId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useRemoveCoOrganizer(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.from('event_organizers').delete().eq('event_id', eventId).eq('user_id', userId)
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['organizer', 'team', eventId] }),
    onError: (e) => toast.error(e.message),
  })
}

export function useSetRegistrationStatus(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: RegistrationStatus }) => {
      const { error } = await supabase.from('registrations').update({ status }).in('id', ids)
      if (error) throw error
      return { count: ids.length, status }
    },
    onSuccess: ({ count, status }) => {
      toast.success(`${count} ${count === 1 ? 'registration' : 'registrations'} marked ${status}`)
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'registrations', eventId] })
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'reg-stats'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useRoundReview(roundId: string | undefined) {
  return useQuery({
    queryKey: ['organizer', 'round-review', roundId],
    enabled: Boolean(roundId),
    queryFn: async () => {
      const [subs, outcomes] = await Promise.all([
        supabase.from('submissions').select('*').eq('round_id', roundId!),
        supabase.from('round_outcomes').select('*').eq('round_id', roundId!),
      ])
      if (subs.error) throw subs.error
      if (outcomes.error) throw outcomes.error
      const subIds = subs.data.map((s) => s.id)
      const scores = subIds.length
        ? await supabase.from('scores').select('*').in('submission_id', subIds)
        : { data: [], error: null }
      if (scores.error) throw scores.error
      return {
        submissions: new Map(subs.data.map((s) => [s.registration_id, s])),
        outcomes: new Map(outcomes.data.map((o) => [o.registration_id, o.outcome])),
        scores: scores.data,
      }
    },
  })
}

export function useSaveScore(roundId: string) {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { submissionId: string; criteria: Record<string, number>; comment: string }) => {
      const total = Object.values(input.criteria).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)
      const { error } = await supabase.from('scores').upsert(
        {
          submission_id: input.submissionId,
          judge_id: session!.user.id,
          criteria: input.criteria,
          total,
          comment: input.comment || null,
        },
        { onConflict: 'submission_id,judge_id' },
      )
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Score saved')
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'round-review', roundId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useSetOutcomes(roundId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ advanced, eliminated }: { advanced: string[]; eliminated: string[] }) => {
      const { error } = await supabase.rpc('set_round_outcomes', {
        p_round: roundId,
        p_advanced: advanced,
        p_eliminated: eliminated,
      })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Results published. Participants have been notified.')
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'round-review', roundId] })
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'funnel'] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function usePostAnnouncement(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { title: string; body: string; urgent: boolean }) => {
      const { data, error } = await supabase.rpc('broadcast_announcement', { p_event: eventId, p_title: input.title, p_body: input.body, p_urgent: input.urgent })
      if (error) throw error
      return data
    },
    onSuccess: (n) => {
      toast.success(`Posted and sent to ${n} ${n === 1 ? 'participant' : 'participants'}`)
      void queryClient.invalidateQueries({ queryKey: ['announcements', eventId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useDeleteAnnouncement(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('announcements').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['announcements', eventId] }),
    onError: (e) => toast.error(e.message),
  })
}

/** Everything the analytics tab needs, computed from existing data. */
export function useFunnelData(eventId: string | undefined, rounds: Round[] | undefined) {
  return useQuery({
    queryKey: ['organizer', 'funnel', eventId, rounds?.map((r) => r.id)],
    enabled: Boolean(eventId && rounds),
    queryFn: async () => {
      const roundIds = rounds!.map((r) => r.id)
      const [subs, outcomes] = await Promise.all([
        roundIds.length
          ? supabase.from('submissions').select('round_id, registration_id').in('round_id', roundIds)
          : Promise.resolve({ data: [], error: null }),
        roundIds.length
          ? supabase.from('round_outcomes').select('round_id, registration_id, outcome').in('round_id', roundIds)
          : Promise.resolve({ data: [], error: null }),
      ])
      if (subs.error) throw subs.error
      if (outcomes.error) throw outcomes.error
      return { submissions: subs.data, outcomes: outcomes.data }
    },
  })
}

export function useCertificatesForEvent(eventId: string | undefined) {
  return useQuery({
    queryKey: ['organizer', 'certificates', eventId],
    enabled: Boolean(eventId),
    queryFn: async () => {
      const { data, error } = await supabase.from('certificates').select('*').eq('event_id', eventId!)
      if (error) throw error
      return data
    },
  })
}

export function useIssueCertificates(eventId: string) {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (items: { userId: string; kind: 'participation' | 'merit' | 'winner'; title: string }[]) => {
      const { error } = await supabase.from('certificates').upsert(
        items.map((i) => ({
          event_id: eventId,
          user_id: i.userId,
          kind: i.kind,
          title: i.title,
          issued_by: session!.user.id,
        })),
        { onConflict: 'event_id,user_id,kind', ignoreDuplicates: true },
      )
      if (error) throw error
      return items.length
    },
    onSuccess: (n) => {
      toast.success(`Issued ${n} ${n === 1 ? 'certificate' : 'certificates'}`)
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'certificates', eventId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useCheckIn() {
  return useMutation({
    mutationFn: async (registrationId: string) => {
      const { data, error } = await supabase.rpc('check_in', { p_registration: registrationId })
      if (error) throw error
      return data[0]
    },
  })
}

export async function uploadEventImage(eventId: string, file: File): Promise<string> {
  const { default: imageCompression } = await import('browser-image-compression')
  const small = await imageCompression(file, { maxSizeMB: 0.8, maxWidthOrHeight: 1920, useWebWorker: true })
  const ext = small.type === 'image/png' ? 'png' : small.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${eventId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('event-media').upload(path, small, { contentType: small.type })
  if (error) throw error
  return supabase.storage.from('event-media').getPublicUrl(path).data.publicUrl
}

export function useRevokeCertificate(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; reason: string }) => {
      const { error } = await supabase.rpc('revoke_certificate', { p_certificate: v.id, p_reason: v.reason })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Certificate revoked. The recipient has been told.')
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'certificates', eventId] })
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useCertificateStyleRow(eventId: string) {
  return useQuery({
    queryKey: ['organizer', 'certificate-style', eventId],
    queryFn: async () => {
      const { data, error } = await supabase.from('event_certificate_style').select('*').eq('event_id', eventId).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useSaveCertificateStyle(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: CertificateStyle) => {
      const { error } = await supabase
        .from('event_certificate_style')
        .upsert({ event_id: eventId, ...v, updated_at: new Date().toISOString() })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Certificate design saved')
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'certificate-style', eventId] })
      void queryClient.invalidateQueries({ queryKey: ['certificate-style', eventId] })
    },
    onError: (e) => toast.error(e.message),
  })
}
