import { bannerClass } from '@/lib/banner'
import { cn } from '@/lib/utils'

/** Event artwork: the uploaded banner, or the atlas's generative gradient picked from the event id. */
export function EventThumb({
  event,
  className,
}: {
  event: { id: string; banner_url: string | null }
  className?: string
}) {
  if (event.banner_url) return <img src={event.banner_url} alt="" className={cn('shrink-0 rounded-md object-cover', className)} />
  return <span aria-hidden className={cn('bn block shrink-0 rounded-md', bannerClass(event.id), className)} />
}
