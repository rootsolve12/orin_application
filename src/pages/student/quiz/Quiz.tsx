import { ArrowLeft, ArrowRight, Flag, Timer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useEvent, useRounds } from '@/features/events/api'
import { useQuiz, useSaveAnswer, useSubmitQuiz } from '@/features/events/quiz'
import type { QuizPayload } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const LETTERS = 'ABCDEFGH'

/** Full-screen timed quiz (atlas STU-35W). Every answer is saved as you go; grading happens in the database. */
export function Quiz() {
  const { eventId, roundId = '' } = useParams()
  const quiz = useQuiz(roundId)
  const event = useEvent(eventId)
  const rounds = useRounds(eventId)
  const roundName = rounds.data?.find((r) => r.id === roundId)?.name

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-14 items-center gap-4 border-b bg-card px-5">
        <Logo />
        <span className="text-[13px] font-semibold">{[event.data?.title, roundName].filter(Boolean).join(' · ')}</span>
      </header>
      {quiz.isPending ? (
        <Skeleton className="m-8 h-64" />
      ) : quiz.isError ? (
        <div className="p-8">
          <EmptyState
            icon={Timer}
            title="Can’t open this quiz"
            body={quiz.error.message}
            action={
              <Button asChild>
                <Link to={`/events/${eventId}/workspace`}>Back to workspace</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <QuizBody key={quiz.data.attempt.id} payload={quiz.data} roundId={roundId} eventId={eventId!} />
      )}
    </div>
  )
}

function QuizBody({ payload, roundId, eventId }: { payload: QuizPayload; roundId: string; eventId: string }) {
  const { attempt, questions } = payload
  const save = useSaveAnswer(roundId)
  const submit = useSubmitQuiz(roundId)
  const [answers, setAnswers] = useState<Record<string, number>>(attempt.answers)
  const [flagged, setFlagged] = useState<string[]>(attempt.flagged)
  const [index, setIndex] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const done = attempt.submitted_at !== null
  const deadline = attempt.deadline ? new Date(attempt.deadline).getTime() : null
  const left = deadline ? Math.max(0, deadline - now) : null
  const autoSubmitted = useRef(false)

  useEffect(() => {
    if (done) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [done])

  useEffect(() => {
    if (!done && left === 0 && !autoSubmitted.current) {
      autoSubmitted.current = true
      submit.mutate(attempt.id)
    }
  }, [done, left, submit, attempt.id])

  if (done) {
    return (
      <div className="mx-auto w-full max-w-xl p-8">
        <EmptyState
          icon={Timer}
          title="Quiz submitted"
          body={`You scored ${attempt.score} of ${attempt.max_score}. The organizers will use this when they publish round results.`}
          action={
            <Button asChild>
              <Link to={`/events/${eventId}/workspace`}>Back to workspace</Link>
            </Button>
          }
        />
      </div>
    )
  }

  const q = questions[index]
  const choice = answers[q.id]
  const isFlagged = flagged.includes(q.id)
  const answered = Object.keys(answers).length

  function persist(qid: string, c: number | null, f: boolean) {
    save.mutate({ attempt: attempt.id, question: qid, choice: c, flag: f })
  }
  function pick(i: number) {
    setAnswers((a) => ({ ...a, [q.id]: i }))
    persist(q.id, i, isFlagged)
  }
  function toggleFlag() {
    const f = !isFlagged
    setFlagged((l) => (f ? [...l, q.id] : l.filter((x) => x !== q.id)))
    persist(q.id, choice ?? null, f)
  }
  const mm = left === null ? null : `${String(Math.floor(left / 60000)).padStart(2, '0')}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`

  return (
    <div className="grid flex-1 md:grid-cols-[280px_1fr]">
      <aside className="border-b bg-card p-5 md:border-r md:border-b-0">
        <p className="t-over">
          Questions · {answered} of {questions.length} answered
        </p>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {questions.map((x, i) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setIndex(i)}
              className={cn(
                'h-10 rounded-md border text-[13px] font-semibold',
                answers[x.id] !== undefined && 'border-transparent bg-primary-soft text-primary-text',
                flagged.includes(x.id) && 'border-warning bg-warning-soft text-warning',
                i === index && 'border-transparent bg-primary text-primary-foreground',
              )}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </aside>
      <main className="p-6 md:p-10">
        <div className="mx-auto grid max-w-3xl gap-6">
          <div className="flex flex-wrap items-center gap-3">
            {mm && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-warning-soft px-3 py-1.5 font-mono text-[15px] font-semibold text-warning" role="timer">
                <Timer className="size-4" /> {mm}
              </span>
            )}
            <Button
              className="ml-auto"
              onClick={() => {
                if (window.confirm(`Submit now? ${questions.length - answered} unanswered.`)) submit.mutate(attempt.id)
              }}
              disabled={submit.isPending}
            >
              Submit quiz
            </Button>
          </div>
          <div className="flex items-center justify-between text-[13px] text-muted-foreground">
            <span>
              Question {index + 1} of {questions.length} · {q.marks} {q.marks === 1 ? 'mark' : 'marks'}
            </span>
            <button type="button" onClick={toggleFlag} className={cn('inline-flex items-center gap-1.5', isFlagged && 'font-semibold text-warning')}>
              <Flag className="size-4" /> {isFlagged ? 'Flagged' : 'Flag for review'}
            </button>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight whitespace-pre-wrap">{q.prompt}</h1>
          <div className="grid gap-3" role="radiogroup">
            {q.options.map((o, i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={choice === i}
                onClick={() => pick(i)}
                className={cn('flex items-center gap-3 rounded-lg border bg-card px-4 py-4 text-left text-[14px]', choice === i && 'border-primary bg-primary-soft')}
              >
                <span className={cn('flex size-5 items-center justify-center rounded-full border', choice === i && 'border-primary bg-primary')}>
                  {choice === i && <span className="size-2 rounded-full bg-white" />}
                </span>
                <span className="text-muted-foreground">{LETTERS[i]}</span>
                {o}
              </button>
            ))}
          </div>
          <div className="flex justify-between">
            <Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              <ArrowLeft className="size-4" /> Previous
            </Button>
            <Button disabled={index === questions.length - 1} onClick={() => setIndex(index + 1)}>
              Save and next <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
