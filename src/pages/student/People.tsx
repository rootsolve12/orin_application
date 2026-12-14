import { Search, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useSearchPeople } from '@/features/people/api'
import { useAuth } from '@/auth/useAuth'
import { useColleges } from '@/features/events/api'
import { Avatar } from '@/features/profile/Avatar'

/** Find other members by name, college, headline or skill. People who set their portfolio to private are not listed. */
export function People() {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQ(text), 300)
    return () => clearTimeout(t)
  }, [text])
  const results = useSearchPeople(q)
  const { profile } = useAuth()
  const colleges = useColleges()
  const myCollege = profile?.college_id ? colleges.data?.get(profile.college_id)?.name : undefined
  const ideas = [...(myCollege ? [myCollege] : []), ...(profile?.skills ?? []).slice(0, 5)]
  const short = q.trim().length < 2

  return (
    <>
      <PageHeader overline="Community" title="People" description="Find teammates and friends by name, college, headline or skill." />
      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          aria-label="Search people"
          placeholder="Try a name, “robotics”, or a college"
          className="pl-9"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
      </div>

      {short ? (
        <div className="grid gap-4">
          <EmptyState icon={UsersRound} title="Search for someone" body="Type at least two letters. You can only find people who allow it in their portfolio privacy settings." />
          {ideas.length > 0 && (
            <section className="grid gap-2">
              <h2 className="text-sm font-semibold">Start from what you already have</h2>
              <div className="flex flex-wrap gap-2">
                {ideas.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setText(idea)}
                    className="rounded-full border border-border bg-surface px-3 py-1.5 text-[13px] font-medium hover:bg-surface-muted"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : results.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : results.isError ? (
        <EmptyState icon={UsersRound} title="Search didn’t work" body="Check your connection and try again." />
      ) : results.data.length === 0 ? (
        <EmptyState icon={UsersRound} title={`No one found for “${q.trim()}”`} body="Try a shorter name, or search by skill or college." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {results.data.map((p) => (
            <li key={p.id}>
              <Link to={`/p/${p.id}`} className="block h-full">
                <Card className="flex h-full items-start gap-3 p-4 transition-shadow hover:shadow-[var(--shadow-2)]">
                  <Avatar name={p.full_name} url={p.avatar_url} className="size-11 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-semibold">{p.full_name}</p>
                    {p.headline && <p className="truncate text-[13px] text-text-2">{p.headline}</p>}
                    {p.college && <p className="truncate text-[12.5px] text-muted-foreground">{p.college}</p>}
                    {p.skills.length > 0 && (
                      <p className="mt-2 flex flex-wrap gap-1">
                        {p.skills.slice(0, 3).map((s) => (
                          <span key={s} className="rounded-full bg-primary-soft px-2 py-0.5 text-[11.5px] font-medium text-primary-text">
                            {s}
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
