import { cn } from '@/lib/utils'

/** Text reveal (13): each word rises out of a mask in turn. Use for page titles and hero lines. */
export function TextReveal({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn('m-words', className)} aria-label={text}>
      {text.split(' ').map((w, i, all) => (
        <span key={i} aria-hidden>
          <span style={{ ['--i' as string]: i }}>{w}{i < all.length - 1 ? ' ' : ''}</span>
        </span>
      ))}
    </span>
  )
}

/** Shimmer text (14): a highlight glides across the letters. Keep it to one short phrase per screen. */
export function ShimmerText({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('m-shimmer-text', className)}>{children}</span>
}
