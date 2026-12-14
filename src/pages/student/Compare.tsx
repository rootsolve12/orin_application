import { AlertTriangle, CheckCircle2, Columns2, Plus, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { EventThumb } from '@/components/EventThumb'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useColleges, useEventsByIds, useMyRegistrations } from '@/features/events/api'
import { compareRows, scheduleClash } from '@/features/student/compare'
import { cn } from '@/lib/utils'

export function Compare() {
  const [params, setParams] = useSearchParams()
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean).slice(0, 4)
  const events = useEventsByIds(ids.length ? ids : undefined)
  const colleges = useColleges()
  const myRegs = useMyRegistrations()
  const registeredIds = new Set((myRegs.data ?? []).map((r) => r.event_id))
  const registeredEvents = useEventsByIds(myRegs.data?.map((r) => r.event_id))

  const list = ids.flatMap((id) => {
    const e = events.data?.get(id)
    return e ? [e] : []
  })
  const remove = (id: string) => setParams({ ids: ids.filter((x) => x !== id).join(',') })
  const rows = compareRows(list)
  const mine = [...(registeredEvents.data?.values() ?? [])]

  return (
    <>
      <PageHeader
        title="Compare events"
        description="Differences are highlighted. Add up to 4."
        actions={
          ids.length < 4 && (
            <Button variant="secondary" asChild>
              <Link to="/saved">
                <Plus /> Add event
              </Link>
            </Button>
          )
        }
      />
      {ids.length < 2 ? (
        <EmptyState
          icon={Columns2}
          title="Pick at least two events"
          body="Tick events in Saved, then choose Compare selected."
          action={
            <Button asChild size="sm">
              <Link to="/saved">Open Saved</Link>
            </Button>
          }
        />
      ) : events.data === undefined ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border bg-surface">
          <table className="w-full min-w-[720px] table-fixed text-left text-[13.5px]">
            <caption className="sr-only">Event comparison</caption>
            <colgroup>
              <col className="w-[200px]" />
            </colgroup>
            <thead>
              <tr>
                <th className="border-b border-divider" />
                {list.map((e) => (
                  <th key={e.id} scope="col" className="border-b border-divider p-3 align-top font-normal">
                    <EventThumb event={e} className="h-[72px] w-full" />
                    <div className="mt-3 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link to={`/events/${e.id}`} className="block truncate text-[15px] font-semibold hover:underline">
                          {e.title}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">{colleges.data?.get(e.college_id)?.name}</p>
                      </div>
                      <Button variant="ghost" size="icon" className="size-7" aria-label={`Remove ${e.title}`} onClick={() => remove(e.id)}>
                        <X />
                      </Button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row" className="px-3 py-3 font-normal text-text-2">
                    {row.label}
                  </th>
                  {row.values.map((v, i) => (
                    <td
                      key={list[i].id}
                      className={cn('px-3 py-3', row.differs && 'bg-primary-soft/60', v.emphasis && 'font-semibold', v.urgent && 'text-danger')}
                    >
                      {v.text}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row" className="px-3 py-3 font-normal text-text-2">
                  Schedule clash
                </th>
                {list.map((e) => {
                  const clash = scheduleClash(e, mine.filter((m) => m.id !== e.id))
                  return (
                    <td key={e.id} className="px-3 py-3">
                      {clash ? (
                        <span className="inline-flex items-center gap-1.5 text-warning">
                          <AlertTriangle className="size-4" aria-hidden /> {clash.title}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-success">
                          <CheckCircle2 className="size-4" aria-hidden /> None
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
              <tr>
                <td />
                {list.map((e) => (
                  <td key={e.id} className="px-3 py-3">
                    <span className="flex items-center gap-2">
                      {registeredIds.has(e.id) ? (
                        <Button size="sm" variant="secondary" asChild>
                          <Link to={`/events/${e.id}/workspace`}>Registered</Link>
                        </Button>
                      ) : (
                        <Button size="sm" asChild>
                          <Link to={`/events/${e.id}`}>Register</Link>
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => remove(e.id)}>
                        Remove
                      </Button>
                    </span>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
