import { CheckCircle2, Circle, Palette, Pencil, UserRound } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useDepartments, useMyDetails, usePublicPortfolio } from '@/features/profile/api'
import { PortfolioView } from '@/features/profile/PortfolioView'
import { yearLabel } from '@/features/profile/years'
import { useSkillPassport } from '@/features/skills/api'
import { SkillPassportPanel } from '@/features/skills/SkillPassportPanel'
import { useProfileCompletion } from '@/features/student/useProfileCompletion'

/** The signed-in member's own profile: how others see them, plus what to fill in next. */
export function MyProfile() {
  const { session, profile } = useAuth()
  const me = session?.user.id
  const portfolio = usePublicPortfolio(me)
  const departments = useDepartments(profile?.college_id)
  const details = useMyDetails().data
  const passport = useSkillPassport()
  const completion = useProfileCompletion()
  const { hash } = useLocation()
  const ready = !portfolio.isPending
  useEffect(() => {
    if (ready && hash === '#skills') document.getElementById('skills')?.scrollIntoView()
  }, [ready, hash])

  if (portfolio.isPending || !me || !profile) return <Skeleton className="h-96 w-full" />
  const p = portfolio.data
  if (!p) return <EmptyState icon={UserRound} title="We couldn’t load your profile" />

  const department = departments.data?.find((d) => d.id === profile.department_id)?.name
  const checklist = completion.items
  const verified = new Set((passport.data?.skills ?? []).filter((x) => x.evidence.length > 0).map((x) => x.skill.toLowerCase()))
  const doneCount = completion.completed

  return (
    <>
      <PageHeader
        overline="You"
        title="My profile"
        description={[yearLabel(profile.year_of_study), department].filter(Boolean).join(' · ') || 'This is how other members see you.'}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/portfolio/edit">
                <Palette /> Customize portfolio
              </Link>
            </Button>
            <Button asChild>
              <Link to="/profile/edit">
                <Pencil /> Edit profile
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid gap-6">
          <PortfolioView data={p} verified={verified} />
          <Card id="skills" className="scroll-mt-20 p-5">
            <SkillPassportPanel />
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Your details</CardTitle>
            </CardHeader>
            <div className="grid gap-3 px-5 pb-5 text-sm">
              <p className="text-xs text-muted-foreground">Private. Visible to you and your college admins, not on your public profile.</p>
              {details ? (
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {(
                    [
                      ['Course', details.course],
                      ['Graduation year', details.graduation_year],
                      ['Roll or registration number', details.roll_number],
                      ['Phone', details.phone],
                      ['City', details.city],
                      ['Interests', details.interests.join(', ')],
                      ['GitHub', details.github_url],
                      ['LinkedIn', details.linkedin_url],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="truncate">{value || 'Not added'}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-text-2">You haven’t added any details yet.</p>
              )}
              <Button asChild variant="secondary" size="sm" className="justify-self-start">
                <Link to="/settings/account">
                  <Pencil /> {details ? 'Edit details' : 'Add details'}
                </Link>
              </Button>
            </div>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>
              Profile strength · {doneCount}/{checklist.length}
            </CardTitle>
          </CardHeader>
          <div className="px-5 pb-5">
            <div className="mb-3 h-2 overflow-hidden rounded-full bg-sunken" aria-hidden>
              <div className="h-full rounded-full bg-primary" style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
            </div>
            <ul className="grid gap-2 text-sm">
              {checklist.map((c) => (
                <li key={c.label}>
                  {c.done ? (
                    <span className="flex items-center gap-2 text-text-2">
                      <CheckCircle2 className="size-4 text-success" aria-hidden /> {c.label}
                    </span>
                  ) : (
                    <Link to={c.to} className="flex items-center gap-2 font-medium hover:text-primary-text">
                      <Circle className="size-4 text-text-3" aria-hidden /> {c.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>
    </>
  )
}
