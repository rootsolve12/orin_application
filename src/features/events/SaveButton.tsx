import { useAuth } from '@/auth/useAuth'
import { LikeButton } from '@/components/motion/LikeButton'
import { cn } from '@/lib/utils'
import { useToggleWatch, useWatchlist } from './api'

/** Round save toggle shown on event banners. The heart springs and sparks when you save. */
export function SaveButton({ eventId, title, className }: { eventId: string; title: string; className?: string }) {
  const { session } = useAuth()
  const watchlist = useWatchlist()
  const toggle = useToggleWatch(eventId)
  if (!session) return null
  const saved = Boolean(watchlist.data?.some((w) => w.event_id === eventId))
  return (
    <LikeButton
      on={saved}
      label={saved ? `Remove ${title} from Saved` : `Save ${title}`}
      disabled={toggle.isPending}
      onToggle={() => toggle.mutate(saved)}
      className={cn('size-8 bg-surface/95 text-foreground shadow-[var(--shadow-1)] hover:bg-surface', saved && 'text-danger', className)}
    />
  )
}
