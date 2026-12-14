import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import type { TicketCategory, TicketStatus } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

/** Tickets: mine by default; every ticket for staff (row-level security decides). */
export function useTickets(status?: TicketStatus | 'all') {
  const { session } = useAuth()
  const me = session?.user.id
  return useQuery({
    queryKey: ['support', 'tickets', me, status],
    enabled: Boolean(me),
    queryFn: async () => {
      let q = supabase.from('support_tickets').select('*').order('updated_at', { ascending: false })
      if (status && status !== 'all') q = q.eq('status', status)
      const { data, error } = await q
      if (error) throw error
      const ids = [...new Set(data.map((t) => t.user_id))]
      const { data: people, error: e2 } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids) : { data: [], error: null }
      if (e2) throw e2
      return data.map((t) => ({ ...t, requester: people.find((p) => p.id === t.user_id)?.full_name || 'User' }))
    },
  })
}

export function useMessages(ticketId: string | undefined) {
  return useQuery({
    queryKey: ['support', 'messages', ticketId],
    enabled: Boolean(ticketId),
    queryFn: async () => {
      const { data, error } = await supabase.from('support_messages').select('*').eq('ticket_id', ticketId!).order('created_at')
      if (error) throw error
      return data
    },
  })
}

export function useCreateTicket() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { subject: string; category: TicketCategory; body: string }) => {
      const { data, error } = await supabase.from('support_tickets').insert({ subject: v.subject.trim(), category: v.category }).select().single()
      if (error) throw error
      const { error: e2 } = await supabase.from('support_messages').insert({ ticket_id: data.id, body: v.body.trim() })
      if (e2) throw e2
      return data
    },
    onSuccess: () => {
      toast.success('Ticket sent. We will reply here and in your inbox.')
      void qc.invalidateQueries({ queryKey: ['support'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useReplyTicket(ticketId: string, staff: boolean) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: string) => {
      const { error } = await supabase.from('support_messages').insert({ ticket_id: ticketId, body: body.trim(), is_staff: staff })
      if (error) throw error
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['support'] }),
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useSetTicketStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; status: TicketStatus }) => {
      const { error } = await supabase.from('support_tickets').update({ status: v.status, updated_at: new Date().toISOString() }).eq('id', v.id)
      if (error) throw error
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['support'] }),
    onError: (e: Error) => toast.error(e.message),
  })
}
