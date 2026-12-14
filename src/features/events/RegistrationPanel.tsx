import { CheckCircle2, Clock, Hourglass, LogIn, XCircle } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { ConfirmButton } from '@/components/ConfirmButton'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateTime } from '@/lib/dates'
import type { OrinEvent, RegistrationStatus } from '@/lib/database.types'
import { useMyRegistration, useWithdraw } from './api'
import { NextStepCard } from './NextStepCard'
import { TeamCode } from './TeamCode'
import { closingNote, registrationWindow } from './registration'

const STATE: Record<Exclude<RegistrationStatus, 'withdrawn'>, { icon: typeof Clock; text: string; tone: string }> = {
  pending: { icon: Clock, text: 'Registered. Waiting for the organizers to approve.', tone: 'text-warning' },
  approved: { icon: CheckCircle2, text: 'You’re in! Your registration is approved.', tone: 'text-success' },
  waitlisted: { icon: Hourglass, text: 'You’re on the waitlist. We’ll let you know if a spot opens.', tone: 'text-warning' },
  rejected: { icon: XCircle, text: 'Your registration wasn’t approved for this event.', tone: 'text-danger' },
}

/** The "Register" area on the event page: shows the right action for who you are and where the event is. */
export function RegistrationPanel({ event }: { event: OrinEvent }) {
  const { session } = useAuth()
  const location = useLocation()
  const registration = useMyRegistration(event.id)
  const withdraw = useWithdraw(event.id)
  const window = registrationWindow(event)

  if (!session) {
    return window.open ? (
      <Button asChild className="w-full">
        <Link to="/sign-in" state={{ from: location.pathname }}>
          <LogIn /> Sign in to register
        </Link>
      </Button>
    ) : null
  }

  if (registration.isPending) return <Skeleton className="h-10 w-full" />

  const reg = registration.data
  if (reg && reg.status !== 'withdrawn') {
    const s = STATE[reg.status]
    return (
      <div className="flex flex-col gap-3">
        <p className={`flex items-start gap-2 text-sm font-medium ${s.tone}`}>
          <s.icon className="mt-0.5 size-4 shrink-0" aria-hidden /> {s.text}
        </p>
        {reg.team_id && <TeamCode teamId={reg.team_id} />}
        {reg.status === 'approved' || reg.status === 'pending' ? (
          <NextStepCard event={event} reg={reg} />
        ) : null}
        {(reg.status === 'pending' || reg.status === 'approved' || reg.status === 'waitlisted') && window.open && (
          <ConfirmButton
            className="self-start text-danger"
            disabled={withdraw.isPending}
            title="Withdraw from this event?"
            description="Your registration is cancelled and, if you’re in a team, your spot is released."
            confirmLabel="Withdraw"
            onConfirm={() => withdraw.mutate()}
          >
            Withdraw
          </ConfirmButton>
        )}
      </div>
    )
  }

  if (!window.open) {
    return (
      <p className="text-sm text-muted-foreground">
        {window.reason === 'not_yet'
          ? `Registration opens ${formatDateTime(window.opensAt)}.`
          : window.reason === 'closed'
            ? 'Registration is closed.'
            : 'Registration isn’t open yet.'}
      </p>
    )
  }

  return (
    <>
      <Button className="w-full" asChild>
        <Link to={`/events/${event.id}/register`}>Register now</Link>
      </Button>
      {event.registration_closes_at && (
        <p className="text-center text-xs text-muted-foreground">
          Closes {formatDateTime(event.registration_closes_at)}
          {closingNote(event) ? ` · ${closingNote(event)}` : ''}
        </p>
      )}
    </>
  )
}
