import { Avatar } from '@/features/profile/Avatar'
import { cn } from '@/lib/utils'

type Person = { id: string; name: string; url?: string | null }

/** Avatar group hover (8): overlapped faces fan apart and the hovered one lifts. */
export function AvatarGroup({ people, max = 4, className }: { people: Person[]; max?: number; className?: string }) {
  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  return (
    <div className={cn('m-avatars flex items-center', className)}>
      {shown.map((p, i) => (
        <Avatar key={p.id} name={p.name} url={p.url} className={cn('size-8 border-2 border-surface text-xs', i > 0 && '-ml-2.5')} />
      ))}
      {extra > 0 && <span className="-ml-2.5 grid size-8 place-items-center rounded-full border-2 border-surface bg-sunken text-xs font-medium text-text-2">+{extra}</span>}
    </div>
  )
}
