import { PageHeader } from '@/components/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useNotificationPreferences, useSetMuted } from '@/features/student/api'
import type { NotificationCategory } from '@/lib/database.types'
import { SettingsNav } from './SettingsNav'

const ROWS: { key: NotificationCategory | 'account'; label: string; hint?: string }[] = [
  { key: 'registration', label: 'Registration approved, waitlisted or not approved' },
  { key: 'round_opened', label: 'A round opened' },
  { key: 'deadline', label: 'Deadline in 24 hours' },
  { key: 'results', label: 'Round results published' },
  { key: 'certificates', label: 'Certificate issued' },
  { key: 'team', label: 'Someone joined my team' },
  { key: 'account', label: 'Account and safety messages', hint: 'always on' },
]

export function NotificationSettings() {
  const muted = useNotificationPreferences()
  const setMuted = useSetMuted()

  return (
    <div className="grid gap-8 lg:grid-cols-[216px_1fr]">
      <SettingsNav />
      <div className="flex max-w-[800px] flex-col gap-5">
        <PageHeader title="Notifications" description="Choose what lands in your Orin inbox. Email and phone alerts arrive with the Android app." />
        {muted.data === undefined ? (
          <Skeleton className="h-80 w-full" />
        ) : (
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface">
            <table className="w-full text-left text-[13.5px]">
              <caption className="sr-only">Notification settings</caption>
              <thead className="bg-surface-muted text-xs text-muted-foreground">
                <tr>
                  <th className="border-b border-border px-3 py-[9px] font-medium">Event</th>
                  <th className="w-28 border-b border-border px-3 py-[9px] text-center font-medium">In-app</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {ROWS.map((r) => {
                  const on = r.key === 'account' || !muted.data.includes(r.key)
                  return (
                    <tr key={r.key}>
                      <td className="h-12 px-3">
                        {r.label}
                        {r.hint && <span className="text-xs text-muted-foreground"> · {r.hint}</span>}
                      </td>
                      <td className="px-3 text-center">
                        <Switch
                          checked={on}
                          disabled={r.key === 'account'}
                          aria-label={r.label}
                          onCheckedChange={(next) => {
                            if (r.key === 'account') return
                            const key = r.key
                            setMuted.mutate(next ? muted.data.filter((m) => m !== key) : [...muted.data, key])
                          }}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
