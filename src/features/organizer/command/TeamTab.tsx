import { Crown, Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAddCoOrganizer, useEventOrganizers, useRemoveCoOrganizer } from '../api'

export function TeamTab({ eventId, isOwner }: { eventId: string; isOwner: boolean }) {
  const team = useEventOrganizers(eventId)
  const add = useAddCoOrganizer(eventId)
  const remove = useRemoveCoOrganizer(eventId)
  const [email, setEmail] = useState('')

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="p-5">
        <h3 className="mb-3 font-semibold">Organizers</h3>
        {team.data === undefined ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {team.data.map((o) => (
              <li key={o.user_id} className="flex items-center justify-between py-2 text-sm">
                <span className="flex items-center gap-2">
                  {o.name}
                  {o.is_owner && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Crown className="size-3" /> Owner
                    </span>
                  )}
                </span>
                {isOwner && !o.is_owner && (
                  <Button variant="ghost" size="icon" aria-label={`Remove ${o.name}`} onClick={() => remove.mutate(o.user_id)}>
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {isOwner && (
        <Card className="p-5">
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (email.trim()) add.mutate(email.trim(), { onSuccess: () => setEmail('') })
            }}
          >
            <h3 className="font-semibold">Add a co-organizer</h3>
            <p className="text-sm text-muted-foreground">
              Co-organizers can manage this event only, not your other events.
            </p>
            <Label htmlFor="co-email">Their Orin email</Label>
            <Input id="co-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" className="self-start" disabled={add.isPending}>
              <UserPlus /> Add
            </Button>
          </form>
        </Card>
      )}
    </div>
  )
}
