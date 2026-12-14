import { CheckCircle2, Circle } from 'lucide-react'
import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import type { OrinEvent, Round } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import { readinessChecks } from '../readiness'

function useQuizCounts(rounds: Round[] | undefined) {
  const ids = (rounds ?? []).filter((r) => r.type === 'quiz').map((r) => r.id)
  return useQuery({
    queryKey: ['organizer', 'quiz-counts', ids],
    enabled: rounds !== undefined,
    queryFn: async () => {
      if (!ids.length) return {} as Record<string, number>
      const { data, error } = await supabase.from('quiz_questions').select('round_id').in('round_id', ids)
      if (error) throw error
      return Object.fromEntries(ids.map((id) => [id, data.filter((q) => q.round_id === id).length]))
    },
  })
}

/** Readiness Inspector: what is still missing before participants see the event. */
export function ReadinessTab({ event, rounds, onOpenRounds }: { event: OrinEvent; rounds: Round[] | undefined; onOpenRounds: () => void }) {
  const counts = useQuizCounts(rounds)
  if (!rounds || !counts.data) return <Skeleton className="h-48 w-full" />
  const checks = readinessChecks(event, rounds, counts.data)
  const done = checks.filter((c) => c.ok).length
  return (
    <div className="grid max-w-2xl gap-4">
      <div>
        <p className="font-semibold">
          {done} of {checks.length} ready
        </p>
        <div className="mt-2 h-2 rounded-full bg-sunken">
          <div className="h-2 rounded-full bg-success" style={{ width: `${(done / checks.length) * 100}%` }} />
        </div>
      </div>
      <ul className="divide-y rounded-lg border bg-card">
        {checks.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-4 py-3 text-[13px]">
            {c.ok ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4 text-muted-foreground" />}
            <span className="flex-1">
              <span className="font-medium">{c.label}</span>
              {!c.ok && <span className="block text-muted-foreground">{c.hint}</span>}
            </span>
            {!c.ok &&
              (c.fixTo === 'rounds' ? (
                <button type="button" onClick={onOpenRounds} className="text-primary-text hover:underline">
                  Fix
                </button>
              ) : (
                <Link to={`/organizer/events/${event.id}/edit`} className="text-primary-text hover:underline">
                  Fix
                </Link>
              ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
