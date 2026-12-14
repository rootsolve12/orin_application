import { Download, FileBarChart } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useCollegeEvents, useCollegeStudents, useDeleteSavedReport, useDepartmentRollup, useSavedReports, useSaveReport, useSetReportSchedule } from '@/features/college/api'
import {
  buildReport,
  DEPARTMENT_COLUMNS,
  EVENT_COLUMNS,
  STUDENT_COLUMNS,
  type Column,
  type EventRow,
} from '@/features/college/reports'
import { useRegistrationStats } from '@/features/organizer/api'
import { useDepartments } from '@/features/profile/api'
import { downloadCsv, toCsv } from '@/lib/csv'
import type { CollegeStudent, DepartmentRollup, ReportSchedule, SavedReport } from '@/lib/database.types'
import { formatDateTime } from '@/lib/dates'

type Dataset = 'events' | 'students' | 'departments'

const DATASETS: { key: Dataset; label: string; dateLabel?: string }[] = [
  { key: 'events', label: 'Events', dateLabel: 'Event starts' },
  { key: 'students', label: 'Students', dateLabel: 'Last activity' },
  { key: 'departments', label: 'Departments' },
]

/** Pick a dataset, the columns, a date range and a search; preview it and download exactly that as CSV. */
export function CollegeReports() {
  const { profile } = useAuth()
  const events = useCollegeEvents()
  const stats = useRegistrationStats(events.data?.map((e) => e.id))
  const departments = useDepartments(profile?.college_id)
  const students = useCollegeStudents()
  const rollup = useDepartmentRollup()

  const [dataset, setDataset] = useState<Dataset>('events')
  const [hidden, setHidden] = useState<Record<Dataset, string[]>>({ events: [], students: [], departments: [] })
  const [search, setSearch] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [reportName, setReportName] = useState('')
  const saved = useSavedReports()
  const saveReport = useSaveReport()
  const deleteReport = useDeleteSavedReport()
  const setSchedule = useSetReportSchedule()
  const [params] = useSearchParams()
  const [opened, setOpened] = useState<string | null>(null)

  function load(r: SavedReport) {
    setDataset(r.dataset)
    setHidden((h) => ({ ...h, [r.dataset]: r.hidden_columns }))
    setSearch(r.search)
    setFrom(r.date_from ?? '')
    setTo(r.date_to ?? '')
  }

  // A scheduled-report notification links here with ?report=<id>: open that report once.
  const wanted = params.get('report')
  if (wanted && wanted !== opened && saved.data) {
    setOpened(wanted)
    const r = saved.data.find((x) => x.id === wanted)
    if (r) load(r)
  }

  const eventRows = useMemo<EventRow[]>(() => {
    const names = new Map(departments.data?.map((d) => [d.id, d.name]))
    return (events.data ?? []).map((event) => ({
      event,
      regs: stats.data?.get(event.id),
      department: event.department_id ? (names.get(event.department_id) ?? null) : null,
    }))
  }, [events.data, stats.data, departments.data])

  const report = useMemo(() => {
    const off = hidden[dataset]
    const pick = <R,>(columns: Column<R>[]) => columns.map((c) => c.key).filter((k) => !off.includes(k))
    if (dataset === 'events')
      return buildReport({ columns: EVENT_COLUMNS, selected: pick(EVENT_COLUMNS), rows: eventRows, search, from, to, dateOf: (r) => r.event.starts_at?.slice(0, 10) ?? null })
    if (dataset === 'students')
      return buildReport<CollegeStudent>({ columns: STUDENT_COLUMNS, selected: pick(STUDENT_COLUMNS), rows: students.data ?? [], search, from, to, dateOf: (r) => r.last_activity?.slice(0, 10) ?? null })
    return buildReport<DepartmentRollup>({ columns: DEPARTMENT_COLUMNS, selected: pick(DEPARTMENT_COLUMNS), rows: rollup.data ?? [], search })
  }, [dataset, hidden, eventRows, students.data, rollup.data, search, from, to])

  const columns: { key: string; label: string }[] = dataset === 'events' ? EVENT_COLUMNS : dataset === 'students' ? STUDENT_COLUMNS : DEPARTMENT_COLUMNS
  const meta = DATASETS.find((d) => d.key === dataset)!
  const loading = dataset === 'events' ? events.isPending : dataset === 'students' ? students.isPending : rollup.isPending
  const toggle = (key: string) =>
    setHidden((h) => ({ ...h, [dataset]: h[dataset].includes(key) ? h[dataset].filter((k) => k !== key) : [...h[dataset], key] }))

  return (
    <div className="grid gap-5">
      <PageHeader
        overline="Institution"
        title="Report builder"
        description="Choose what to include, narrow it down, and download the result. The preview is exactly what the file contains."
        actions={
          <Button disabled={!report.rows.length || !report.headers.length} onClick={() => downloadCsv(`${dataset}-report.csv`, toCsv(report.headers, report.rows))}>
            <Download className="size-4" /> Download CSV
          </Button>
        }
      />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Report type">
        {DATASETS.map((d) => (
          <Button
            key={d.key}
            role="tab"
            aria-selected={dataset === d.key}
            size="sm"
            variant={dataset === d.key ? 'primary' : 'secondary'}
            onClick={() => {
              setDataset(d.key)
              setSearch('')
              setFrom('')
              setTo('')
            }}
          >
            {d.label}
          </Button>
        ))}
      </div>
      <Card className="grid gap-4 p-5">
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-1.5 text-sm font-medium">Columns</legend>
          {columns.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={!hidden[dataset].includes(c.key)} onChange={() => toggle(c.key)} />
              {c.label}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="rsearch">Contains</Label>
            <Input id="rsearch" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Any text" className="w-56" />
          </div>
          {meta.dateLabel && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="rfrom">{meta.dateLabel} from</Label>
                <Input id="rfrom" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rto">to</Label>
                <Input id="rto" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
              </div>
            </>
          )}
        </div>
      </Card>
      <Card className="grid gap-3 p-5">
        <h2 className="font-semibold">Saved reports</h2>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            saveReport.mutate(
              { name: reportName.trim(), dataset, hidden_columns: hidden[dataset], search: search.trim(), date_from: from || null, date_to: to || null },
              { onSuccess: () => setReportName('') },
            )
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="rname">Save this setup as</Label>
            <Input id="rname" value={reportName} maxLength={80} minLength={2} onChange={(e) => setReportName(e.target.value)} placeholder="e.g. Spring events" className="w-64" />
          </div>
          <Button type="submit" variant="secondary" disabled={saveReport.isPending || reportName.trim().length < 2}>
            Save
          </Button>
        </form>
        {saved.data && saved.data.length > 0 && (
          <ul className="divide-y divide-border text-sm">
            {saved.data.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="font-medium">{r.name}</span> <span className="text-muted-foreground">· {r.dataset}</span>
                  {r.schedule !== 'off' && r.next_run_at && (
                    <span className="block text-xs text-muted-foreground">Next reminder {formatDateTime(r.next_run_at)}</span>
                  )}
                </span>
                <span className="flex items-center gap-2">
                  <select
                    aria-label={`Repeat ${r.name}`}
                    className="h-[30px] rounded-md border border-border bg-background px-2 text-xs"
                    value={r.schedule}
                    disabled={setSchedule.isPending}
                    onChange={(e) => setSchedule.mutate({ id: r.id, schedule: e.target.value as ReportSchedule })}
                  >
                    <option value="off">No repeat</option>
                    <option value="weekly">Weekly, Monday 9 AM</option>
                    <option value="monthly">Monthly, 1st 9 AM</option>
                  </select>
                  <Button size="sm" variant="secondary" onClick={() => load(r)}>
                    Load
                  </Button>
                  <Button size="sm" variant="ghost" disabled={deleteReport.isPending} onClick={() => deleteReport.mutate(r.id)}>
                    Delete
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {loading ? (
        <Skeleton className="h-48 w-full" />
      ) : !report.headers.length ? (
        <EmptyState icon={FileBarChart} title="Pick at least one column" />
      ) : report.rows.length === 0 ? (
        <EmptyState icon={FileBarChart} title="Nothing matches" body="Loosen the search or the dates." />
      ) : (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            {report.rows.length} {report.rows.length === 1 ? 'row' : 'rows'}
            {report.rows.length > 25 && ', showing the first 25'}
          </p>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-[13px]">
              <thead className="border-b bg-sunken text-left text-muted-foreground">
                <tr>
                  {report.headers.map((h) => (
                    <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.slice(0, 25).map((r, i) => (
                  <tr key={i} className="border-t">
                    {r.map((v, j) => (
                      <td key={j} className="px-4 py-2 whitespace-nowrap">
                        {v ?? '–'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
