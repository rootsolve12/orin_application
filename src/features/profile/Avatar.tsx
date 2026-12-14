import { FadeImage } from '@/components/FadeImage'
import { avatarColor, initials } from '@/lib/avatar'
import { cn } from '@/lib/utils'

export function Avatar({ name, url, className }: { name: string; url: string | null | undefined; className?: string }) {
  if (url) return <FadeImage src={url} className={cn('shrink-0 rounded-full object-cover', className)} />
  return (
    <span
      aria-hidden
      style={{ background: avatarColor(name || '?') }}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full text-xs font-semibold tracking-[-.02em] text-white',
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}
