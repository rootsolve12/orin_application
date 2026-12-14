import { Award, Bell, CalendarClock, CheckCircle2, Megaphone, Trophy, XCircle } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { relative } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useMarkRead, useNotifications } from './api'

const ICONS: Record<string, typeof Bell> = {
  registration_approved: CheckCircle2,
  registration_rejected: XCircle,
  registration_waitlisted: CalendarClock,
  round_opened: Megaphone,
  deadline_24h: CalendarClock,
  round_result: Trophy,
  certificate_issued: Award,
}

export function NotificationsDrawer() {
  const [open, setOpen] = useState(false)
  const notifications = useNotifications()
  const markRead = useMarkRead()
  const unread = notifications.data?.filter((n) => !n.read_at).length ?? 0

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} className="relative">
          <Bell />
          {unread > 0 && (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/30" />
        <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-border bg-surface text-foreground shadow-xl focus:outline-none">
          <div className="flex items-center justify-between border-b border-border p-4">
            <DialogPrimitive.Title className="font-semibold">Notifications</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Updates about your events</DialogPrimitive.Description>
            {unread > 0 && (
              <Button variant="link" size="sm" onClick={() => markRead.mutate('all')}>
                Mark all read
              </Button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto">
            {notifications.data === undefined ? (
              <div className="flex flex-col gap-3 p-4">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : notifications.data.length === 0 ? (
              <div className="p-4">
                <EmptyState icon={Bell} title="You’re all caught up. Updates about your events land here." />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {notifications.data.map((n) => {
                  const Icon = ICONS[n.type] ?? Bell
                  const body = (
                    <div className={cn('flex gap-3 p-4 hover:bg-surface-muted', !n.read_at && 'bg-primary-soft/40')}>
                      <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className={cn('text-sm', !n.read_at && 'font-semibold')}>{n.title}</p>
                        {n.body && <p className="text-xs text-muted-foreground">{n.body}</p>}
                        <p className="mt-1 text-xs text-muted-foreground">{relative(n.created_at)}</p>
                      </div>
                    </div>
                  )
                  const onClick = () => {
                    if (!n.read_at) markRead.mutate([n.id])
                    setOpen(false)
                  }
                  return (
                    <li key={n.id}>
                      {n.link ? (
                        <Link to={n.link} onClick={onClick}>
                          {body}
                        </Link>
                      ) : (
                        <button type="button" className="w-full text-left" onClick={onClick}>
                          {body}
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <div className="border-t border-border p-3">
            <Button asChild variant="secondary" className="w-full">
              <Link to="/inbox" onClick={() => setOpen(false)}>
                Open Inbox
              </Link>
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
