import { Download, GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader, StatsBar } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useCollegeStudents } from '@/features/college/api'
import { downloadCsv, toCsv } from '@/lib/csv'
import { formatDate } from '@/lib/dates'

/** Student directory with participation, and a CSV report (atlas INS-08W to INS-15W). */
export function CollegeStudents() {
  const students = useCollegeStudents()
  const [q, setQ] = useState('')
  const all = students.data ?? []
  const rows = all.filter((s) => `${s.full_name} ${s.skills.join(' ')}`.toLowerCase().includes(q.toLowerCase()))
  const active = all.filter((s) => s.joined_events > 0).length

  return (
    <div className="grid gap-5">
      <PageHeader
        overline="Institution"
        title="Students"
        description="Everyone at your college on Orin and what they have taken part in."
        actions={
          <Button
            variant="secondary"
            disabled={!all.length}
            onClick={() =>
              downloadCsv('students.csv', toCsv(['Name', 'Headline', 'Skills', 'Events joined', 'Events attended', 'Certificates', 'Last activity'], all.map((s) => [s.full_name, s.headline, s.skills.join('; '), s.joined_events, s.attended_events, s.certificates, s.last_activity ? formatDate(s.last_activity) : ''])))
            }
          >
            <Download className="size-4" /> Export CSV
          </Button>
        }
      />
      <StatsBar
        stats={[
          { label: 'Students', value: students.data ? all.length : '–' },
          { label: 'Joined an event', value: students.data ? active : '–' },
          { label: 'Participation rate', value: students.data && all.length ? `${Math.round((active / all.length) * 100)}%` : '–' },
          { label: 'Certificates', value: students.data ? all.reduce((n, s) => n + s.certificates, 0) : '–' },
        ]}
      />
      <Input placeholder="Search by name or skill" aria-label="Search students" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      {students.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState icon={GraduationCap} title="No students found" body="Students appear when they pick your college in their profile." />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-sunken text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Student</th>
                <th className="px-4 py-2.5 text-right font-medium">Joined</th>
                <th className="px-4 py-2.5 text-right font-medium">Attended</th>
                <th className="px-4 py-2.5 text-right font-medium">Certificates</th>
                <th className="px-4 py-2.5 font-medium">Last activity</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{s.full_name || 'Unnamed'}</p>
                    <p className="text-muted-foreground">{s.headline ?? s.skills.slice(0, 3).join(', ')}</p>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{s.joined_events}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{s.attended_events}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{s.certificates}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{s.last_activity ? formatDate(s.last_activity) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
