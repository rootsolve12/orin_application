import { ArrowRight, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/button'
import { nextSteps } from '@/features/student/nextStep'
import type { OrinEvent, Registration } from '@/lib/database.types'
import { useRounds } from './api'

/** After registering: one clear next action, then two quieter follow-ups. Fewer choices means a faster decision. */
export function NextStepCard({ event, reg }: { event: OrinEvent; reg: Pick<Registration, 'status' | 'team_id'> }) {
  const { profile } = useAuth()
  const rounds = useRounds(event.id)
  const [now] = useState(() => Date.now())
  const open = rounds.data?.find((r) => r.ends_at && new Date(r.ends_at).getTime() > now && (!r.starts_at || new Date(r.starts_at).getTime() <= now))
  const steps = nextSteps({
    eventId: event.id,
    status: reg.status,
    teamEvent: event.team_max > 1,
    hasTeam: Boolean(reg.team_id),
    openRound: open?.ends_at ? { name: open.name, endsAt: open.ends_at } : null,
    profile: profile ?? null,
  })
  const [first, ...rest] = steps
  if (!first) return null
  return (
    <div className="m-reveal grid gap-3 rounded-xl border border-primary/25 bg-primary-soft p-4">
      <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-primary-text uppercase">
        <Sparkles className="size-3.5" aria-hidden /> Your next step
      </p>
      <div>
        <p className="font-semibold">{first.title}</p>
        <p className="text-sm text-text-2">{first.why}</p>
      </div>
      <Button asChild className="w-full">
        <Link to={first.to}>
          {first.cta} <ArrowRight />
        </Link>
      </Button>
      {rest.length > 0 && (
        <p className="text-xs text-text-2">
          Then:{' '}
          {rest.slice(0, 2).map((s, i) => (
            <span key={s.id}>
              {i > 0 && ' · '}
              <Link to={s.to} className="font-medium text-primary-text hover:underline">
                {s.title}
              </Link>
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
