import type { EventStatus } from '@/lib/database.types'

type Reviewable = { status: string; created_at: string }

/** Pending items oldest first (fair queue), reviewed items newest first. */
export function splitQueue<T extends Reviewable>(items: T[]): { pending: T[]; reviewed: T[] } {
  const pending = items.filter((i) => i.status === 'pending').sort((a, b) => a.created_at.localeCompare(b.created_at))
  const reviewed = items.filter((i) => i.status !== 'pending').sort((a, b) => b.created_at.localeCompare(a.created_at))
  return { pending, reviewed }
}

export type EventBucket = 'approval' | 'live' | 'past'

const LIVE: EventStatus[] = ['published', 'registration_closed', 'in_progress']

export function bucketOf(status: EventStatus): EventBucket | null {
  if (status === 'pending_approval') return 'approval'
  if (LIVE.includes(status)) return 'live'
  if (status === 'completed' || status === 'archived') return 'past'
  return null
}

export function bucketEvents<T extends { status: EventStatus }>(events: T[]): Record<EventBucket, T[]> {
  const out: Record<EventBucket, T[]> = { approval: [], live: [], past: [] }
  for (const e of events) {
    const b = bucketOf(e.status)
    if (b) out[b].push(e)
  }
  return out
}
