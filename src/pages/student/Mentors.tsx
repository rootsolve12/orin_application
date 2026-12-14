import { useState, type FormEvent } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Label, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/auth/useAuth'
import { useAskMentor, useCloseRequest, useMentorRequests } from '@/features/mentors/api'
import { MENTOR_STATUS_LABEL } from '@/features/mentors/status'
import { formatDate } from '@/lib/dates'
import { ChalkboardTeacher } from '@phosphor-icons/react'

/** Ask a mentor from your own college: an organizer or admin there picks the request up and answers. */
export function Mentors() {
  const { profile } = useAuth()
  const requests = useMentorRequests()
  const ask = useAskMentor()
  const close = useCloseRequest()
  const [topic, setTopic] = useState('')
  const [message, setMessage] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    ask.mutate({ topic, message }, { onSuccess: () => { setTopic(''); setMessage('') } })
  }

  return (
    <div className="grid gap-6">
      <PageHeader title="Mentors" description="Ask someone at your college who runs events. You can have three open requests at a time." />
      {!profile?.college_id ? (
        <EmptyState icon={ChalkboardTeacher} title="Add your college to your profile first" body="Requests go to mentors at your own college." />
      ) : (
        <Card className="p-5">
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="mentor-topic">What is it about?</Label>
              <Input id="mentor-topic" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120} placeholder="For example: pitch deck for the hackathon" required minLength={3} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="mentor-message">What do you need help with?</Label>
              <Textarea id="mentor-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} rows={4} required minLength={10} />
            </div>
            <div>
              <Button type="submit" disabled={ask.isPending}>{ask.isPending ? 'Sending…' : 'Send request'}</Button>
            </div>
          </form>
        </Card>
      )}

      <section className="grid gap-3">
        <h2 className="text-lg font-semibold">Your requests</h2>
        {requests.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : !requests.data?.length ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          requests.data.map((r) => (
            <Card key={r.id} className="grid gap-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{r.topic}</p>
                <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-text">{MENTOR_STATUS_LABEL[r.status]}</span>
              </div>
              <p className="text-sm text-text-2">{r.message}</p>
              {r.answer && (
                <div className="rounded-lg bg-surface-muted p-3 text-sm">
                  <p className="text-xs font-medium text-muted-foreground">Answer</p>
                  <p className="mt-1 whitespace-pre-wrap">{r.answer}</p>
                </div>
              )}
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Sent {formatDate(r.created_at)}</span>
                {r.status !== 'closed' && (
                  <Button size="sm" variant="ghost" disabled={close.isPending} onClick={() => close.mutate(r.id)}>
                    {r.status === 'answered' ? 'Mark as done' : 'Withdraw'}
                  </Button>
                )}
              </div>
            </Card>
          ))
        )}
      </section>
    </div>
  )
}
