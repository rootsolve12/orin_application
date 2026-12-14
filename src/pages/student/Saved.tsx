import { Bookmark, Columns2, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { EventThumb } from '@/components/EventThumb'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, Label } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useColleges, useEventsByIds, useWatchlist } from '@/features/events/api'
import { useCreateList, useDeleteList, useSavedLists, useToggleListItem, useUnsave } from '@/features/student/api'
import { formatDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

const MODE = { online: 'Online', offline: 'On campus', hybrid: 'Hybrid' } as const

function deadlineText(closes: string | null): { text: string; urgent: boolean } {
  if (!closes) return { text: '—', urgent: false }
  const days = Math.ceil((new Date(closes).getTime() - Date.now()) / 86_400_000)
  if (days < 0) return { text: 'Closed', urgent: false }
  return { text: `Closes ${formatDate(closes)}`, urgent: days <= 7 }
}

export function Saved() {
  const navigate = useNavigate()
  const watchlist = useWatchlist()
  const events = useEventsByIds(watchlist.data?.map((w) => w.event_id))
  const colleges = useColleges()
  const lists = useSavedLists()
  const createList = useCreateList()
  const deleteList = useDeleteList()
  const toggleItem = useToggleListItem()
  const unsave = useUnsave()
  const [listId, setListId] = useState<string>('all')
  const [selected, setSelected] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')

  const activeList = lists.data?.find((l) => l.id === listId)
  const all = watchlist.data
    ? watchlist.data.flatMap((w) => {
        const e = events.data?.get(w.event_id)
        return e ? [e] : []
      })
    : undefined
  const rows = all?.filter((e) => !activeList || activeList.eventIds.includes(e.id))
  const loading = watchlist.data === undefined || (Boolean(watchlist.data?.length) && events.data === undefined)
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 4 ? s : [...s, id]))

  return (
    <>
      <PageHeader
        title="Saved"
        description={
          watchlist.data
            ? `${watchlist.data.length} ${watchlist.data.length === 1 ? 'event' : 'events'} in ${lists.data?.length ?? 0} ${lists.data?.length === 1 ? 'list' : 'lists'}`
            : undefined
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setCreating(true)}>
              <Plus /> New list
            </Button>
            <Button disabled={selected.length < 2} onClick={() => navigate(`/compare?ids=${selected.join(',')}`)}>
              <Columns2 /> Compare selected{selected.length ? ` (${selected.length})` : ''}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lists">
        {[{ id: 'all', name: 'All' }, ...(lists.data ?? [])].map((l) => (
          <button
            key={l.id}
            role="tab"
            aria-selected={listId === l.id}
            onClick={() => setListId(l.id)}
            className={cn(
              'inline-flex h-8 items-center rounded-lg border border-border-strong bg-surface px-3 text-[13px] font-medium text-text-2',
              listId === l.id && 'border-transparent bg-primary-soft text-primary-text',
            )}
          >
            {l.name}
          </button>
        ))}
        {activeList && (
          <Button variant="ghost" size="sm" onClick={() => deleteList.mutate(activeList.id, { onSuccess: () => setListId('all') })}>
            <Trash2 /> Delete list
          </Button>
        )}
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : !rows?.length ? (
        <EmptyState
          icon={Bookmark}
          title={activeList ? 'Nothing in this list yet' : 'Nothing saved yet'}
          body={activeList ? 'Use the ··· menu on a saved event to add it here.' : 'Save events from Find events to compare and track them.'}
          action={
            !activeList && (
              <Button asChild size="sm">
                <Link to="/explore">Open Find events</Link>
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border bg-surface">
          <table className="w-full min-w-[820px] text-left text-[13.5px]">
            <caption className="sr-only">Saved events</caption>
            <thead className="bg-surface-muted text-xs text-muted-foreground">
              <tr>
                <th className="w-12 border-b border-border px-3 py-[9px]">
                  <span className="sr-only">Select to compare</span>
                </th>
                {['Event', 'Host', 'Dates', 'Mode', 'Status'].map((h) => (
                  <th key={h} className="border-b border-border px-3 py-[9px] font-medium">
                    {h}
                  </th>
                ))}
                <th className="border-b border-border px-3 py-[9px] text-right font-medium">Deadline</th>
                <th className="w-12 border-b border-border" />
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {rows.map((e) => {
                const d = deadlineText(e.registration_closes_at)
                const checked = selected.includes(e.id)
                return (
                  <tr key={e.id} className={cn('hover:bg-surface-muted', checked && 'bg-primary-soft hover:bg-primary-soft')}>
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(e.id)}
                        aria-label={`Compare ${e.title}`}
                        className="size-[18px] accent-[var(--primary)]"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <Link to={`/events/${e.id}`} className="flex items-center gap-3 font-medium hover:underline">
                        <EventThumb event={e} className="size-8" />
                        {e.title}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-text-2">{colleges.data?.get(e.college_id)?.name ?? ''}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{formatDate(e.starts_at)}</td>
                    <td className="px-3 py-2.5 text-text-2">{MODE[e.mode]}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={e.status} />
                    </td>
                    <td className={cn('px-3 py-2.5 text-right whitespace-nowrap', d.urgent && 'text-danger')}>{d.text}</td>
                    <td className="px-2 py-2.5">
                      <DropdownMenu.Root>
                        <DropdownMenu.Trigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`More for ${e.title}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenu.Trigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.Content
                            align="end"
                            className="z-50 min-w-52 rounded-[10px] border border-border bg-surface p-1 text-sm shadow-[var(--shadow-2)]"
                          >
                            {(lists.data ?? []).length > 0 && <DropdownMenu.Label className="t-over px-2.5 py-1.5">Lists</DropdownMenu.Label>}
                            {(lists.data ?? []).map((l) => {
                              const inList = l.eventIds.includes(e.id)
                              return (
                                <DropdownMenu.CheckboxItem
                                  key={l.id}
                                  checked={inList}
                                  onSelect={(ev) => {
                                    ev.preventDefault()
                                    toggleItem.mutate({ listId: l.id, eventId: e.id, inList })
                                  }}
                                  className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-2 outline-none data-[highlighted]:bg-surface-muted"
                                >
                                  {l.name}
                                  <DropdownMenu.ItemIndicator>✓</DropdownMenu.ItemIndicator>
                                </DropdownMenu.CheckboxItem>
                              )
                            })}
                            <DropdownMenu.Item
                              onSelect={() => unsave.mutate(e.id)}
                              className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-danger outline-none data-[highlighted]:bg-danger-soft"
                            >
                              <Trash2 className="size-4" /> Remove from Saved
                            </DropdownMenu.Item>
                          </DropdownMenu.Content>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Root>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent title="New list" description="Group saved events, for example by goal or by who you're going with.">
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim()) return
              createList.mutate(name, {
                onSuccess: (l) => {
                  setCreating(false)
                  setName('')
                  setListId(l.id)
                },
              })
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="list-name">Name</Label>
              <Input id="list-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoFocus />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || createList.isPending}>
                Create list
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
