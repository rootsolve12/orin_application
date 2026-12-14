import { MessagesSquare, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { SkeletonCards } from '@/components/ui/skeleton'
import { useCircles, useCreateCircle } from '@/features/circles/api'
import { avatarColor, initials } from '@/lib/avatar'

/** Campus Circles: topic communities (atlas STU-27W). */
export function Circles() {
  const circles = useCircles()
  const create = useCreateCircle()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    create.mutate({ name, description: desc }, { onSuccess: (c) => navigate(`/circles/${c.id}`) })
  }

  return (
    <>
      <PageHeader
        overline="Community"
        title="Groups"
        description="Ask questions, share write-ups and find people building the same things."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" /> New circle
          </Button>
        }
      />
      {circles.isPending ? (
        <SkeletonCards count={3} />
      ) : !circles.data?.length ? (
        <EmptyState icon={MessagesSquare} title="No circles yet" body="Start the first one for a topic you care about." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {circles.data.map((c) => (
            <Link key={c.id} to={`/circles/${c.id}`} className="flex gap-3 rounded-lg border bg-card p-4 hover:border-border-strong">
              <span style={{ background: avatarColor(c.name) }} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white">
                {initials(c.name)}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="text-[12px] text-muted-foreground">
                  {c.memberCount} {c.memberCount === 1 ? 'member' : 'members'}
                  {c.joined && ' · Joined'}
                </p>
                {c.description && <p className="mt-1.5 line-clamp-2 text-[13px] text-text-2">{c.description}</p>}
              </div>
            </Link>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="New circle">
          <form onSubmit={submit} className="grid gap-3">
              <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required minLength={3} maxLength={80} />
            <Textarea placeholder="What is this circle about?" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={600} />
            <Button type="submit" disabled={create.isPending}>
              Create circle
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
