import { Megaphone, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { Markdown } from '@/components/Markdown'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldError, Input, Label, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAnnouncements } from '@/features/workspace/api'
import { relative } from '@/lib/dates'
import { useDeleteAnnouncement, usePostAnnouncement } from '../api'

export function AnnouncementsTab({ eventId }: { eventId: string }) {
  const list = useAnnouncements(eventId)
  const post = usePostAnnouncement(eventId)
  const remove = useDeleteAnnouncement(eventId)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState<string>()
  const [urgent, setUrgent] = useState(false)

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <Card className="p-5">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!title.trim()) return setError('Add a title')
            setError(undefined)
            post.mutate(
              { title: title.trim(), body: body.trim(), urgent },
              {
                onSuccess: () => {
                  setTitle('')
                  setBody('')
                  setUrgent(false)
                },
              },
            )
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="a-title">Title</Label>
            <Input id="a-title" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />
            <FieldError message={error} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="a-body">Message</Label>
            <Textarea id="a-body" rows={6} placeholder="Markdown supported" value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
            Urgent broadcast (marked URGENT in every participant’s notifications)
          </label>
          <p className="text-xs text-muted-foreground">Posted on the event page and sent to every approved or waitlisted participant.</p>
          <Button type="submit" className="self-start" disabled={post.isPending}>
            {post.isPending ? 'Sending…' : urgent ? 'Send urgent broadcast' : 'Post announcement'}
          </Button>
        </form>
      </Card>
      <div className="flex flex-col gap-3">
        {list.data === undefined ? (
          <Skeleton className="h-32 w-full" />
        ) : list.data.length === 0 ? (
          <EmptyState icon={Megaphone} title="No announcements yet." />
        ) : (
          list.data.map((a) => (
            <Card key={a.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">{relative(a.created_at)}</p>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Delete ${a.title}`} onClick={() => remove.mutate(a.id)}>
                  <Trash2 />
                </Button>
              </div>
              <Markdown className="mt-2">{a.body}</Markdown>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
