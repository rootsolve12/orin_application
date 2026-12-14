import { CheckCircle2, ShieldCheck, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { Logo } from '@/components/Logo'
import { Skeleton } from '@/components/ui/skeleton'
import { PROOF } from '@/features/landing/content'
import { useIncidents } from '@/features/trust/api'
import { INCIDENT_SEVERITY_LABEL, INCIDENT_STATUS_LABEL, isOpen } from '@/features/trust/labels'
import { formatDateTime } from '@/lib/dates'

const MORE = [
  {
    title: 'No ad or tracking cookies',
    body: 'The only thing Orin keeps in your browser is your sign-in session. No advertising or third-party analytics scripts are loaded.',
  },
  {
    title: 'Blind judging',
    body: 'Judges score entries without seeing names, so a score reflects the work.',
  },
  {
    title: 'Certificates can be checked',
    body: 'Anyone can enter a certificate code on the verify page to see who issued it, to whom, and whether it was revoked.',
  },
  {
    title: 'Payments go through Razorpay',
    body: 'Card and UPI details are entered on Razorpay’s checkout. Orin receives the payment result, not the card number.',
  },
  {
    title: 'Staff sessions time out',
    body: 'Organizer, college admin and platform admin accounts are signed out after a stretch of inactivity.',
  },
]

/** Public page: how Orin protects people, and a log of what has gone wrong. */
export function Trust() {
  const incidents = useIncidents()
  const list = incidents.data ?? []
  const open = list.filter((i) => isOpen(i.status))

  return (
    <div data-shell="student" className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-5">
        <Link to="/">
          <Logo />
        </Link>
        <Link to="/sign-in" className="text-sm font-medium text-primary hover:underline">
          Sign in
        </Link>
      </header>
      <main className="mx-auto grid max-w-3xl gap-8 px-4 pb-16">
        <div>
          <h1 className="text-2xl font-semibold">Trust and status</h1>
          <p className="mt-1 text-sm text-muted-foreground">How Orin handles accounts and data, and a record of outages.</p>
        </div>

        <section aria-labelledby="status-heading" className="grid gap-3">
          <h2 id="status-heading" className="text-base font-semibold">
            Current status
          </h2>
          {incidents.isPending ? (
            <Skeleton className="h-16 w-full" />
          ) : incidents.isError ? (
            <p className="text-sm text-muted-foreground">The status log could not be loaded. Try again in a minute.</p>
          ) : (
            <div
              className={`flex items-center gap-3 rounded-[var(--radius-card)] border px-4 py-3 ${open.length ? 'border-warning bg-warning-soft' : 'border-border bg-surface'}`}
            >
              {open.length ? (
                <TriangleAlert className="size-5 shrink-0 text-warning" aria-hidden />
              ) : (
                <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
              )}
              <p className="font-medium">
                {open.length === 0
                  ? 'No open incidents'
                  : open.length === 1
                    ? `Open: ${open[0].title}`
                    : `${open.length} open incidents`}
              </p>
            </div>
          )}
        </section>

        <section aria-labelledby="practices-heading" className="grid gap-3">
          <h2 id="practices-heading" className="text-base font-semibold">
            How Orin protects people
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {[...PROOF, ...MORE].map((p) => (
              <li key={p.title} className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
                <p className="font-medium">{p.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{p.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="history-heading" className="grid gap-3">
          <h2 id="history-heading" className="text-base font-semibold">
            Incident history
          </h2>
          {incidents.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : list.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No incidents recorded" body="When something breaks, it is posted here with times." />
          ) : (
            <ol className="grid gap-3">
              {list.map((i) => (
                <li key={i.id} className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{i.title}</p>
                    <span className="text-xs font-medium text-muted-foreground">{INCIDENT_STATUS_LABEL[i.status]}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {INCIDENT_SEVERITY_LABEL[i.severity]} · started {formatDateTime(i.started_at)}
                    {i.resolved_at && ` · resolved ${formatDateTime(i.resolved_at)}`}
                  </p>
                  {i.details && <p className="mt-2 text-sm whitespace-pre-line">{i.details}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>

        <p className="text-sm text-muted-foreground">
          Found a security problem? Write to us through the <Link to="/contact" className="text-primary hover:underline">contact page</Link>.
        </p>
      </main>
    </div>
  )
}
