import type { CollegeStudent, DepartmentRollup, OrinEvent, RegistrationStatus } from '@/lib/database.types'

export type Cell = string | number | null

export type Column<R> = { key: string; label: string; value: (r: R) => Cell }

export type EventRow = { event: OrinEvent; regs: Record<RegistrationStatus, number> | undefined; department: string | null }

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : null)

export const EVENT_COLUMNS: Column<EventRow>[] = [
  { key: 'title', label: 'Event', value: (r) => r.event.title },
  { key: 'status', label: 'Status', value: (r) => r.event.status.replace('_', ' ') },
  { key: 'category', label: 'Category', value: (r) => r.event.category },
  { key: 'department', label: 'Department', value: (r) => r.department },
  { key: 'mode', label: 'Mode', value: (r) => r.event.mode },
  { key: 'venue', label: 'Venue', value: (r) => r.event.venue },
  { key: 'starts', label: 'Starts', value: (r) => day(r.event.starts_at) },
  { key: 'ends', label: 'Ends', value: (r) => day(r.event.ends_at) },
  { key: 'capacity', label: 'Capacity', value: (r) => r.event.capacity },
  { key: 'approved', label: 'Approved', value: (r) => r.regs?.approved ?? 0 },
  { key: 'pending', label: 'Pending', value: (r) => r.regs?.pending ?? 0 },
  { key: 'waitlisted', label: 'Waitlisted', value: (r) => r.regs?.waitlisted ?? 0 },
]

export const STUDENT_COLUMNS: Column<CollegeStudent>[] = [
  { key: 'name', label: 'Name', value: (r) => r.full_name },
  { key: 'headline', label: 'Headline', value: (r) => r.headline },
  { key: 'skills', label: 'Skills', value: (r) => r.skills.join('; ') },
  { key: 'joined', label: 'Events joined', value: (r) => r.joined_events },
  { key: 'attended', label: 'Events attended', value: (r) => r.attended_events },
  { key: 'certificates', label: 'Certificates', value: (r) => r.certificates },
  { key: 'last', label: 'Last activity', value: (r) => day(r.last_activity) },
]

export const DEPARTMENT_COLUMNS: Column<DepartmentRollup>[] = [
  { key: 'name', label: 'Department', value: (r) => r.name },
  { key: 'students', label: 'Students', value: (r) => r.students },
  { key: 'events', label: 'Events', value: (r) => r.events },
  { key: 'completed', label: 'Completed events', value: (r) => r.completed_events },
  { key: 'registrations', label: 'Registrations', value: (r) => r.registrations },
  { key: 'attended', label: 'Attended', value: (r) => r.attended },
  { key: 'certificates', label: 'Certificates', value: (r) => r.certificates },
]

export type ReportOptions<R> = {
  columns: Column<R>[]
  /** Keys of the columns to include, in the order they appear in `columns`. */
  selected: string[]
  rows: R[]
  /** Keeps rows whose visible text contains this, ignoring case. */
  search?: string
  /** Keeps rows whose date (YYYY-MM-DD) falls inside the range. Rows with no date are dropped when a bound is set. */
  dateOf?: (r: R) => string | null
  from?: string
  to?: string
}

/** Applies the filters and picks the columns. Pure, so the preview and the CSV always match. */
export function buildReport<R>({ columns, selected, rows, search, dateOf, from, to }: ReportOptions<R>) {
  const cols = columns.filter((c) => selected.includes(c.key))
  const q = search?.trim().toLowerCase()
  const kept = rows.filter((r) => {
    if (dateOf && (from || to)) {
      const d = dateOf(r)
      if (!d || (from && d < from) || (to && d > to)) return false
    }
    if (q && !columns.some((c) => String(c.value(r) ?? '').toLowerCase().includes(q))) return false
    return true
  })
  return { headers: cols.map((c) => c.label), rows: kept.map((r) => cols.map((c) => c.value(r))) }
}
