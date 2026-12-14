import { PageHeader, StatsBar } from '@/components/PageHeader'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useNpsSummary } from '@/features/nps/api'
import { relative } from '@/lib/dates'
import { ROLE_LABEL } from '@/lib/roles'

/** The survey for super admins: the score, how it moves month to month, who is happy, and what people wrote. */
export function NpsResults() {
  const q = useNpsSummary()
  const s = q.data
  return (
    <div className="grid max-w-4xl gap-5">
      <PageHeader overline="Platform" title="User feedback" description="Net Promoter Score from the Home prompt. Promoters score 9 to 10, detractors 0 to 6." />
      {q.isError ? (
        <p role="alert" className="text-sm text-danger">
          Could not load the survey. {q.error.message}
        </p>
      ) : !s ? (
        <Skeleton className="h-64 w-full" />
      ) : s.total === 0 ? (
        <Card className="p-6 text-sm text-muted-foreground">No answers yet. The card appears for people who finished their profile and have used Orin for a few minutes.</Card>
      ) : (
        <>
          <StatsBar
            stats={[
              { label: 'NPS', value: s.nps === null ? '–' : s.nps },
              { label: 'Answers', value: s.total },
              { label: 'Promoters', value: s.promoters },
              { label: 'Passives', value: s.passives },
              { label: 'Detractors', value: s.detractors },
            ]}
          />
          <h2 className="text-sm font-semibold">By role</h2>
          <Card className="divide-y divide-divider">
            {s.by_role.map((r) => (
              <div key={r.role} className="flex items-center justify-between px-4 py-3 text-sm">
                <span>{ROLE_LABEL[r.role]}</span>
                <span className="text-muted-foreground">
                  {r.responses} answer{r.responses === 1 ? '' : 's'} · NPS <strong className="text-foreground">{r.nps}</strong>
                </span>
              </div>
            ))}
          </Card>
          <h2 className="text-sm font-semibold">Month by month</h2>
          <Card className="divide-y divide-divider">
            {s.trend.map((t) => (
              <div key={t.month} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="w-20 text-muted-foreground">{t.month}</span>
                <div className="relative h-2 flex-1 rounded-full bg-surface-3" aria-hidden>
                  <div className="absolute top-0 h-2 rounded-full bg-primary" style={{ left: t.nps >= 0 ? '50%' : `${50 + t.nps / 2}%`, width: `${Math.abs(t.nps) / 2}%` }} />
                  <div className="absolute inset-y-[-2px] left-1/2 w-px bg-border-strong" />
                </div>
                <span className="w-24 text-right">
                  <strong>{t.nps}</strong> <span className="text-muted-foreground">from {t.responses}</span>
                </span>
              </div>
            ))}
          </Card>
          <h2 className="text-sm font-semibold">Comments</h2>
          {s.comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nobody has left a reason yet.</p>
          ) : (
            <ul className="grid gap-2">
              {s.comments.map((c, i) => (
                <li key={i}>
                  <Card className="p-3.5 text-sm">
                    <p className="mb-1 text-xs text-muted-foreground">
                      {c.score} out of 10 · {ROLE_LABEL[c.role]} · {relative(c.created_at)}
                    </p>
                    <p className="whitespace-pre-wrap">{c.reason}</p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
