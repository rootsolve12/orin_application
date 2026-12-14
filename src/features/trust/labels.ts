import type { IncidentSeverity, IncidentStatus } from '@/lib/database.types'

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  investigating: 'Investigating',
  identified: 'Cause found',
  monitoring: 'Fixed, watching',
  resolved: 'Resolved',
}

export const INCIDENT_SEVERITY_LABEL: Record<IncidentSeverity, string> = {
  info: 'Notice',
  minor: 'Some features affected',
  major: 'Orin unavailable',
}

export const NEXT_STATUS: Partial<Record<IncidentStatus, IncidentStatus>> = {
  investigating: 'identified',
  identified: 'monitoring',
  monitoring: 'resolved',
}

/** Open means any status other than resolved. */
export const isOpen = (s: IncidentStatus) => s !== 'resolved'
