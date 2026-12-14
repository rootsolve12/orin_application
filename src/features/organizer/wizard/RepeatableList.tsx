import { Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

/** A list the organizer can grow and shrink: explicit "Add another" and a remove button per row. */
export function RepeatableList<T>({
  items,
  onChange,
  makeEmpty,
  renderItem,
  addLabel,
  itemLabel,
  max = 30,
}: {
  items: T[]
  onChange: (items: T[]) => void
  makeEmpty: () => T
  renderItem: (item: T, update: (patch: Partial<T>) => void, index: number) => ReactNode
  addLabel: string
  itemLabel: string
  max?: number
}) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((item, i) => (
        <div key={i} className="relative rounded-lg border border-border bg-surface p-4 pr-12">
          {renderItem(item, (patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))), i)}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-2 right-2"
            aria-label={`Remove ${itemLabel} ${i + 1}`}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      {items.length < max && (
        <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => onChange([...items, makeEmpty()])}>
          <Plus /> {items.length ? addLabel : addLabel.replace('another', 'a')}
        </Button>
      )}
    </div>
  )
}
