import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import type { OrinEvent } from '@/lib/database.types'
import { relative } from '@/lib/dates'
import { useEventRegistrations } from '../api'

/** Live operations: who has arrived and who hasn't (atlas ORG-24W, ORG-26W). */
export function AttendanceTab({ event }: { event: OrinEvent }) {
  const regs = useEventRegistrations(event.id)
  const [q, setQ] = useState('')
  const approved = useMemo(() => regs.data?.filter((r) => r.status === 'approved') ?? [], [regs.data])
  if (!regs.data) return <Skeleton className="h-48 w-full" />
  const arrived = approved.filter((r) => r.checked_in_at).sort((a, b) => b.checked_in_at!.localeCompare(a.checked_in_at!))
  const missing = approved.filter((r) => !r.checked_in_at && `${r.name} ${r.teamName ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  const pct = approved.length ? Math.round((arrived.length / approved.length) * 100) : 0
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-6 rounded-lg border bg-card p-5">
        <div>
          <p className="text-3xl font-semibold tabular-nums">
            {arrived.length}
            <span className="text-lg font-normal text-muted-foreground"> / {approved.length}</span>
          </p>
          <p className="text-[13px] text-muted-foreground">checked in · {pct}%</p>
        </div>
        <div className="h-2 min-w-40 flex-1 rounded-full bg-sunken">
          <div className="h-2 rounded-full bg-success" style={{ width: `${pct}%` }} />
        </div>
        <Button asChild>
          <Link to={`/organizer/events/${event.id}/check-in`}>Open scanner</Link>
        </Button>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border bg-card">
          <h3 className="border-b p-4 font-semibold">Not yet arrived · {approved.length - arrived.length}</h3>
          <div className="p-3">
            <Input placeholder="Search by name or team" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search participants" />
          </div>
          <ul className="max-h-96 divide-y overflow-y-auto text-[13px]">
            {missing.map((r) => (
              <li key={r.id} className="px-4 py-2">
                {r.name}
                {r.teamName && <span className="text-muted-foreground"> · {r.teamName}</span>}
              </li>
            ))}
            {missing.length === 0 && <li className="px-4 py-3 text-muted-foreground">Everyone is here.</li>}
          </ul>
        </section>
        <section className="rounded-lg border bg-card">
          <h3 className="border-b p-4 font-semibold">Recent check-ins</h3>
          <ul className="max-h-96 divide-y overflow-y-auto text-[13px]">
            {arrived.slice(0, 30).map((r) => (
              <li key={r.id} className="flex justify-between px-4 py-2">
                <span>{r.name}</span>
                <span className="text-muted-foreground">{relative(r.checked_in_at!)}</span>
              </li>
            ))}
            {arrived.length === 0 && <li className="px-4 py-3 text-muted-foreground">No one has checked in yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  )
}
