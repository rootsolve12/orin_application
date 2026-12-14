import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import { relative } from '@/lib/dates'
import type { RequestStatus as Status } from '@/lib/database.types'

const META: Record<Status, { icon: typeof Clock; label: string; tone: string }> = {
  pending: { icon: Clock, label: 'Waiting for review', tone: 'border-warning/40 bg-warning-soft text-warning' },
  approved: { icon: CheckCircle2, label: 'Approved', tone: 'border-success/40 bg-success-soft text-success' },
  rejected: { icon: XCircle, label: 'Not approved', tone: 'border-danger/40 bg-danger-soft text-danger' },
}

export function RequestStatus({ status, createdAt, note }: { status: Status; createdAt: string; note: string | null }) {
  const m = META[status]
  return (
    <div className={`flex items-start gap-3 rounded-lg border p-4 text-sm ${m.tone}`}>
      <m.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>
        <p className="font-medium">
          {m.label} <span className="font-normal opacity-80">· sent {relative(createdAt)}</span>
        </p>
        {note && <p className="mt-1">{note}</p>}
      </div>
    </div>
  )
}
