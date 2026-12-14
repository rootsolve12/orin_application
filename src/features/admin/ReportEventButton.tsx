import { Flag } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/button'
import { ReasonDialog } from '@/features/college/ReasonDialog'
import { useReportEvent } from './api'

/** Lets a signed-in person report an event to the Orin team. */
export function ReportEventButton({ eventId }: { eventId: string }) {
  const { session } = useAuth()
  const report = useReportEvent()
  const [open, setOpen] = useState(false)
  if (!session) return null
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)} disabled={report.isSuccess}>
        <Flag /> {report.isSuccess ? 'Reported' : 'Report'}
      </Button>
      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        title="Report this event?"
        description="Tell the Orin team what is wrong, for example misleading details or a fake prize. Only Orin admins see who sent it."
        confirmLabel="Send report"
        required
        pending={report.isPending}
        onConfirm={(reason) =>
          report.mutate({ eventId, reporterId: session.user.id, reason }, { onSuccess: () => setOpen(false) })
        }
      />
    </>
  )
}
