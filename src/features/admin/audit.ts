/** Plain-language labels for audit actions written by the database functions. */
const LABELS: Record<string, string> = {
  'organizer_request.approve': 'approved an organizer',
  'organizer_request.reject': 'declined an organizer request',
  'organizer.revoke': 'removed an organizer',
  'college_admin_request.approve': 'approved a college admin',
  'college_admin_request.reject': 'declined a college admin request',
  'event.co_organizer.add': 'added a co-organizer',
  'round.outcomes': 'published round results',
  'college.active': 'restored a college',
  'college.suspended': 'suspended a college',
  'event_flag.unpublish': 'unpublished a reported event',
  'event_flag.dismiss': 'dismissed a report',
}

export function describeAction(action: string): string {
  if (LABELS[action]) return LABELS[action]
  if (action.startsWith('event.status.')) return `moved an event to ${action.slice('event.status.'.length).replaceAll('_', ' ')}`
  return action.replaceAll('.', ' ').replaceAll('_', ' ')
}

export const AUDIT_FILTERS = [
  { value: '', label: 'All actions' },
  { value: 'event', label: 'Events' },
  { value: 'organizer', label: 'Organizers' },
  { value: 'college', label: 'Colleges' },
  { value: 'round', label: 'Rounds' },
] as const

/** Only http(s) links are rendered, so a stored javascript: URL can never become clickable. */
export function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null
  } catch {
    return null
  }
}
