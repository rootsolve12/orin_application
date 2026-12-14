import { CreditCard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { OrinEvent, Registration } from '@/lib/database.types'
import { useStartPayment } from './api'
import { formatFee } from './money'

/** Shown to a student whose registration to a paid event is waiting for payment. */
export function PaymentCard({ event, reg }: { event: OrinEvent; reg: Registration }) {
  const pay = useStartPayment(event.id)
  if (reg.payment_status === 'paid') {
    return <p className="text-[13px] text-success">Paid {formatFee(reg.amount_paid)}. Thank you.</p>
  }
  if (reg.payment_status !== 'awaiting') return null
  return (
    <Card className="flex flex-col gap-3 border-warning/40 p-4">
      <div className="flex items-start gap-3">
        <CreditCard className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
        <div>
          <p className="text-[15px] font-semibold">Pay {formatFee(event.fee_amount)} to complete your registration</p>
          <p className="text-[13px] text-muted-foreground">
            The organizers can approve your place once the payment is received.
            {event.payment_instructions ? ` ${event.payment_instructions}` : ''}
          </p>
        </div>
      </div>
      <Button className="self-start" onClick={() => pay.mutate(reg.id)} disabled={pay.isPending}>
        {pay.isPending ? 'Opening payment…' : `Pay ${formatFee(event.fee_amount)}`}
      </Button>
    </Card>
  )
}
