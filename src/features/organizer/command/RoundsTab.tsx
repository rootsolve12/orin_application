import { ExternalLink, ListOrdered, Paperclip, Send, Star } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { Markdown } from '@/components/Markdown'
import { ResponsiveTable } from '@/components/ResponsiveTable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmButton } from '@/components/ConfirmButton'
import { QuizPanel } from './QuizPanel'
import { useOutcomesForEvent } from './useOutcomesForEvent'
import { openProjectFile } from '@/features/projects/api'
import { ROUND_TYPE_LABEL } from '@/features/events/rounds'
import type { Round, Score, Submission } from '@/lib/database.types'
import { type RegistrationRow, useEventRegistrations, useRoundReview, useSaveScore, useSetOutcomes } from '../api'
import { DEFAULT_RUBRIC, averageScore, rubricMax } from '../rubric'

function ScoreDialog({
  round,
  person,
  submission,
  myScore,
  onClose,
}: {
  round: Round
  person: RegistrationRow
  submission: Submission
  myScore?: Score
  onClose: () => void
}) {
  const rubric = round.rubric.length ? round.rubric : DEFAULT_RUBRIC
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(rubric.map((c) => [c.name, myScore?.criteria[c.name] ?? 0])),
  )
  const [comment, setComment] = useState(myScore?.comment ?? '')
  const save = useSaveScore(round.id)
  const total = Object.values(values).reduce((a, b) => a + b, 0)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`${person.teamName ?? person.name} · ${round.name}`} className="max-w-2xl">
        <div className="flex flex-col gap-5">
          <section className="rounded-lg bg-surface-muted p-4">
            <Markdown>{submission.content || '_No description._'}</Markdown>
            {submission.files.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1">
                {submission.files.map((f) => (
                  <li key={f.path}>
                    <button type="button" onClick={() => void openProjectFile(f.path)} className="flex items-center gap-1 text-sm text-primary hover:underline">
                      <Paperclip className="size-3.5" /> {f.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {submission.links.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1">
                {submission.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm text-primary hover:underline">
                      <ExternalLink className="size-3.5" /> {l.label || l.url}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              save.mutate({ submissionId: submission.id, criteria: values, comment }, { onSuccess: onClose })
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {rubric.map((c) => (
                <div key={c.name} className="flex items-center justify-between gap-3">
                  <Label htmlFor={`c-${c.name}`}>{c.name}</Label>
                  <div className="flex items-center gap-1">
                    <Input
                      id={`c-${c.name}`}
                      type="number"
                      min={0}
                      max={c.max}
                      className="w-20"
                      value={values[c.name]}
                      onChange={(e) =>
                        setValues({ ...values, [c.name]: Math.max(0, Math.min(c.max, Number(e.target.value) || 0)) })
                      }
                    />
                    <span className="text-xs text-muted-foreground">/ {c.max}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="comment">Comment (shown to the team as anonymous feedback once results are published)</Label>
              <Textarea id="comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">
                Total {total} / {rubricMax(rubric)}
              </span>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? 'Saving…' : 'Save score'}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function RoundReview({ round, earlierRounds }: { round: Round; earlierRounds: string[] }) {
  const { session } = useAuth()
  const regs = useEventRegistrations(round.event_id)
  const review = useRoundReview(round.id)
  const prior = useOutcomesForEvent(earlierRounds)
  const setOutcomes = useSetOutcomes(round.id)
  const [scoringId, setScoringId] = useState<string | null>(null)
  const [advance, setAdvance] = useState<Set<string> | null>(null)

  // Eligible: approved, and not eliminated in an earlier round.
  const eligible = useMemo(() => {
    if (!regs.data || !prior.data) return undefined
    return regs.data.filter((r) => r.status === 'approved' && !prior.data.has(r.id))
  }, [regs.data, prior.data])

  const rows = useMemo(() => {
    if (!eligible || !review.data) return undefined
    return eligible
      .map((r) => {
        const sub = review.data.submissions.get(r.id)
        const scores = sub ? review.data.scores.filter((s) => s.submission_id === sub.id) : []
        return {
          ...r,
          submission: sub,
          avg: averageScore(scores.map((s) => Number(s.total))),
          judges: scores.length,
          mine: scores.find((s) => s.judge_id === session?.user.id),
          outcome: review.data.outcomes.get(r.id),
        }
      })
      .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1))
  }, [eligible, review.data, session])

  const chosen =
    advance ??
    new Set(
      rows
        ?.filter((r) => r.outcome === 'advanced' || (!r.outcome && round.cutoff !== null && rows.indexOf(r) < round.cutoff && r.avg !== null))
        .map((r) => r.id) ?? [],
    )
  const scoring = rows?.find((r) => r.id === scoringId)
  const published = rows?.some((r) => r.outcome && r.outcome !== 'pending')
  const rubric = round.rubric.length ? round.rubric : DEFAULT_RUBRIC

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {ROUND_TYPE_LABEL[round.type]} · scored out of {rubricMax(rubric)} across {rubric.length} criteria
        {round.cutoff ? ` · top ${round.cutoff} advance` : ''}. Ranked by average score.
      </p>
      <ResponsiveTable
        caption={`${round.name} participants`}
        rows={rows}
        rowKey={(r) => r.id}
        loading={<Skeleton className="h-48 w-full" />}
        empty={<EmptyState icon={ListOrdered} title="No approved participants in this round yet." />}
        columns={[
          {
            key: 'adv',
            header: 'Advance',
            className: 'w-20',
            cell: (r) => (
              <input
                type="checkbox"
                className="size-4 accent-[var(--primary)]"
                aria-label={`Advance ${r.teamName ?? r.name}`}
                checked={chosen.has(r.id)}
                onChange={() => {
                  const next = new Set(chosen)
                  if (next.has(r.id)) next.delete(r.id)
                  else next.add(r.id)
                  setAdvance(next)
                }}
              />
            ),
          },
          { key: 'who', header: 'Participant', cell: (r) => <span className="font-medium">{r.teamName ?? r.name}</span> },
          { key: 'sub', header: 'Submission', cell: (r) => (r.submission ? 'Submitted' : <span className="text-muted-foreground">None</span>) },
          {
            key: 'score',
            header: 'Avg score',
            cell: (r) => (r.avg === null ? '–' : `${r.avg} (${r.judges} ${r.judges === 1 ? 'judge' : 'judges'})`),
          },
          {
            key: 'result',
            header: 'Result',
            cell: (r) =>
              r.outcome === 'advanced' ? (
                <span className="text-success">Advanced</span>
              ) : r.outcome === 'eliminated' ? (
                <span className="text-danger">Out</span>
              ) : (
                '–'
              ),
          },
          {
            key: 'act',
            header: '',
            className: 'text-right',
            cell: (r) =>
              r.submission ? (
                <Button size="sm" variant={r.mine ? 'ghost' : 'soft'} onClick={() => setScoringId(r.id)}>
                  <Star /> {r.mine ? 'Edit score' : 'Score'}
                </Button>
              ) : null,
          },
        ]}
      />
      {rows && rows.length > 0 && (
        <div className="flex items-center justify-end gap-3">
          <span className="text-sm text-muted-foreground">
            {chosen.size} advancing · {rows.length - chosen.size} out
          </span>
          <ConfirmButton
            className="bg-primary text-primary-foreground hover:bg-primary-hover"
            disabled={setOutcomes.isPending}
            title={published ? 'Update results?' : 'Publish results?'}
            description={`${chosen.size} will advance and ${rows.length - chosen.size} will be marked out. Everyone is notified.`}
            confirmLabel={published ? 'Update results' : 'Publish results'}
            onConfirm={() =>
              setOutcomes.mutate({
                advanced: [...chosen],
                eliminated: rows.filter((r) => !chosen.has(r.id)).map((r) => r.id),
              })
            }
          >
            <Send /> {published ? 'Update results' : 'Publish results'}
          </ConfirmButton>
        </div>
      )}
      {scoring?.submission && (
        <ScoreDialog
          round={round}
          person={scoring}
          submission={scoring.submission}
          myScore={scoring.mine}
          onClose={() => setScoringId(null)}
        />
      )}
    </div>
  )
}

export function RoundsTab({ rounds }: { rounds: Round[] | undefined }) {
  const [roundId, setRoundId] = useState<string>()
  if (rounds === undefined) return <Skeleton className="h-48 w-full" />
  if (rounds.length === 0) return <EmptyState icon={ListOrdered} title="Add rounds to this event to start shortlisting." />
  const current = rounds.find((r) => r.id === roundId) ?? rounds[0]
  const earlier = rounds.filter((r) => r.position < current.position).map((r) => r.id)
  return (
    <div className="flex flex-col gap-4">
      <Select aria-label="Round" className="w-auto self-start" value={current.id} onChange={(e) => setRoundId(e.target.value)}>
        {rounds.map((r, i) => (
          <option key={r.id} value={r.id}>
            Round {i + 1}: {r.name}
          </option>
        ))}
      </Select>
      {current.type === 'quiz' ? (
        <QuizPanel key={current.id} round={current} />
      ) : (
        <RoundReview key={current.id} round={current} earlierRounds={earlier} />
      )}
    </div>
  )
}
