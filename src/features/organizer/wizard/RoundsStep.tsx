import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, ChevronUp, GripVertical, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Select, Textarea } from '@/components/ui/input'
import { ROUND_TYPE_LABEL } from '@/features/events/rounds'
import type { Round, RoundType, RubricCriterion } from '@/lib/database.types'
import { fromLocalInput, toLocalInput } from '@/lib/datetime'
import { cn } from '@/lib/utils'
import { useSaveRounds } from '../api'
import { DEFAULT_RUBRIC } from '../rubric'
import { Field } from './Field'
import { RepeatableList } from './RepeatableList'

type Draft = {
  key: string
  id?: string
  name: string
  type: RoundType
  starts_at: string | null
  ends_at: string | null
  instructions: string
  cutoff: number | null
  rubric: RubricCriterion[]
}

const toDraft = (r: Round): Draft => ({
  key: r.id,
  id: r.id,
  name: r.name,
  type: r.type,
  starts_at: r.starts_at,
  ends_at: r.ends_at,
  instructions: r.instructions ?? '',
  cutoff: r.cutoff,
  rubric: r.rubric ?? [],
})

const emptyDraft = (): Draft => ({
  key: crypto.randomUUID(),
  name: '',
  type: 'submission',
  starts_at: null,
  ends_at: null,
  instructions: '',
  cutoff: null,
  rubric: [],
})

function RoundCard({
  draft,
  index,
  total,
  error,
  onChange,
  onRemove,
  onMove,
}: {
  draft: Draft
  index: number
  total: number
  error?: string
  onChange: (patch: Partial<Draft>) => void
  onRemove: () => void
  onMove: (dir: -1 | 1) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: draft.key })
  const [open, setOpen] = useState(!draft.id)
  const id = (f: string) => `${draft.key}-${f}`
  const scored = draft.type === 'submission' || draft.type === 'presentation' || draft.type === 'interview'

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('rounded-lg border border-border bg-surface', isDragging && 'z-10 shadow-lg')}
    >
      <div className="flex items-center gap-2 p-3">
        <button
          type="button"
          className="cursor-grab rounded p-1 text-muted-foreground hover:bg-surface-muted active:cursor-grabbing"
          aria-label={`Drag to reorder ${draft.name || `round ${index + 1}`}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
        <span className="flex size-6 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
          {index + 1}
        </span>
        <button type="button" className="min-w-0 flex-1 truncate text-left font-medium" onClick={() => setOpen(!open)}>
          {draft.name || 'Untitled round'}{' '}
          <span className="text-sm font-normal text-muted-foreground">· {ROUND_TYPE_LABEL[draft.type]}</span>
        </button>
        <Button type="button" variant="ghost" size="icon" aria-label="Move up" disabled={index === 0} onClick={() => onMove(-1)}>
          <ChevronUp />
        </Button>
        <Button type="button" variant="ghost" size="icon" aria-label="Move down" disabled={index === total - 1} onClick={() => onMove(1)}>
          <ChevronDown />
        </Button>
        <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${draft.name || 'round'}`} onClick={onRemove}>
          <Trash2 />
        </Button>
      </div>
      <FieldError message={error} />
      {open && (
        <div className="flex flex-col gap-4 border-t border-border p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={id('name')} label="Round name">
              <Input id={id('name')} value={draft.name} onChange={(e) => onChange({ name: e.target.value })} />
            </Field>
            <Field id={id('type')} label="Type">
              <Select id={id('type')} value={draft.type} onChange={(e) => onChange({ type: e.target.value as RoundType })}>
                {(Object.keys(ROUND_TYPE_LABEL) as RoundType[]).map((t) => (
                  <option key={t} value={t}>
                    {ROUND_TYPE_LABEL[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id={id('starts')} label="Opens">
              <Input
                id={id('starts')}
                type="datetime-local"
                value={toLocalInput(draft.starts_at)}
                onChange={(e) => onChange({ starts_at: fromLocalInput(e.target.value) })}
              />
            </Field>
            <Field id={id('ends')} label="Deadline">
              <Input
                id={id('ends')}
                type="datetime-local"
                value={toLocalInput(draft.ends_at)}
                onChange={(e) => onChange({ ends_at: fromLocalInput(e.target.value) })}
              />
            </Field>
          </div>
          <Field id={id('instructions')} label="Instructions" hint="Markdown supported.">
            <Textarea id={id('instructions')} rows={4} value={draft.instructions} onChange={(e) => onChange({ instructions: e.target.value })} />
          </Field>
          <Field id={id('cutoff')} label="How many advance? (optional)" hint="Leave empty if you’ll decide later.">
            <Input
              id={id('cutoff')}
              type="number"
              min={1}
              className="max-w-40"
              value={draft.cutoff ?? ''}
              onChange={(e) => onChange({ cutoff: e.target.value ? Number(e.target.value) : null })}
            />
          </Field>
          {scored && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Scoring rubric</span>
                {draft.rubric.length === 0 && (
                  <Button type="button" variant="link" size="sm" onClick={() => onChange({ rubric: DEFAULT_RUBRIC })}>
                    Use the standard 6-factor rubric
                  </Button>
                )}
              </div>
              <RepeatableList
                items={draft.rubric}
                onChange={(rubric) => onChange({ rubric })}
                makeEmpty={() => ({ name: '', max: 10 })}
                addLabel="Add another criterion"
                itemLabel="criterion"
                max={12}
                renderItem={(c, update, i) => (
                  <div className="grid grid-cols-[1fr_6rem] gap-2">
                    <Input aria-label={`Criterion ${i + 1} name`} value={c.name} onChange={(e) => update({ name: e.target.value })} />
                    <Input
                      aria-label={`Criterion ${i + 1} maximum points`}
                      type="number"
                      min={1}
                      value={c.max}
                      onChange={(e) => update({ max: Number(e.target.value) || 1 })}
                    />
                  </div>
                )}
              />
            </div>
          )}
        </div>
      )}
    </li>
  )
}

/** Organizers add, reorder and remove rounds freely. There is no fixed pipeline. */
export function RoundsStep({ eventId, rounds, onSaved }: { eventId: string; rounds: Round[]; onSaved: () => void }) {
  const [drafts, setDrafts] = useState<Draft[]>(() => (rounds.length ? rounds.map(toDraft) : [emptyDraft()]))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = useSaveRounds(eventId)
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return
    const from = drafts.findIndex((d) => d.key === e.active.id)
    const to = drafts.findIndex((d) => d.key === e.over!.id)
    setDrafts(arrayMove(drafts, from, to))
  }

  function submit() {
    const errs: Record<string, string> = {}
    for (const d of drafts) {
      if (!d.name.trim()) errs[d.key] = 'Give this round a name'
      else if (d.starts_at && d.ends_at && d.ends_at < d.starts_at) errs[d.key] = 'The deadline is before the round opens'
      else if (d.rubric.some((c) => !c.name.trim())) errs[d.key] = 'Name every rubric criterion'
    }
    setErrors(errs)
    if (Object.keys(errs).length) return
    save.mutate(
      drafts.map((d) => ({
        id: d.id,
        name: d.name.trim(),
        type: d.type,
        starts_at: d.starts_at,
        ends_at: d.ends_at,
        instructions: d.instructions,
        cutoff: d.cutoff,
        rubric: d.rubric,
      })),
      { onSuccess: onSaved },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Add the rounds your event runs, in order. Drag to reorder. Students see these as the steps of the event.
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={drafts.map((d) => d.key)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-3">
            {drafts.map((d, i) => (
              <RoundCard
                key={d.key}
                draft={d}
                index={i}
                total={drafts.length}
                error={errors[d.key]}
                onChange={(patch) => setDrafts(drafts.map((x) => (x.key === d.key ? { ...x, ...patch } : x)))}
                onRemove={() => setDrafts(drafts.filter((x) => x.key !== d.key))}
                onMove={(dir) => setDrafts(arrayMove(drafts, i, i + dir))}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => setDrafts([...drafts, emptyDraft()])}>
        <Plus /> Add another round
      </Button>
      <Button type="button" className="self-end" disabled={save.isPending} onClick={submit}>
        {save.isPending ? 'Saving…' : 'Save rounds and continue'}
      </Button>
    </div>
  )
}
