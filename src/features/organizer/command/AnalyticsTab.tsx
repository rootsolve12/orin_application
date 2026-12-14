import { BarChart3 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from '@/components/EmptyState'
import { StatsBar } from '@/components/PageHeader'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { OrinEvent, Round } from '@/lib/database.types'
import { useEventRegistrations, useFunnelData } from '../api'
import { buildFunnel, registrationsByDay } from '../funnel'

const axis = { fontSize: 12, fill: 'var(--muted-foreground)' }

export function AnalyticsTab({ event, rounds }: { event: OrinEvent; rounds: Round[] | undefined }) {
  const regs = useEventRegistrations(event.id)
  const funnelData = useFunnelData(event.id, rounds)

  if (!regs.data || !funnelData.data || !rounds) return <Skeleton className="h-80 w-full" />
  if (regs.data.length === 0) return <EmptyState icon={BarChart3} title="Analytics appear once people start registering." />

  const funnel = buildFunnel(
    regs.data,
    rounds,
    funnelData.data.submissions,
    funnelData.data.outcomes,
    event.status === 'completed' || event.status === 'archived',
  )
  const trend = registrationsByDay(regs.data)
  const approved = regs.data.filter((r) => r.status === 'approved')
  const checkedIn = approved.filter((r) => r.checked_in_at).length

  return (
    <div className="flex flex-col gap-6">
      <StatsBar
        stats={[
          { label: 'Page views', value: event.view_count },
          { label: 'Registrations', value: regs.data.filter((r) => r.status !== 'withdrawn').length },
          {
            label: 'View → register',
            value: event.view_count ? `${Math.round((regs.data.length / event.view_count) * 100)}%` : '–',
          },
          { label: 'Checked in', value: approved.length ? `${checkedIn} / ${approved.length}` : '–' },
        ]}
      />
      <Card>
        <CardHeader>
          <CardTitle>Drop-off funnel</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={Math.max(200, funnel.length * 44)}>
            <BarChart data={funnel} layout="vertical" margin={{ left: 8, right: 48 }}>
              <CartesianGrid horizontal={false} stroke="var(--border)" />
              <XAxis type="number" allowDecimals={false} tick={axis} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="label" width={160} tick={axis} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: 'var(--surface-muted)' }} formatter={(v) => [v, 'People']} />
              <Bar dataKey="count" fill="var(--primary)" radius={[0, 4, 4, 0]} barSize={22}>
                <LabelList dataKey="count" position="right" style={{ fontSize: 12, fill: 'var(--foreground)' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Registrations per day</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={trend} margin={{ left: 0, right: 16 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={axis} axisLine={false} tickLine={false} width={32} />
              <Tooltip formatter={(v) => [v, 'Registrations']} />
              <Line type="monotone" dataKey="count" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  )
}
