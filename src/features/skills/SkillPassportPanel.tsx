import { BadgeCheck } from 'lucide-react'
import { Link } from 'react-router'
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useSkillPassport } from './api'
import { formatDate } from '@/lib/dates'

/** Skills backed by certified events. Claimed skills stay marked as claimed. Shown on My profile. */
export function SkillPassportPanel() {
  const passport = useSkillPassport()
  const data = passport.data
  const top = (data?.skills ?? []).slice(0, 6).map((s) => ({ skill: s.skill, evidence: s.evidence.length }))
  const max = Math.max(3, ...top.map((t) => t.evidence))

  return (
    <div className="grid gap-4">
      <div>
        <h2 className="text-base font-semibold">Skills and evidence</h2>
        <p className="text-sm text-text-2">
          {data ? `Verified from ${data.events} ${data.events === 1 ? 'event' : 'events'} and ${data.certificates} ${data.certificates === 1 ? 'certificate' : 'certificates'}. These flow into your portfolio automatically.` : 'Loading…'}
        </p>
      </div>
      {passport.isPending ? (
        <Skeleton className="h-72 w-full" />
      ) : !data?.skills.length ? (
        <EmptyState icon={BadgeCheck} title="No skills yet" body="Add skills to your profile. They become verified as you earn certificates from events that exercise them." action={<Button asChild><Link to="/profile/edit">Edit profile</Link></Button>} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
          {top.length >= 3 && (
            <section className="rounded-lg border bg-card p-4">
              <div className="h-72" role="img" aria-label="Radar of verified evidence per skill">
                <ResponsiveContainer>
                  <RadarChart data={top} outerRadius="70%">
                    <PolarGrid />
                    <PolarRadiusAxis domain={[0, max]} tick={false} axisLine={false} />
                    <PolarAngleAxis dataKey="skill" tick={{ fontSize: 12 }} />
                    <Radar dataKey="evidence" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.2} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-center text-[12px] text-muted-foreground">Scale: certified events per skill</p>
            </section>
          )}
          <section className={top.length >= 3 ? 'overflow-x-auto rounded-lg border bg-card' : 'overflow-x-auto rounded-lg border bg-card lg:col-span-2'}>
            <table className="w-full text-[13px]">
              <thead className="border-b bg-sunken text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Skill</th>
                  <th className="px-4 py-2.5 font-medium">Level</th>
                  <th className="px-4 py-2.5 font-medium">Evidence</th>
                  <th className="px-4 py-2.5 font-medium">Last verified</th>
                </tr>
              </thead>
              <tbody>
                {data.skills.map((s) => (
                  <tr key={s.skill} className="border-t align-top">
                    <td className="px-4 py-3 font-medium">
                      {s.skill} {s.evidence.length > 0 && <BadgeCheck className="inline size-4 text-primary" aria-label="Verified" />}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-sunken px-2 py-0.5 text-[12px] font-medium text-text-2">{s.level}</span>
                    </td>
                    <td className="px-4 py-3 text-text-2">{s.evidence.length ? s.evidence.map((e) => e.event).join(', ') : 'Self-declared. Earn a certificate to verify.'}</td>
                    <td className="px-4 py-3 text-text-2">{s.lastVerified ? formatDate(s.lastVerified) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  )
}
