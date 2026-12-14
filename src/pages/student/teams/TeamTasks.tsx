import { format, isBefore, parseISO, startOfToday } from 'date-fns'
import { CalendarDays, Plus, Trash2 } from 'lucide-react'
import { useState, type DragEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Avatar } from '@/features/profile/Avatar'
import { useDeleteTask, useSaveTask, useTasks, type TaskInput } from '@/features/teams/api'
import { COLUMNS, PRIORITY, groupTasks } from '@/features/teams/board'
import { memberName, useTeamContext } from '@/features/teams/context'
import type { TaskPriority, TaskStatus, TeamTask } from '@/lib/database.types'
import { cn } from '@/lib/utils'

type Editing = { task?: TeamTask; status: TaskStatus } | null

/** Team task board (atlas STU-24W). Drag cards between columns, or open one to edit it. */
export function TeamTasks() {
  const { team, members } = useTeamContext()
  const tasks = useTasks(team.id)
  const save = useSaveTask(team.id)
  const [editing, setEditing] = useState<Editing>(null)
  const [over, setOver] = useState<TaskStatus | null>(null)
  const cols = groupTasks(tasks.data ?? [])
  const today = startOfToday()

  const drop = (e: DragEvent, status: TaskStatus) => {
    e.preventDefault()
    setOver(null)
    const id = e.dataTransfer.getData('text/task')
    const task = tasks.data?.find((t) => t.id === id)
    if (task && task.status !== status) save.mutate({ id, status })
  }

  return (
    <>
      <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const list = cols.get(col.status)!
          return (
            <section
              key={col.status}
              aria-label={col.label}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(col.status)
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => drop(e, col.status)}
              className={cn('flex min-h-[200px] flex-col gap-3 rounded-2xl bg-surface-3/60 p-3 transition-colors', over === col.status && 'bg-primary-soft')}
            >
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[14px] font-semibold">
                  {col.label} <span className="font-normal text-text-2">{list.length}</span>
                </h2>
                <button type="button" aria-label={`Add a task to ${col.label}`} onClick={() => setEditing({ status: col.status })} className="rounded p-1 text-text-2 hover:bg-surface hover:text-foreground">
                  <Plus className="size-4" />
                </button>
              </div>
              {list.map((t) => {
                const late = t.due_on && t.status !== 'done' && isBefore(parseISO(t.due_on), today)
                const who = t.assignee_id ? memberName(members, t.assignee_id) : null
                return (
                  <button
                    key={t.id}
                    type="button"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/task', t.id)}
                    onClick={() => setEditing({ task: t, status: t.status })}
                    className="grid gap-2.5 rounded-xl border border-border bg-surface p-3.5 text-left shadow-[var(--shadow-1)] hover:border-border-strong"
                  >
                    <span className={cn('text-[14.5px] font-medium', t.status === 'done' && 'text-muted-foreground line-through')}>{t.title}</span>
                    {t.status !== 'done' || who ? (
                      <span className="flex items-center gap-2">
                        {t.status !== 'done' && <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', PRIORITY[t.priority].tone)}>{PRIORITY[t.priority].label}</span>}
                        {t.due_on && t.status !== 'done' && (
                          <span className={cn('ml-auto flex items-center gap-1 text-xs', late ? 'font-medium text-danger' : 'text-text-2')}>
                            <CalendarDays className="size-3.5" aria-hidden /> {format(parseISO(t.due_on), 'EEE d MMM')}
                          </span>
                        )}
                        {who && <Avatar name={who} url={members.find((m) => m.id === t.assignee_id)?.avatar_url} className={cn('size-6 text-[10px]', !(t.due_on && t.status !== 'done') && 'ml-auto')} />}
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </section>
          )
        })}
      </div>
      {editing && <TaskDialog key={editing.task?.id ?? editing.status} editing={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function TaskDialog({ editing, onClose }: { editing: NonNullable<Editing>; onClose: () => void }) {
  const { team, members, me } = useTeamContext()
  const save = useSaveTask(team.id)
  const remove = useDeleteTask(team.id)
  const t = editing.task
  const [form, setForm] = useState<TaskInput>({
    title: t?.title ?? '',
    notes: t?.notes ?? '',
    status: t?.status ?? editing.status,
    priority: t?.priority ?? 'medium',
    assignee_id: t?.assignee_id ?? null,
    due_on: t?.due_on ?? null,
  })
  const set = <K extends keyof TaskInput>(k: K, v: TaskInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  const canDelete = t && (t.created_by === me || team.leader_id === me)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={t ? 'Edit task' : 'New task'}>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate({ ...form, title: form.title.trim(), notes: form.notes?.trim() || null, id: t?.id }, { onSuccess: onClose })
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input id="task-title" autoFocus required maxLength={200} value={form.title} onChange={(e) => set('title', e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="task-status">Status</Label>
              <Select id="task-status" value={form.status} onChange={(e) => set('status', e.target.value as TaskStatus)}>
                {COLUMNS.map((c) => (
                  <option key={c.status} value={c.status}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="task-priority">Priority</Label>
              <Select id="task-priority" value={form.priority} onChange={(e) => set('priority', e.target.value as TaskPriority)}>
                {(Object.keys(PRIORITY) as TaskPriority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY[p].label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="task-assignee">Assignee</Label>
              <Select id="task-assignee" value={form.assignee_id ?? ''} onChange={(e) => set('assignee_id', e.target.value || null)}>
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name || 'Member'}
                    {m.id === me ? ' (you)' : ''}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="task-due">Due</Label>
              <Input id="task-due" type="date" value={form.due_on ?? ''} onChange={(e) => set('due_on', e.target.value || null)} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="task-notes">Notes</Label>
            <Textarea id="task-notes" rows={3} maxLength={4000} value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={!form.title.trim() || save.isPending}>
              {t ? 'Save' : 'Add task'}
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            {canDelete && (
              <Button type="button" variant="danger-outline" className="ml-auto" disabled={remove.isPending} onClick={() => remove.mutate(t.id, { onSuccess: onClose })}>
                <Trash2 /> Delete
              </Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
