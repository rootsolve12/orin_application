import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton } from '@/components/ui/skeleton'
import type { OrinEvent, Round } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import { useEventRegistrations } from '../api'
import { computeStandings } from '../standings'
import { Trophy } from 'lucide-react'

/** Leaderboard preview from the scores so far (atlas ORG-36W to ORG-39W). Students see it once the event is completed. */
export function ResultsTab({ event, rounds }: { event: OrinEvent; rounds: Round[] | undefined }) {
  const regs = useEventRegistrations(event.id)
  const ids = (rounds ?? []).map((r) => r.id)
  const data = useQuery({
    queryKey: ['organizer', 'standings', event.id, ids],
    enabled: rounds !== undefined,
    queryFn: async () => {
      if (!ids.length) return { submissions: [], scores: [] }
      const { data: submissions, error } = await supabase.from('submissions').select('id, round_id, registration_id').in('round_id', ids)
      if (error) throw error
      const { data: scores, error: e2 } = submissions.length ? await supabase.from('scores').select('submission_id, total').in('submission_id', submissions.map((s) => s.id)) : { data: [], error: null }
      if (e2) throw e2
      return { submissions, scores }
    },
  })
  if (!rounds || !regs.data || !data.data) return <Skeleton className="h-48 w-full" />
  const standings = computeStandings({ registrations: regs.data, rounds, ...data.data })
  const published = event.status === 'completed' || event.status === 'archived'
  return (
    <div className="grid gap-4">
      <p className={published ? 'rounded-lg bg-success-soft p-3 text-sm text-success' : 'rounded-lg bg-sunken p-3 text-sm text-text-2'}>
        {published ? 'Published: participants can see this leaderboard.' : 'Preview only. Participants see the leaderboard when you mark the event completed.'}
      </p>
      {standings.length === 0 ? (
        <EmptyState icon={Trophy} title="No scores yet" body="Standings appear as evaluators score entries." action={undefined} />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-[13px]">
            <thead className="border-b bg-sunken text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Rank</th>
                <th className="px-4 py-2.5 font-medium">Entrant</th>
                {rounds.map((r) => (
                  <th key={r.id} className="px-4 py-2.5 text-right font-medium">
                    {r.name}
                  </th>
                ))}
                <th className="px-4 py-2.5 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((s) => (
                <tr key={s.entrant} className="border-t">
                  <td className="px-4 py-2.5 font-semibold">#{s.rank}</td>
                  <td className="px-4 py-2.5">{s.entrant}</td>
                  {rounds.map((r) => (
                    <td key={r.id} className="px-4 py-2.5 text-right tabular-nums">
                      {s.roundAvg[r.id]?.toFixed(1) ?? '–'}
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{s.total.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {published && (
        <Link to={`/events/${event.id}/results`} className="text-[13px] text-primary-text hover:underline">
          Open the participant view
        </Link>
      )}
    </div>
  )
}
