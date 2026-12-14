import type { EventStatus } from './database.types'

// One color per state, used on every card, table row and detail page (UI guide).
export const EVENT_STATUS: Record<EventStatus, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-[var(--st-draft-bg)] text-[var(--st-draft)]' },
  pending_approval: { label: 'Pending approval', className: 'bg-[var(--st-pending-bg)] text-[var(--st-pending)]' },
  published: { label: 'Published', className: 'bg-[var(--st-pub-bg)] text-[var(--st-pub)]' },
  registration_closed: { label: 'Registration closed', className: 'bg-[var(--st-closed-bg)] text-[var(--st-closed)]' },
  in_progress: { label: 'In progress', className: 'bg-[var(--st-prog-bg)] text-[var(--st-prog)]' },
  completed: { label: 'Completed', className: 'bg-[var(--st-done-bg)] text-[var(--st-done)]' },
  archived: { label: 'Archived', className: 'bg-[var(--st-arch-bg)] text-[var(--st-arch)]' },
}

export const FLAG_BADGE = { label: 'Flagged', className: 'bg-[var(--st-red-bg)] text-[var(--st-red)]' }
export const REJECTED_BADGE = { label: 'Rejected', className: 'bg-[var(--st-red-bg)] text-[var(--st-red)]' }

// The order an event moves through. Mirrors transition_event_status in the database.
export const EVENT_LIFECYCLE: EventStatus[] = [
  'draft',
  'pending_approval',
  'published',
  'registration_closed',
  'in_progress',
  'completed',
  'archived',
]
