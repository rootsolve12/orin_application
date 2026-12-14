import type { MentorStatus } from '@/lib/database.types'

export const MENTOR_STATUS_LABEL: Record<MentorStatus, string> = {
  open: 'Waiting for a mentor',
  claimed: 'A mentor is on it',
  answered: 'Answered',
  closed: 'Closed',
}
