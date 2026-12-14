import { History, Minus, Pencil, Plus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { ConfirmButton } from '@/components/ConfirmButton'
import { EmptyState } from '@/components/EmptyState'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useRestoreVersion, useVersions } from '@/features/projects/api'
import { useProjectContext } from '@/features/projects/context'
import { diffSnapshots } from '@/features/projects/versions'
import { formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'

const ICON = { added: Plus, removed: Minus, changed: Pencil }
const TONE = { added: 'bg-success-soft text-success', removed: 'bg-danger-soft text-danger', changed: 'bg-warning-soft text-warning' }

/** Version history with compare and restore (atlas STU-42W). */
export function ProjectVersions() {
  const { project, rounds } = useProjectContext()
  const versions = useVersions(project.id)
  const restore = useRestoreVersion(project.id)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const list = versions.data ?? []
  const a = list.find((v) => v.id === from) ?? list[1]
  const b = list.find((v) => v.id === to) ?? list[0]
  const changes = a && b ? diffSnapshots(a.snapshot, b.snapshot) : []
  const roundName = (id: string | null) => rounds.find((r) => r.id === id)?.name

  if (versions.isPending) return <Skeleton className="h-64 w-full" />
  if (!list.length)
    return <EmptyState icon={History} title="No versions yet" body="Use “Save as version” on the Overview tab, or submit to a round. Each one is a snapshot you can compare and restore." />

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <ul className="divide-y divide-border rounded-[var(--radius-card)] border border-border bg-surface">
        {list.map((v, i) => {
          const prev = list[i + 1]
          const delta = prev ? diffSnapshots(prev.snapshot, v.snapshot) : []
          return (
            <li key={v.id} className="flex items-start gap-5 px-5 py-4">
              <span className="w-10 pt-0.5 font-mono text-sm font-semibold">v{v.number}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{v.label}</span>
                  {i === 0 && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary-text">Current</span>}
                  {v.submitted_round_id && <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-medium text-success">Submitted{roundName(v.submitted_round_id) ? ` · ${roundName(v.submitted_round_id)}` : ''}</span>}
                </div>
                <p className="text-[13px] text-text-2">{formatDateTime(v.created_at)}</p>
                {delta.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {delta.slice(0, 5).map((c, j) => (
                      <span key={j} className={cn('rounded-md px-2 py-0.5 font-mono text-xs', TONE[c.kind])}>
                        {c.kind === 'added' ? '+' : c.kind === 'removed' ? '−' : '~'} {c.label}
                      </span>
                    ))}
                    {delta.length > 5 && <span className="text-xs text-text-2">+{delta.length - 5} more</span>}
                  </div>
                )}
              </div>
              {i > 0 && (
                <ConfirmButton
                  title={`Restore v${v.number}?`}
                  description="The name, pitch, description, track, skills and repository go back to this version. Your files stay as they are. This is saved as a new version, so nothing is lost."
                  confirmLabel="Restore"
                  onConfirm={() => restore.mutate(v.id)}
                >
                  <RotateCcw /> Restore
                </ConfirmButton>
              )}
            </li>
          )
        })}
      </ul>

      {list.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Compare</CardTitle>
          </CardHeader>
          <div className="grid gap-3 px-5 pb-5">
            <label className="grid gap-1 text-sm">
              From
              <Select value={a?.id} onChange={(e) => setFrom(e.target.value)}>
                {list.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.number} · {v.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="grid gap-1 text-sm">
              To
              <Select value={b?.id} onChange={(e) => setTo(e.target.value)}>
                {list.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.number} · {v.label}
                  </option>
                ))}
              </Select>
            </label>
            {changes.length === 0 ? (
              <p className="text-sm text-text-2">No differences.</p>
            ) : (
              <ul className="grid gap-2">
                {changes.map((c, i) => {
                  const Icon = ICON[c.kind]
                  return (
                    <li key={i} className="grid gap-1 rounded-lg border border-border p-2.5 text-sm">
                      <span className="flex items-center gap-2 font-medium">
                        <span className={cn('grid size-5 place-items-center rounded', TONE[c.kind])}>
                          <Icon className="size-3" aria-hidden />
                        </span>
                        {c.label}
                      </span>
                      {c.kind === 'changed' && (c.from !== undefined || c.to !== undefined) && (
                        <span className="grid gap-0.5 text-xs">
                          <span className="line-clamp-2 text-danger line-through">{c.from || 'empty'}</span>
                          <span className="line-clamp-2 text-success">{c.to || 'empty'}</span>
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}
