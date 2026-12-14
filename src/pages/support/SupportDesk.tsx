import { LifeBuoy, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, Select, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/auth/useAuth'
import { useCreateTicket, useMessages, useReplyTicket, useSetTicketStatus, useTickets } from '@/features/support/api'
import type { TicketCategory, TicketStatus } from '@/lib/database.types'
import { relative } from '@/lib/dates'
import { cn } from '@/lib/utils'

const CATEGORY: Record<TicketCategory, string> = { account: 'Account', event: 'Event', certificate: 'Certificate', bug: 'Something is broken', other: 'Other' }
const STATUS: Record<TicketStatus, string> = { open: 'Open', waiting: 'Waiting on user', resolved: 'Resolved' }

function Thread({ id, staff }: { id: string; staff: boolean }) {
  const messages = useMessages(id)
  const reply = useReplyTicket(id, staff)
  const setStatus = useSetTicketStatus()
  const { session } = useAuth()
  const [text, setText] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    if (text.trim()) reply.mutate(text, { onSuccess: () => setText('') })
  }
  return (
    <div className="grid gap-3 border-t p-4">
      {messages.data?.map((m) => (
        <div key={m.id} className={cn('max-w-[80%] rounded-lg p-3 text-[13px]', m.is_staff ? 'bg-primary-soft' : 'bg-sunken', (m.author_id === session?.user.id) && 'ml-auto')}>
          <p className="mb-1 text-[12px] font-semibold">{m.is_staff ? 'Orin support' : 'Requester'} <span className="font-normal text-muted-foreground">· {relative(m.created_at)}</span></p>
          <p className="whitespace-pre-wrap">{m.body}</p>
        </div>
      ))}
      <form onSubmit={submit} className="flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a reply" maxLength={4000} />
        <Button type="submit" disabled={reply.isPending}>Reply</Button>
        {staff && (
          <Button type="button" variant="secondary" onClick={() => setStatus.mutate({ id, status: 'resolved' })}>
            Resolve
          </Button>
        )}
      </form>
    </div>
  )
}

/** Support tickets. Users file and follow their own; staff see and answer everyone's (atlas ADM-18W to ADM-20W). */
export function SupportDesk({ staff = false }: { staff?: boolean }) {
  const [filter, setFilter] = useState<TicketStatus | 'all'>(staff ? 'open' : 'all')
  const tickets = useTickets(filter)
  const create = useCreateTicket()
  const [open, setOpen] = useState<string | null>(null)
  const [composing, setComposing] = useState(false)
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState<TicketCategory>('other')
  const [body, setBody] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    create.mutate({ subject, category, body }, { onSuccess: () => { setComposing(false); setSubject(''); setBody('') } })
  }

  return (
    <div className="grid gap-5">
      <PageHeader
        overline={staff ? 'Support' : 'Help'}
        title={staff ? 'Support tickets' : 'Help & support'}
        description={staff ? 'Answer people and close the loop.' : 'Ask a question or report a problem. Replies arrive here and in your inbox.'}
        actions={!staff && (
          <Button onClick={() => setComposing(true)}>
            <Plus className="size-4" /> New ticket
          </Button>
        )}
      />
      <Select aria-label="Status filter" className="w-auto self-start" value={filter} onChange={(e) => setFilter(e.target.value as TicketStatus | 'all')}>
        <option value="all">All</option>
        {(Object.keys(STATUS) as TicketStatus[]).map((s) => (
          <option key={s} value={s}>{STATUS[s]}</option>
        ))}
      </Select>
      {tickets.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : !tickets.data?.length ? (
        <EmptyState icon={LifeBuoy} title="No tickets" body={staff ? 'Nothing needs an answer here.' : 'You have not contacted support.'} />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          {tickets.data.map((t) => (
            <div key={t.id} className="border-b last:border-b-0">
              <button type="button" onClick={() => setOpen(open === t.id ? null : t.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] hover:bg-sunken">
                <span className="flex-1">
                  <span className="font-medium">{t.subject}</span>
                  <span className="block text-muted-foreground">{staff ? `${t.requester} · ` : ''}{CATEGORY[t.category]} · {relative(t.updated_at)}</span>
                </span>
                <span className={cn('rounded-md bg-sunken px-2 py-0.5 text-[12px] font-medium', t.status === 'resolved' && 'bg-success-soft text-success')}>{STATUS[t.status]}</span>
              </button>
              {open === t.id && <Thread id={t.id} staff={staff} />}
            </div>
          ))}
        </div>
      )}
      <Dialog open={composing} onOpenChange={setComposing}>
        <DialogContent title="New support ticket">
          <form onSubmit={submit} className="grid gap-3">
            <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)}>
              {(Object.keys(CATEGORY) as TicketCategory[]).map((c) => (
                <option key={c} value={c}>{CATEGORY[c]}</option>
              ))}
            </Select>
            <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required minLength={3} maxLength={160} />
            <Textarea placeholder="What happened?" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={4000} />
            <Button type="submit" disabled={create.isPending}>Send</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
