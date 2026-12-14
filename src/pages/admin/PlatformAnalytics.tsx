import { Bar, BarChart, CartesianGrid, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { PageHeader, StatsBar } from '@/components/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { usePlatformStats } from '@/features/admin/api'

function Distribution({ title, data }: { title: string; data: Record<string, number> }) {
  const rows = Object.entries(data).map(([name, value]) => ({ name: name.replaceAll('_', ' '), value }))
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <div className="h-56" role="img" aria-label={title}>
        <ResponsiveContainer>
          <BarChart data={rows} layout="vertical" margin={{ left: 40 }}>
            <CartesianGrid horizontal={false} />
            <XAxis type="number" allowDecimals={false} />
            <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
            <Bar dataKey="value" fill="var(--primary)" radius={3} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

/** Platform analytics from live counts (atlas ADM-21W). */
export function PlatformAnalytics() {
  const stats = usePlatformStats()
  const s = stats.data
  return (
    <div className="grid gap-5">
      <PageHeader overline="Platform" title="Platform analytics" description="Live counts across every college." />
      {!s ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <StatsBar
            stats={[
              { label: 'Registrations', value: s.registrations },
              { label: 'Last 30 days', value: s.registrations_30d },
              { label: 'Certificates', value: s.certificates },
              { label: 'Open tickets', value: s.open_tickets },
              { label: 'Open reports', value: s.open_flags },
            ]}
          />
          <div className="grid gap-5 lg:grid-cols-2">
            <Distribution title="Users by role" data={s.users_by_role as Record<string, number>} />
            <Distribution title="Events by status" data={s.events_by_status} />
            <Distribution title="Colleges by status" data={s.colleges_by_status} />
          </div>
        </>
      )}
    </div>
  )
}
