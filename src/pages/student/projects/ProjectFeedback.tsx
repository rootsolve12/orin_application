import { MessageSquareText } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { useMyFeedback } from '@/features/projects/api'
import { FeedbackView } from '@/features/projects/FeedbackView'
import { useProjectContext } from '@/features/projects/context'

/** Evaluator feedback for the project's event, round by round (atlas STU-45W). */
export function ProjectFeedback() {
  const { registration, event } = useProjectContext()
  const feedback = useMyFeedback(registration?.id)
  const [picked, setPicked] = useState<string | null>(null)
  const list = feedback.data ?? []
  const current = list.find((r) => r.round_id === picked) ?? list[list.length - 1]

  if (!event || !registration)
    return <EmptyState icon={MessageSquareText} title="No feedback yet" body="Feedback appears here once this project is submitted to an event and its round results are out." />
  if (feedback.isPending) return <Skeleton className="h-64 w-full" />
  if (!current) return <EmptyState icon={MessageSquareText} title="No feedback yet" body="You’ll see scores and written comments here as soon as the organizers publish a round’s results." />

  return (
    <div className="grid gap-5">
      {list.length > 1 && (
        <Segmented label="Round" value={current.round_id} onChange={setPicked} options={list.map((r) => ({ value: r.round_id, label: r.round_name }))} className="self-start" />
      )}
      <FeedbackView round={current} />
    </div>
  )
}
