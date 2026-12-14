import type { EventStatus } from '@/lib/database.types'

export type LifecycleAction = { to: EventStatus; label: string; confirm: string; primary?: boolean }

/** The next steps an organizer can take from each status. Mirrors transition_event_status. */
export const ORGANIZER_ACTIONS: Record<EventStatus, LifecycleAction[]> = {
  draft: [{ to: 'pending_approval', label: 'Submit for approval', confirm: 'Your college admin will review it before it goes live.', primary: true }],
  pending_approval: [{ to: 'draft', label: 'Withdraw submission', confirm: 'The event goes back to draft so you can keep editing.' }],
  published: [
    { to: 'registration_closed', label: 'Close registration', confirm: 'No one else will be able to register.' },
    { to: 'in_progress', label: 'Start event', confirm: 'Registration closes and the event is marked in progress.', primary: true },
  ],
  registration_closed: [
    { to: 'published', label: 'Reopen registration', confirm: 'People will be able to register again.' },
    { to: 'in_progress', label: 'Start event', confirm: 'The event is marked in progress.', primary: true },
  ],
  in_progress: [{ to: 'completed', label: 'Mark completed', confirm: 'The event moves to completed. You can then issue certificates.', primary: true }],
  completed: [{ to: 'archived', label: 'Archive', confirm: 'Archived events stay visible but can no longer be edited.' }],
  archived: [],
}
