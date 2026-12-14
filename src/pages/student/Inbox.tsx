import { ArrowRight, CheckCheck, Inbox as InboxIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { useMarkRead, useNotifications } from '@/features/notifications/api'
import { Avatar } from '@/features/profile/Avatar'
import { formatDateTime, relative } from '@/lib/dates'
import type { Notification } from '@/lib/database.types'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'unread'

/** Notifications only link inside Orin. */
function internalLink(link: string | null): string | null {
  return link && link.startsWith('/') && !link.startsWith('//') ? link : null
}

/** Who a notification is from, for the avatar: the event or Orin. */
function sender(n: Notification): string {
  if (n.type.startsWith('organizer_') || n.type.startsWith('college_admin_')) return 'Orin'
  if (n.type === 'certificate_issued') return 'Orin'
  const quoted = /^(.+?)(?::| is | was | opened| closes| results)/.exec(n.title)
  return quoted?.[1] && quoted[1].length < 40 ? quoted[1] : 'Orin'
}

export function Inbox() {
  const notifications = useNotifications()
  const markRead = useMarkRead()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('all')
  const all = notifications.data
  const unread = all?.filter((n) => !n.read_at).length ?? 0
  const list = filter === 'unread' ? all?.filter((n) => !n.read_at) : all
  const selectedId = params.get('id') ?? list?.[0]?.id
  const selected = all?.find((n) => n.id === selectedId)

  const open = (n: Notification) => {
    setParams({ id: n.id }, { replace: true })
    if (!n.read_at) markRead.mutate([n.id])
  }

  return (
    <div className="-mx-4 -my-6 grid min-h-[calc(100vh-56px)] sm:-mx-6 lg:-mx-8 lg:grid-cols-[420px_1fr]">
      <section aria-label="Messages" className="flex flex-col border-r border-border bg-surface">
        <div className="flex items-center justify-between gap-2 p-4">
          <Segmented
            label="Filter messages"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'unread', label: unread ? `Unread · ${unread}` : 'Unread' },
            ]}
          />
          <Button variant="ghost" size="icon" aria-label="Mark all read" disabled={!unread} onClick={() => markRead.mutate('all')}>
            <CheckCheck />
          </Button>
        </div>
        {list === undefined ? (
          <div className="flex flex-col gap-3 p-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : list.length === 0 ? (
          <div className="p-4">
            <EmptyState icon={InboxIcon} title={filter === 'unread' ? 'No unread messages' : 'Your inbox is empty'} body="Updates about your registrations, rounds and certificates land here." />
          </div>
        ) : (
          <ul className="flex-1 divide-y divide-divider overflow-y-auto border-t border-divider">
            {list.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => open(n)}
                  aria-current={n.id === selectedId}
                  className={cn('flex w-full gap-3 px-4 py-3.5 text-left hover:bg-surface-muted', n.id === selectedId && 'bg-primary-soft hover:bg-primary-soft')}
                >
                  <Avatar name={sender(n)} url={null} className="size-9" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13.5px] font-semibold">{sender(n)}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                        {relative(n.created_at)}
                        {!n.read_at && <span className="size-2 rounded-full bg-primary" aria-label="Unread" />}
                      </span>
                    </span>
                    <span className="block truncate text-[13.5px]">{n.title}</span>
                    {n.body && <span className="block truncate text-xs text-muted-foreground">{n.body}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Message" className="hidden p-8 lg:block">
        {selected ? (
          <div className="flex max-w-[640px] flex-col gap-4">
            <div className="flex items-start gap-4">
              <Avatar name={sender(selected)} url={null} className="size-12 text-base" />
              <div>
                <h1 className="text-[19px] leading-[26px] font-semibold tracking-[-.015em]">{selected.title}</h1>
                <p className="text-[13px] text-muted-foreground">
                  {sender(selected)} · {formatDateTime(selected.created_at)}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-4">
              <p className="text-sm whitespace-pre-line text-text-2">{selected.body || selected.title}</p>
              {internalLink(selected.link) && (
                <div>
                  <Button asChild>
                    <Link to={internalLink(selected.link)!}>
                      Open <ArrowRight />
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Pick a message to read it.</p>
        )}
      </section>
    </div>
  )
}
