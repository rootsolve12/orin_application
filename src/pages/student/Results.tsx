import { Share2, Trophy } from 'lucide-react'
import { toast } from 'sonner'
import { Link, useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useEvent, useRounds } from '@/features/events/api'
import { useLeaderboard } from '@/features/projects/api'
import { winnerCardBlob } from '@/features/projects/winnerCard'

/** Final results and leaderboard for a completed event (atlas STU-46W). */
export function Results() {
  const { eventId } = useParams()
  const event = useEvent(eventId)
  const rounds = useRounds(eventId)
  const board = useLeaderboard(eventId)
  const rows = board.data ?? []
  const mine = rows.find((r) => r.is_mine)
  const roundList = rounds.data ?? []

  return (
    <div className="grid gap-6">
      <PageHeader
        title={event.data ? `${event.data.title} · Results` : 'Results'}
        badges={event.data ? <StatusBadge status={event.data.status} /> : undefined}
        actions={
          <Button variant="secondary" asChild>
            <Link to="/certificates">Get certificate</Link>
          </Button>
        }
      />
      {board.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState icon={Trophy} title="Results aren’t out yet" body="The leaderboard is published once the organizers mark this event completed." />
      ) : (
        <>
          {mine && (
            <section className="rounded-lg border bg-card p-5">
              <p className="t-over">Your result</p>
              <div className="mt-2 flex flex-wrap items-end gap-8">
                <Stat label="Rank" value={`#${mine.rank}`} hint={`of ${rows.length}`} />
                <Stat label="Final score" value={mine.total.toFixed(1)} />
                <Stat label="Entrant" value={mine.label} />
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={async () => {
                  const blob = await winnerCardBlob({ event: event.data?.title ?? 'Event results', rank: mine.rank, of: rows.length, score: mine.total })
                  if (!blob) return toast.error('Could not make the card.')
                  const file = new File([blob], 'orin-result.png', { type: 'image/png' })
                  if (navigator.canShare?.({ files: [file] })) {
                    await navigator.share({ files: [file], text: `I finished #${mine.rank} of ${rows.length} at ${event.data?.title ?? 'an event'} on Orin.` }).catch(() => {})
                    return
                  }
                  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'orin-result.png' })
                  a.click()
                  URL.revokeObjectURL(a.href)
                }}
              >
                <Share2 aria-hidden /> Share result card
              </Button>
            </section>
          )}
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-[13px]">
              <thead className="border-b bg-sunken text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Rank</th>
                  <th className="px-4 py-2.5 font-medium">Entrant</th>
                  {roundList.map((r) => (
                    <th key={r.id} className="px-4 py-2.5 text-right font-medium">{r.name}</th>
                  ))}
                  <th className="px-4 py-2.5 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.entrant} className={r.is_mine ? 'bg-primary-soft' : 'border-t'}>
                    <td className="px-4 py-2.5 font-semibold">#{r.rank}</td>
                    <td className="px-4 py-2.5">{r.label}{r.is_mine && ' (you)'}</td>
                    {roundList.map((rd) => (
                      <td key={rd.id} className="px-4 py-2.5 text-right tabular-nums">{r.round_scores[rd.id]?.toFixed(1) ?? '–'}</td>
                    ))}
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{r.total.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tracking-tight">
        {value} {hint && <span className="text-[13px] font-normal text-muted-foreground">{hint}</span>}
      </p>
    </div>
  )
}
