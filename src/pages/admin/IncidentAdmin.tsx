import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useIncidents, useReportIncident, useSetIncidentStatus } from '@/features/trust/api'
import { INCIDENT_SEVERITY_LABEL, INCIDENT_STATUS_LABEL, NEXT_STATUS, isOpen } from '@/features/trust/labels'
import type { IncidentSeverity } from '@/lib/database.types'
import { relative } from '@/lib/dates'

/** Post and move incidents that show on the public trust page. */
export function IncidentAdmin() {
  const incidents = useIncidents()
  const report = useReportIncident()
  const setStatus = useSetIncidentStatus()
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const [severity, setSeverity] = useState<IncidentSeverity>('minor')
  const open = (incidents.data ?? []).filter((i) => isOpen(i.status))

  return (
    <div className="grid gap-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Incidents</h2>
        <a href="/trust" target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">
          View the public page
        </a>
      </div>
      {open.map((i) => {
        const next = NEXT_STATUS[i.status]
        return (
          <Card key={i.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{i.title}</p>
              <p className="text-xs text-muted-foreground">
                {INCIDENT_STATUS_LABEL[i.status]} · {INCIDENT_SEVERITY_LABEL[i.severity]} · started {relative(i.started_at)}
              </p>
            </div>
            {next && (
              <Button size="sm" variant="secondary" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: i.id, status: next })}>
                Mark “{INCIDENT_STATUS_LABEL[next]}”
              </Button>
            )}
          </Card>
        )
      })}
      <Card className="grid gap-3 p-4">
        <p className="text-sm font-medium">Post an incident</p>
        <Input placeholder="What is broken, in a few words" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} />
        <textarea
          className="min-h-20 rounded-md border border-border bg-background px-3 py-2 text-sm"
          placeholder="Details people should know (optional)"
          maxLength={2000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            Impact{' '}
            <select
              className="rounded-md border border-border bg-background px-2 py-1 text-sm"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
            >
              {(Object.keys(INCIDENT_SEVERITY_LABEL) as IncidentSeverity[]).map((s) => (
                <option key={s} value={s}>
                  {INCIDENT_SEVERITY_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <Button
            size="sm"
            disabled={title.trim().length < 3 || report.isPending}
            onClick={() =>
              report.mutate(
                { title, details, severity },
                {
                  onSuccess: () => {
                    setTitle('')
                    setDetails('')
                  },
                },
              )
            }
          >
            Post publicly
          </Button>
        </div>
      </Card>
    </div>
  )
}
