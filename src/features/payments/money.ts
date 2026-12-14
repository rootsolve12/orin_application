/** Formats a rupee amount, for example 250 becomes "₹250". */
export function formatFee(amount: number | null | undefined): string {
  if (!amount || amount <= 0) return 'Free'
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount)
}

export const PAYMENT_LABEL = {
  not_required: 'Free',
  awaiting: 'Payment due',
  paid: 'Paid',
  refunded: 'Refunded',
} as const
