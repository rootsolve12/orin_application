import { PaymentCard } from '@/features/payments/PaymentCard'
import { formatFee } from '@/features/payments/money'
import { ArrowLeft, ArrowRight, CheckCircle2, Copy, SearchX, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { Stepper } from '@/components/Stepper'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldError, Input, Label, Select, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useColleges, useEvent, useMyRegistration, useRegister, useTeam } from '@/features/events/api'
import { EventBanner } from '@/features/events/EventCard'
import { registrationWindow, teamLabel } from '@/features/events/registration'
import { Avatar } from '@/features/profile/Avatar'
import { useUpdateProfile } from '@/features/profile/api'
import { YEAR_OPTIONS, parseSkills, yearLabel } from '@/features/profile/years'
import { useAuth } from '@/auth/useAuth'
import type { YearOfStudy } from '@/lib/database.types'
import { usePageCrumb } from '@/layouts/crumbs'
import { formatDate } from '@/lib/dates'
import type { OrinEvent } from '@/lib/database.types'
import { cn } from '@/lib/utils'

type Mode = 'solo' | 'new-team' | 'join-team'

function TeamPanel({ teamId }: { teamId: string }) {
  const team = useTeam(teamId)
  if (!team.data) return <Skeleton className="h-40 w-full" />
  const { team: t, members } = team.data
  const copy = () => {
    void navigator.clipboard.writeText(t.join_code)
    toast.success('Team code copied')
  }
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mb-2 text-[13px] font-medium">
          Members <span className="font-normal text-muted-foreground">· {members.length}</span>
        </p>
        <ul className="divide-y divide-divider rounded-[var(--radius-card)] border border-border">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={m.full_name || 'Member'} url={m.avatar_url} className="size-8" />
              <span className="flex-1 text-[13.5px] font-medium">
                {m.full_name || 'Member'}
                {m.id === t.leader_id && <span className="block text-xs font-normal text-muted-foreground">Team lead</span>}
              </span>
              <span className="inline-flex h-[22px] items-center gap-[5px] rounded-full bg-[var(--st-done-bg)] px-2 text-xs font-medium text-[var(--st-done)]">
                <span aria-hidden className="size-1.5 rounded-full bg-current" /> Joined
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-[var(--radius-card)] border border-border p-4">
        <p className="t-over">Share team code</p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <code className="font-mono text-[22px] font-medium tracking-[.12em]">{t.join_code}</code>
          <Button variant="secondary" size="sm" onClick={copy}>
            <Copy /> Copy
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Teammates join from the event page with Register → Join a team.</p>
      </div>
    </div>
  )
}

function Summary({ event, collegeName }: { event: OrinEvent; collegeName?: string }) {
  return (
    <Card className="overflow-hidden">
      <EventBanner event={event} className="h-[90px]" />
      <div className="flex flex-col gap-3 p-4">
        <div>
          <p className="text-[15px] font-semibold">{event.title}</p>
          <p className="text-[13px] text-muted-foreground">{[collegeName, event.starts_at && formatDate(event.starts_at)].filter(Boolean).join(' · ')}</p>
        </div>
        <dl className="flex flex-col gap-1.5 border-t border-divider pt-3 text-[13px]">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Format</dt>
            <dd>{teamLabel(event)}</dd>
          </div>
          {event.capacity && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Capacity</dt>
              <dd>{event.capacity}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Fee</dt>
            <dd>{formatFee(event.fee_amount)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Approval</dt>
            <dd>Reviewed by the organizers</dd>
          </div>
        </dl>
      </div>
    </Card>
  )
}

export function RegisterPage() {
  const { eventId } = useParams()
  const event = useEvent(eventId)
  const colleges = useColleges()
  const mine = useMyRegistration(eventId)
  usePageCrumb('Register')
  const register = useRegister(eventId ?? '')
  const [step, setStep] = useState(0)
  const [mode, setMode] = useState<Mode | null>(null)
  const [teamName, setTeamName] = useState('')
  const [track, setTrack] = useState('')
  const [code, setCode] = useState('')
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState<string>()
  const { profile, refreshProfile } = useAuth()
  const updateProfile = useUpdateProfile({ silent: true })
  // About-you answers start from the saved profile; null means "not edited yet".
  const [yearEdit, setYearEdit] = useState<string | null>(null)
  const [headlineEdit, setHeadlineEdit] = useState<string | null>(null)
  const [skillsEdit, setSkillsEdit] = useState<string | null>(null)
  const [bioEdit, setBioEdit] = useState<string | null>(null)
  const year = yearEdit ?? profile?.year_of_study ?? ''
  const headline = headlineEdit ?? profile?.headline ?? ''
  const skillsText = skillsEdit ?? (profile?.skills ?? []).join(', ')
  const bio = bioEdit ?? profile?.bio ?? ''

  if (event.isPending || mine.isPending) return <Skeleton className="h-96 w-full" />
  const e = event.data
  if (!e) return <EmptyState icon={SearchX} title="This event doesn’t exist or isn’t public yet." />
  const collegeName = colleges.data?.get(e.college_id)?.name
  const allowsSolo = e.team_min <= 1
  const allowsTeams = e.team_max > 1
  const chosen = mode ?? (allowsSolo ? 'solo' : 'new-team')
  const steps = chosen === 'solo' ? ['Participation', 'About you', 'Review'] : ['Participation', 'Team', 'About you', 'Review']
  const reg = mine.data && mine.data.status !== 'withdrawn' ? mine.data : null
  const window = registrationWindow(e)

  if (reg) {
    return (
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="flex flex-col gap-5 p-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" aria-hidden />
            <div>
              <h1 className="text-[19px] leading-[26px] font-semibold">
                {reg.status === 'approved' ? 'You’re in' : reg.status === 'waitlisted' ? 'You’re on the waitlist' : 'Registration sent'}
              </h1>
              <p className="text-[13px] text-muted-foreground">
                {reg.status === 'pending' ? 'The organizers will review it. We’ll let you know in your Inbox.' : `For ${e.title}.`}
              </p>
            </div>
          </div>
          <PaymentCard event={e} reg={reg} />
          {reg.team_id && <TeamPanel teamId={reg.team_id} />}
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to={`/events/${e.id}/workspace`}>
                Open event workspace <ArrowRight />
              </Link>
            </Button>
            {reg.team_id && (
              <Button asChild variant="secondary">
                <Link to={`/teams/${reg.team_id}`}>Team space</Link>
              </Button>
            )}
            <Button asChild variant="secondary">
              <Link to={`/events/${e.id}`}>Back to event</Link>
            </Button>
          </div>
        </Card>
        <Summary event={e} collegeName={collegeName} />
      </div>
    )
  }

  if (!window.open) {
    return (
      <EmptyState
        icon={SearchX}
        title="Registration isn’t open"
        body={window.reason === 'closed' ? 'Registration for this event has closed.' : 'Check the event page for when it opens.'}
        action={
          <Button asChild size="sm">
            <Link to={`/events/${e.id}`}>Back to event</Link>
          </Button>
        }
      />
    )
  }

  const submit = async () => {
    setError(undefined)
    try {
      // Keep the profile in step with what they just told us, so organizers and other members see it.
      await updateProfile.mutateAsync({
        year_of_study: (year || null) as YearOfStudy | null,
        headline: headline.trim() || null,
        skills: parseSkills(skillsText),
        bio: bio.trim() || null,
      })
      await refreshProfile()
      await register.mutateAsync(
        chosen === 'solo'
          ? { kind: 'solo', answers: track ? { track } : {} }
          : chosen === 'new-team'
            ? { kind: 'new-team', teamName: teamName.trim(), answers: track ? { track } : {} }
            : { kind: 'join-team', code: code.trim() },
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  const next = () => {
    setError(undefined)
    if (steps[step] === 'Team') {
      if (chosen === 'new-team' && !teamName.trim()) return setError('Give your team a name')
      if (chosen === 'join-team' && code.trim().length < 4) return setError('Enter the code your team lead shared')
    }
    if (steps[step] === 'About you') {
      if (!year) return setError('Pick your year of study')
      if (headline.trim().length < 3) return setError('Add a short headline, like “Mechanical engineering student”')
    }
    setStep(step + 1)
  }

  const options: { value: Mode; label: string; hint: string }[] = [
    ...(allowsSolo ? [{ value: 'solo' as const, label: 'Just me', hint: allowsTeams ? 'Take part on your own' : 'Individual event' }] : []),
    ...(allowsTeams
      ? [
          { value: 'new-team' as const, label: 'Create a team', hint: `You lead it and share a code · ${teamLabel(e)}` },
          { value: 'join-team' as const, label: 'Join a team', hint: 'Use the code your team lead shared' },
        ]
      : []),
  ]

  return (
    <>
      <Stepper steps={steps} current={step} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="flex flex-col gap-5 p-5">
          {steps[step] === 'Participation' && (
            <>
              <h1 className="text-[19px] leading-[26px] font-semibold">How are you taking part?</h1>
              <fieldset className="grid gap-2">
                <legend className="sr-only">Participation</legend>
                {options.map((o) => (
                  <label
                    key={o.value}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-[var(--radius-card)] border border-border p-4 hover:bg-surface-muted',
                      chosen === o.value && 'border-primary bg-primary-soft hover:bg-primary-soft',
                    )}
                  >
                    <input type="radio" name="mode" checked={chosen === o.value} onChange={() => setMode(o.value)} className="size-[18px] accent-[var(--primary)]" />
                    <span>
                      <span className="block text-[14px] font-medium">{o.label}</span>
                      <span className="block text-[13px] text-muted-foreground">{o.hint}</span>
                    </span>
                    {o.value !== 'solo' && <Users className="ml-auto size-5 text-muted-foreground" aria-hidden />}
                  </label>
                ))}
              </fieldset>
              {chosen === 'solo' && e.theme_tracks.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="track">Track</Label>
                  <Select id="track" value={track} onChange={(ev) => setTrack(ev.target.value)}>
                    <option value="">Decide later</option>
                    {e.theme_tracks.map((t) => (
                      <option key={t.title}>{t.title}</option>
                    ))}
                  </Select>
                </div>
              )}
            </>
          )}

          {steps[step] === 'Team' && (
            <>
              <h1 className="text-[19px] leading-[26px] font-semibold">{chosen === 'new-team' ? 'Set up your team' : 'Join your team'}</h1>
              {chosen === 'new-team' ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="team-name">Team name</Label>
                    <Input id="team-name" maxLength={80} value={teamName} onChange={(ev) => setTeamName(ev.target.value)} autoFocus />
                  </div>
                  {e.theme_tracks.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="team-track">Track</Label>
                      <Select id="team-track" value={track} onChange={(ev) => setTrack(ev.target.value)}>
                        <option value="">Decide later</option>
                        {e.theme_tracks.map((t) => (
                          <option key={t.title}>{t.title}</option>
                        ))}
                      </Select>
                    </div>
                  )}
                  <p className="text-[13px] text-muted-foreground sm:col-span-2">
                    After you register you get a team code. Teammates use it to join, up to {e.team_max} people.
                  </p>
                </div>
              ) : (
                <div className="flex max-w-sm flex-col gap-1.5">
                  <Label htmlFor="code">Team code</Label>
                  <Input id="code" autoComplete="off" className="font-mono tracking-widest uppercase" maxLength={12} value={code} onChange={(ev) => setCode(ev.target.value)} autoFocus />
                </div>
              )}
            </>
          )}

          {steps[step] === 'About you' && (
            <>
              <div>
                <h1 className="text-[19px] leading-[26px] font-semibold">Tell the organizers about you</h1>
                <p className="text-[13px] text-muted-foreground">This also fills your Orin profile, so you only write it once.</p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="year">Year of study</Label>
                <Select id="year" value={year} onChange={(ev) => setYearEdit(ev.target.value)}>
                  <option value="">Select</option>
                  {YEAR_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="headline">Headline</Label>
                <Input id="headline" maxLength={120} placeholder="Mechanical engineering student" value={headline} onChange={(ev) => setHeadlineEdit(ev.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="skills">Skills (comma separated)</Label>
                <Input id="skills" placeholder="Python, CAD, public speaking" value={skillsText} onChange={(ev) => setSkillsEdit(ev.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="bio">About you (optional)</Label>
                <Textarea id="bio" rows={3} maxLength={600} value={bio} onChange={(ev) => setBioEdit(ev.target.value)} />
              </div>
            </>
          )}

          {steps[step] === 'Review' && (
            <>
              <h1 className="text-[19px] leading-[26px] font-semibold">Review and register</h1>
              <dl className="divide-y divide-divider rounded-[var(--radius-card)] border border-border text-[13.5px]">
                <div className="flex justify-between gap-3 px-4 py-3">
                  <dt className="text-muted-foreground">Taking part</dt>
                  <dd>{options.find((o) => o.value === chosen)?.label}</dd>
                </div>
                {chosen === 'new-team' && (
                  <div className="flex justify-between gap-3 px-4 py-3">
                    <dt className="text-muted-foreground">Team name</dt>
                    <dd>{teamName}</dd>
                  </div>
                )}
                {chosen === 'join-team' && (
                  <div className="flex justify-between gap-3 px-4 py-3">
                    <dt className="text-muted-foreground">Team code</dt>
                    <dd className="font-mono">{code.toUpperCase()}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3 px-4 py-3">
                  <dt className="text-muted-foreground">About you</dt>
                  <dd className="text-right">{[headline.trim(), yearLabel(year)].filter(Boolean).join(' · ')}</dd>
                </div>
                {track && (
                  <div className="flex justify-between gap-3 px-4 py-3">
                    <dt className="text-muted-foreground">Track</dt>
                    <dd>{track}</dd>
                  </div>
                )}
              </dl>
              <label className="flex items-start gap-2.5 text-[13.5px]">
                <input type="checkbox" checked={agree} onChange={(ev) => setAgree(ev.target.checked)} className="mt-0.5 size-[18px] accent-[var(--primary)]" />
                <span>
                  I’ve read the event’s{' '}
                  <Link to={`/events/${e.id}`} className="text-primary-text hover:underline" target="_blank" rel="noopener">
                    details and rules
                  </Link>{' '}
                  and my profile details are correct.
                </span>
              </label>
            </>
          )}

          <FieldError message={error} />
          <div className="flex items-center justify-between gap-3 pt-1">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                <ArrowLeft /> Back
              </Button>
            ) : (
              <Button variant="ghost" asChild>
                <Link to={`/events/${e.id}`}>
                  <ArrowLeft /> Event
                </Link>
              </Button>
            )}
            {steps[step] === 'Review' ? (
              <Button disabled={!agree || register.isPending} onClick={() => void submit()}>
                {register.isPending ? 'Registering…' : 'Register'}
              </Button>
            ) : (
              <Button onClick={next}>
                Continue <ArrowRight />
              </Button>
            )}
          </div>
        </Card>
        <Summary event={e} collegeName={collegeName} />
      </div>
    </>
  )
}
