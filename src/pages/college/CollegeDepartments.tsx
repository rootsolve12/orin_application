import { Download, Layers, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader, StatsBar } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAddDepartment, useDepartmentRollup, useRemoveDepartment } from '@/features/college/api'
import { downloadCsv, toCsv } from '@/lib/csv'

/** Departments of the college, and how much each takes part. Students and events pick one themselves. */
export function CollegeDepartments() {
  const rollup = useDepartmentRollup()
  const add = useAddDepartment()
  const remove = useRemoveDepartment()
  const [name, setName] = useState('')
  const rows = rollup.data ?? []
  const sum = (key: 'students' | 'events' | 'registrations' | 'certificates') => rows.reduce((n, r) => n + r[key], 0)

  return (
    <div className="grid gap-5">
      <PageHeader
        overline="Institution"
        title="Departments"
        description="Students choose their department in their profile and organizers choose one for each event, so you can see who takes part from where."
        actions={
          <Button
            variant="secondary"
            disabled={!rows.length}
            onClick={() =>
              downloadCsv(
                'departments.csv',
                toCsv(
                  ['Department', 'Students', 'Events', 'Completed events', 'Registrations', 'Attended', 'Certificates'],
                  rows.map((r) => [r.name, r.students, r.events, r.completed_events, r.registrations, r.attended, r.certificates]),
                ),
              )
            }
          >
            <Download className="size-4" /> Export CSV
          </Button>
        }
      />
      <StatsBar
        stats={[
          { label: 'Departments', value: rollup.data ? rows.length : '–' },
          { label: 'Students placed', value: rollup.data ? sum('students') : '–' },
          { label: 'Events', value: rollup.data ? sum('events') : '–' },
          { label: 'Certificates', value: rollup.data ? sum('certificates') : '–' },
        ]}
      />
      <Card className="p-5">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            add.mutate(name, { onSuccess: () => setName('') })
          }}
        >
          <div className="grid min-w-60 flex-1 gap-1.5">
            <Label htmlFor="dept">New department</Label>
            <Input id="dept" value={name} maxLength={80} minLength={2} required placeholder="e.g. Computer Science" onChange={(e) => setName(e.target.value)} />
          </div>
          <Button type="submit" disabled={add.isPending || name.trim().length < 2}>
            Add department
          </Button>
        </form>
      </Card>
      {rollup.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState icon={Layers} title="No departments yet" body="Add your first department above. Students and organizers can then pick it." />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-sunken text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Department</th>
                <th className="px-4 py-2.5 text-right font-medium">Students</th>
                <th className="px-4 py-2.5 text-right font-medium">Events</th>
                <th className="px-4 py-2.5 text-right font-medium">Registrations</th>
                <th className="px-4 py-2.5 text-right font-medium">Attended</th>
                <th className="px-4 py-2.5 text-right font-medium">Certificates</th>
                <th className="w-12 px-4 py-2.5">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="px-4 py-2.5 font-medium">{r.name}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r.students}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {r.events}
                    {r.completed_events > 0 && <span className="text-muted-foreground"> ({r.completed_events} done)</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r.registrations}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r.attended}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{r.certificates}</td>
                  <td className="px-4 py-2.5 text-right">
                    <Button variant="ghost" size="sm" aria-label={`Remove ${r.name}`} disabled={remove.isPending} onClick={() => remove.mutate(r.id)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
