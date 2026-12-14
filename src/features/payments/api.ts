import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

type RazorpayResponse = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }
type RazorpayOptions = {
  key: string
  amount: number
  currency: string
  name: string
  description: string
  order_id: string
  prefill?: { email?: string }
  handler: (r: RazorpayResponse) => void
  modal?: { ondismiss?: () => void }
}
declare global {
  interface Window {
    Razorpay?: new (o: RazorpayOptions) => { open: () => void }
  }
}

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Could not load the payment window. Check your connection and try again.'))
    document.head.appendChild(s)
  })
}

/** The function's own message (for example "Payments are not set up yet."), not the generic non-2xx text. */
async function paymentErrorMessage(error: unknown): Promise<string> {
  const context = (error as { context?: unknown } | null)?.context
  if (context instanceof Response) {
    const body = (await context.clone().json().catch(() => null)) as { error?: string; message?: string } | null
    const text = body?.error ?? body?.message
    if (text) return text
    return `The payment service answered with status ${context.status}.`
  }
  return error instanceof Error ? error.message : 'Could not start the payment'
}

/**
 * Opens the payment window for a registration. The server creates the order and later confirms the
 * payment itself; the browser never decides that a payment worked.
 */
export function useStartPayment(eventId: string) {
  const queryClient = useQueryClient()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['my-registration', eventId] })
    void queryClient.invalidateQueries({ queryKey: ['my-registrations'] })
  }
  return useMutation({
    mutationFn: async (registrationId: string) => {
      const { data, error } = await supabase.functions.invoke<{
        key: string
        order_id: string
        amount: number
        currency: string
        name: string
        description: string
      }>('create-payment', { body: { registration_id: registrationId } })
      if (error || !data) throw new Error(await paymentErrorMessage(error))
      await loadCheckout()
      await new Promise<void>((resolve) => {
        const rz = new window.Razorpay!({
          key: data.key,
          amount: data.amount,
          currency: data.currency,
          name: data.name,
          description: data.description,
          order_id: data.order_id,
          handler: () => resolve(),
          modal: { ondismiss: () => resolve() },
        })
        rz.open()
      })
    },
    onSuccess: () => {
      toast.message('Checking your payment. This can take a few seconds.')
      refresh()
      // The confirmation arrives from the server, so look again shortly.
      setTimeout(refresh, 4000)
      setTimeout(refresh, 10000)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Payment could not start'),
  })
}

/** Organizer records a payment received outside the app, or a refund. */
export function useSetPayment(eventId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, status, reference }: { id: string; status: 'paid' | 'awaiting' | 'refunded'; reference?: string }) => {
      const { error } = await supabase.rpc('organizer_set_payment', { p_registration: id, p_status: status, p_reference: reference ?? null })
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Payment updated')
      void queryClient.invalidateQueries({ queryKey: ['organizer', 'registrations', eventId] })
    },
    onError: (e) => toast.error(e.message),
  })
}
