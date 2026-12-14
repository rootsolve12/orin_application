import { Check, CircleDashed } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useEvent, useRounds } from '@/features/events/api'
import { useTransition } from '@/features/organizer/api'
import { BasicsStep } from '@/features/organizer/wizard/BasicsStep'
import {
  ContactsStep,
  DetailsStep,
  GalleryStep,
  HostStep,
  RewardsStep,
  TracksStep,
} from '@/features/organizer/wizard/OptionalSteps'
import { RoundsStep } from '@/features/organizer/wizard/RoundsStep'
import type { OrinEvent, Round } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const STEPS = [
  { key: 'basics', label: 'Basics', optional: false },
  { key: 'rounds', label: 'Rounds', optional: false },
  { key: 'tracks', label: 'Theme & Tracks', optional: true },
  { key: 'details', label: 'Details', optional: true },
  { key: 'gallery', label: 'Gallery', optional: true },
  { key: 'contacts', label: 'Contacts', optional: true },
  { key: 'rewards', label: 'Rewards', optional: true },
  { key: 'host', label: 'About Host', optional: true },
  { key: 'review', label: 'Review', optional: false },
] as const
type StepKey = (typeof STEPS)[number]['key']

function filled(step: StepKey, e: OrinEvent | undefined, rounds: Round[] | undefined): boolean {
  if (!e) return false
  switch (step) {
    case 'basics':
      return Boolean(e.starts_at)
    case 'rounds':
      return Boolean(rounds?.length)
    case 'tracks':
      return e.theme_tracks.length > 0
    case 'details':
      return Boolean(e.details.rules || e.details.eligibility || e.details.schedule || e.details.faqs?.length)
    case 'gallery':
      return e.gallery.length > 0
    case 'contacts':
      return e.contacts.length > 0
    case 'rewards':
      return e.rewards.length > 0
    case 'host':
      return Boolean(e.about_host)
    default:
      return false
  }
}

function Review({ event, rounds }: { event: OrinEvent; rounds: Round[] }) {
  const navigate = useNavigate()
  const transition = useTransition(event.id)
  const missing = [!event.starts_at && 'a start date', rounds.length === 0 && 'at least one round'].filter(Boolean)
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2 text-sm">
        {STEPS.filter((s) => s.key !== 'review').map((s) => {
          const ok = filled(s.key, event, rounds)
          return (
            <li key={s.key} className="flex items-center gap-2">
              {ok ? <Check className="size-4 text-success" /> : <CircleDashed className="size-4 text-muted-foreground" />}
              <span className={ok ? '' : 'text-muted-foreground'}>
                {s.label}
                {!ok && (s.optional ? ' (skipped)' : ' (needed)')}
              </span>
            </li>
          )
        })}
      </ul>
      {event.status === 'draft' ? (
        <>
          {missing.length > 0 && <p className="text-sm text-danger">Add {missing.join(' and ')} before submitting.</p>}
          <p className="text-sm text-muted-foreground">
            Submitting sends the event to your college admin. It goes live once they approve it.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" asChild>
              <Link to={`/organizer/events/${event.id}`}>Save as draft</Link>
            </Button>
            <Button
              disabled={missing.length > 0 || transition.isPending}
              onClick={() =>
                transition.mutate({ to: 'pending_approval' }, { onSuccess: () => navigate(`/organizer/events/${event.id}`) })
              }
            >
              Submit for approval
            </Button>
          </div>
        </>
      ) : (
        <div className="flex justify-end">
          <Button asChild>
            <Link to={`/organizer/events/${event.id}`}>Done</Link>
          </Button>
        </div>
      )}
    </div>
  )
}

export function EventWizard() {
  const { eventId } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const event = useEvent(eventId)
  const rounds = useRounds(eventId)
  const step = (STEPS.find((s) => s.key === params.get('step'))?.key ?? 'basics') as StepKey
  const index = STEPS.findIndex((s) => s.key === step)

  const go = (key: StepKey, id = eventId) => {
    if (id && id !== eventId) navigate(`/organizer/events/${id}/edit?step=${key}`, { replace: true })
    else setParams({ step: key })
    window.scrollTo({ top: 0 })
  }
  const next = () => go(STEPS[Math.min(index + 1, STEPS.length - 1)].key)

  if (eventId && (event.isPending || rounds.isPending)) return <Skeleton className="h-96 w-full" />
  const e = event.data ?? undefined

  return (
    <>
      <PageHeader
        title={e ? e.title : 'Create an event'}
        description={e ? 'Edit your event. Optional steps can be skipped.' : 'Start with the basics. You can come back to anything later.'}
        badges={e ? <StatusBadge status={e.status} /> : undefined}
      />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Steps" className="lg:sticky lg:top-6 lg:self-start">
          <ol className="flex gap-1 overflow-x-auto lg:flex-col">
            {STEPS.map((s, i) => {
              const disabled = !e && s.key !== 'basics'
              return (
                <li key={s.key}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => go(s.key)}
                    aria-current={s.key === step ? 'step' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm whitespace-nowrap hover:bg-surface-muted disabled:opacity-40',
                      s.key === step && 'bg-primary-soft font-medium text-primary',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px]',
                        filled(s.key, e, rounds.data) ? 'border-success bg-success text-white' : 'border-border',
                      )}
                    >
                      {filled(s.key, e, rounds.data) ? <Check className="size-3" /> : i + 1}
                    </span>
                    {s.label}
                    {s.optional && <span className="text-xs text-muted-foreground">optional</span>}
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-semibold">{STEPS[index].label}</h2>
          {step === 'basics' && <BasicsStep key={e?.id ?? 'new'} event={e} onSaved={(saved) => go('rounds', saved.id)} />}
          {e && step === 'rounds' && <RoundsStep eventId={e.id} rounds={rounds.data ?? []} onSaved={next} />}
          {e && step === 'tracks' && <TracksStep event={e} onDone={next} />}
          {e && step === 'details' && <DetailsStep event={e} onDone={next} />}
          {e && step === 'gallery' && <GalleryStep event={e} onDone={next} />}
          {e && step === 'contacts' && <ContactsStep event={e} onDone={next} />}
          {e && step === 'rewards' && <RewardsStep event={e} onDone={next} />}
          {e && step === 'host' && <HostStep event={e} onDone={next} />}
          {e && step === 'review' && <Review event={e} rounds={rounds.data ?? []} />}
        </Card>
      </div>
    </>
  )
}
