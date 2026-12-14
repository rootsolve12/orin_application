import type { TaskPriority, TaskStatus, TeamActivity, TeamTask } from '@/lib/database.types'

export const COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: 'todo', label: 'To do' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'review', label: 'Review' },
  { status: 'done', label: 'Done' },
]

export const PRIORITY: Record<TaskPriority, { label: string; tone: string }> = {
  high: { label: 'High', tone: 'bg-danger-soft text-danger' },
  medium: { label: 'Medium', tone: 'bg-warning-soft text-warning' },
  low: { label: 'Low', tone: 'bg-surface-3 text-text-2' },
}

const RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 }

/** Tasks per column, most urgent first: priority, then due date, then oldest. */
export function groupTasks(tasks: TeamTask[]) {
  const by = new Map<TaskStatus, TeamTask[]>(COLUMNS.map((c) => [c.status, []]))
  for (const t of tasks) by.get(t.status)!.push(t)
  for (const list of by.values())
    list.sort(
      (a, b) =>
        RANK[a.priority] - RANK[b.priority] ||
        (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') ||
        a.created_at.localeCompare(b.created_at),
    )
  return by
}

export function progress(tasks: Pick<TeamTask, 'status'>[]) {
  const done = tasks.filter((t) => t.status === 'done').length
  return { done, total: tasks.length, percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0 }
}

export type FileKind = 'media' | 'docs' | 'other'

export function fileKind(name: string, mime: string | null): FileKind {
  if (mime?.startsWith('image/') || mime?.startsWith('video/') || mime?.startsWith('audio/')) return 'media'
  if (/\.(png|jpe?g|gif|webp|svg|mp4|mov|webm|mp3|wav)$/i.test(name)) return 'media'
  if (mime === 'application/pdf' || mime?.startsWith('text/') || /\.(pdf|docx?|pptx?|xlsx?|csv|md|txt|key|odt)$/i.test(name)) return 'docs'
  return 'other'
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`
}

export const ACTIVITY_VERB: Record<TeamActivity['kind'], string> = {
  joined: 'joined',
  task_created: 'added the task',
  task_done: 'completed',
  file_uploaded: 'uploaded',
}
