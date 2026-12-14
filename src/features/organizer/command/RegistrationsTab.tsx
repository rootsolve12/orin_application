import { CheckCircle2, Download, Hourglass, Inbox, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { ResponsiveTable } from '@/components/ResponsiveTable'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { downloadCsv, toCsv } from '@/lib/csv'
import { formatDateTime } from '@/lib/dates'
import type { OrinEvent, RegistrationStatus } from '@/lib/database.types'
import { useSetPayment } from '@/features/payments/api'
import { yearLabel } from '@/features/profile/years'
import { PAYMENT_LABEL } from '@/features/payments/money'
import { useEventRegistrations, useSetRegistrationStatus } from '../api'

const LABEL: Record<RegistrationStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  waitlisted: 'Waitlisted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
}
const TONE: Record<RegistrationStatus, string> = {
  pending: 'bg-warning-soft text-warning',
  approved: 'bg-success-soft text-success',
  waitlisted: 'bg-warning-soft text-warning',
  rejected: 'bg-danger-soft text-danger',
  withdrawn: 'bg-surface-3 text-muted-foreground',
}

export function RegistrationsTab({ event }: { event: OrinEvent }) {
  const regs = useEventRegistrations(event.id)
  const setStatus = useSetRegistrationStatus(event.id)
  const setPayment = useSetPayment(event.id)
  const isPaid = (event.fee_amount ?? 0) > 0
  const [filter, setFilter] = useState<RegistrationStatus | 'all'>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const rows = useMemo(
    () => regs.data?.filter((r) => (filter === 'all' ? r.status !== 'withdrawn' : r.status === filter)),
    [regs.data, filter],
  )
  const allSelected = Boolean(rows?.length) && rows!.every((r) => selected.has(r.id))
  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }
  const apply = (status: RegistrationStatus) =>
    setStatus.mutate({ ids: [...selected], status }, { onSuccess: () => setSelected(new Set()) })

  function exportCsv() {
    if (!regs.data) return
    downloadCsv(
      `${event.title.replace(/[^\w]+/g, '-').toLowerCase()}-registrations.csv`,
      toCsv(
        ['Name', 'Year', 'Headline', 'Team', 'Status', 'Registered', 'Checked in'],
        regs.data.map((r) => [r.name, yearLabel(r.year) ?? '', r.headline ?? '', r.teamName, LABEL[r.status], formatDateTime(r.created_at), r.checked_in_at ? formatDateTime(r.checked_in_at) : '']),
      ),
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Filter by status" className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value as RegistrationStatus | 'all')}>
          <option value="all">All active</option>
          {(Object.keys(LABEL) as RegistrationStatus[]).map((s) => (
            <option key={s} value={s}>
              {LABEL[s]} ({regs.data?.filter((r) => r.status === s).length ?? 0})
            </option>
          ))}
        </Select>
        <div className="ml-auto flex flex-wrap gap-2">
          {selected.size > 0 && (
            <>
              <span className="self-center text-sm text-muted-foreground">{selected.size} selected</span>
              <Button size="sm" variant="soft" disabled={setStatus.isPending} onClick={() => apply('approved')}>
                <CheckCircle2 /> Approve
              </Button>
              <Button size="sm" variant="secondary" disabled={setStatus.isPending} onClick={() => apply('waitlisted')}>
                <Hourglass /> Waitlist
              </Button>
              <Button size="sm" variant="secondary" disabled={setStatus.isPending} onClick={() => apply('rejected')}>
                <XCircle /> Reject
              </Button>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={exportCsv} disabled={!regs.data?.length}>
            <Download /> Export CSV
          </Button>
        </div>
      </div>
      <ResponsiveTable
        caption="Registrations"
        rows={rows}
        rowKey={(r) => r.id}
        loading={<Skeleton className="h-48 w-full" />}
        empty={<EmptyState icon={Inbox} title={filter === 'all' ? 'No registrations yet.' : `No ${LABEL[filter as RegistrationStatus].toLowerCase()} registrations.`} />}
        columns={[
          {
            key: 'select',
            header: '',
            className: 'w-10',
            cell: (r) => (
              <input
                type="checkbox"
                className="size-4 accent-[var(--primary)]"
                aria-label={`Select ${r.name}`}
                checked={selected.has(r.id)}
                onChange={() => toggle(r.id)}
              />
            ),
          },
          { key: 'name', header: 'Name', cell: (r) => <span className="font-medium">{r.name}</span> },
          { key: 'year', header: 'Year', cell: (r) => yearLabel(r.year) ?? '–' },
          { key: 'team', header: 'Team', cell: (r) => r.teamName ?? '–' },
          {
            key: 'status',
            header: 'Status',
            cell: (r) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONE[r.status]}`}>{LABEL[r.status]}</span>,
          },
          ...(isPaid
            ? [
                {
                  key: 'payment',
                  header: 'Payment',
                  cell: (r: (typeof rows extends (infer T)[] | undefined ? T : never)) => (
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium">{PAYMENT_LABEL[r.payment_status]}</span>
                      {r.payment_status === 'awaiting' && (
                        <Button size="sm" variant="secondary" disabled={setPayment.isPending} onClick={() => setPayment.mutate({ id: r.id, status: 'paid' })}>
                          Mark paid
                        </Button>
                      )}
                      {r.payment_status === 'paid' && (
                        <Button size="sm" variant="link" disabled={setPayment.isPending} onClick={() => setPayment.mutate({ id: r.id, status: 'refunded' })}>
                          Mark refunded
                        </Button>
                      )}
                    </span>
                  ),
                },
              ]
            : []),
          { key: 'when', header: 'Registered', cell: (r) => formatDateTime(r.created_at), hideOnMobile: true },
          { key: 'checkin', header: 'Checked in', cell: (r) => (r.checked_in_at ? 'Yes' : '–'), hideOnMobile: true },
        ]}
      />
      {rows && rows.length > 0 && (
        <Button
          size="sm"
          variant="link"
          className="self-start"
          onClick={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
        >
          {allSelected ? 'Clear selection' : `Select all ${rows.length}`}
        </Button>
      )}
    </div>
  )
}
