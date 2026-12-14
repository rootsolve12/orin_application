import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useDismissNps, useNpsPrompt, useSubmitNps } from './api'

const MAX = 500

/** A bordered card at the top of Home asking how likely someone is to recommend Orin. Shows once the database says it may. */
export function NpsCard() {
  const { show } = useNpsPrompt()
  const submit = useSubmitNps()
  const dismiss = useDismissNps()
  const [score, setScore] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [thanked, setThanked] = useState(false)

  if (thanked) {
    return (
      <Card role="status" className="border-primary/40 bg-primary-soft p-4 text-sm font-medium text-primary-text">
        Thank you. Your answer helps us decide what to fix next.
      </Card>
    )
  }
  if (!show) return null

  return (
    <Card className="border-primary/40 p-4 sm:p-5" aria-labelledby="nps-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="nps-title" className="text-[15px] font-semibold">
            How likely are you to recommend Orin to a friend?
          </h2>
          <p className="text-[13px] text-muted-foreground">0 means not at all likely, 10 means extremely likely.</p>
        </div>
        <Button variant="ghost" size="sm" disabled={dismiss.isPending} onClick={() => dismiss.mutate()}>
          Not now
        </Button>
      </div>
      <div role="radiogroup" aria-label="Score from 0 to 10" className="mt-3 flex flex-wrap gap-1.5">
        {Array.from({ length: 11 }, (_, n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={score === n}
            onClick={() => setScore(n)}
            className={cn(
              'size-9 rounded-[var(--radius-control)] border text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--ring)] pointer-coarse:size-10',
              score === n ? 'border-primary bg-primary text-primary-foreground' : 'border-border-strong bg-surface hover:bg-surface-muted',
            )}
          >
            {n}
          </button>
        ))}
      </div>
      {score !== null && (
        <form
          className="mt-3 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            submit.mutate({ score, reason }, { onSuccess: () => setThanked(true) })
          }}
        >
          <label htmlFor="nps-reason" className="text-[13px] font-medium">
            What is the main reason? <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Textarea id="nps-reason" value={reason} maxLength={MAX} onChange={(e) => setReason(e.target.value)} className="min-h-20" />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {reason.length}/{MAX}
            </span>
            <Button type="submit" disabled={submit.isPending}>
              {submit.isPending ? 'Sending…' : 'Send'}
            </Button>
          </div>
        </form>
      )}
    </Card>
  )
}
