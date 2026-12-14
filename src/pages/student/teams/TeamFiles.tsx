import { File, FileImage, FileText, FolderPlus, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { ConfirmButton } from '@/components/ConfirmButton'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar } from '@/features/profile/Avatar'
import { openTeamFile, useDeleteFile, useFiles, useTasks, useUploadFile } from '@/features/teams/api'
import { fileKind, formatBytes, type FileKind } from '@/features/teams/board'
import { memberName, useTeamContext } from '@/features/teams/context'
import { relative } from '@/lib/dates'
import { cn } from '@/lib/utils'

const ICON: Record<FileKind, typeof File> = { media: FileImage, docs: FileText, other: File }
type Filter = { kind: 'all' } | { kind: 'type'; value: Exclude<FileKind, 'other'> } | { kind: 'folder'; value: string }

/** Shared team files (atlas STU-25W). Private to the team; downloads use short-lived links. */
export function TeamFiles() {
  const { team, members, me } = useTeamContext()
  const files = useFiles(team.id)
  const tasks = useTasks(team.id)
  const upload = useUploadFile(team.id)
  const remove = useDeleteFile(team.id)
  const [filter, setFilter] = useState<Filter>({ kind: 'all' })
  const [extraFolders, setExtraFolders] = useState<string[]>([])
  const [folderOpen, setFolderOpen] = useState(false)
  const [folderName, setFolderName] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const folders = [...new Set([...(files.data ?? []).flatMap((f) => (f.folder ? [f.folder] : [])), ...extraFolders])].sort()
  const shown = (files.data ?? []).filter((f) =>
    filter.kind === 'all' ? true : filter.kind === 'folder' ? f.folder === filter.value : fileKind(f.name, f.mime) === filter.value,
  )
  const targetFolder = filter.kind === 'folder' ? filter.value : null

  const onFiles = async (list: FileList | null) => {
    for (const file of Array.from(list ?? [])) await upload.mutateAsync({ file, folder: targetFolder }).catch(() => undefined)
  }

  const chip = (active: boolean) =>
    cn('h-8 rounded-lg border px-3 text-[13px] font-medium', active ? 'border-transparent bg-primary-soft text-primary-text' : 'border-border bg-surface text-text-2 hover:text-foreground')

  return (
    <div
      className="grid gap-4"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void onFiles(e.dataTransfer.files)
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={chip(filter.kind === 'all')} onClick={() => setFilter({ kind: 'all' })}>
          All
        </button>
        {folders.map((f) => (
          <button key={f} type="button" className={chip(filter.kind === 'folder' && filter.value === f)} onClick={() => setFilter({ kind: 'folder', value: f })}>
            {f}
          </button>
        ))}
        <button type="button" className={chip(filter.kind === 'type' && filter.value === 'media')} onClick={() => setFilter({ kind: 'type', value: 'media' })}>
          Media
        </button>
        <button type="button" className={chip(filter.kind === 'type' && filter.value === 'docs')} onClick={() => setFilter({ kind: 'type', value: 'docs' })}>
          Docs
        </button>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" onClick={() => setFolderOpen(true)}>
            <FolderPlus /> New folder
          </Button>
          <input ref={input} type="file" multiple className="sr-only" onChange={(e) => void onFiles(e.target.files).finally(() => (e.target.value = ''))} />
          <Button onClick={() => input.current?.click()} disabled={upload.isPending}>
            <Upload /> {upload.isPending ? 'Uploading…' : targetFolder ? `Upload to ${targetFolder}` : 'Upload'}
          </Button>
        </div>
      </div>

      {files.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : shown.length === 0 ? (
        <EmptyState icon={Upload} title={files.data?.length ? 'Nothing here yet' : 'No files yet'} body="Drop files anywhere on this page or use Upload. Files up to 50 MB, visible to your team only." />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border bg-surface">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-sunken text-left text-[13px] text-text-2">
              <tr>
                <th className="px-4 py-2.5 font-normal">Name</th>
                <th className="px-4 py-2.5 font-normal">Owner</th>
                <th className="px-4 py-2.5 font-normal">Linked to</th>
                <th className="px-4 py-2.5 font-normal">Added</th>
                <th className="px-4 py-2.5 text-right font-normal">Size</th>
                <th className="w-12" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {shown.map((f) => {
                const Icon = ICON[fileKind(f.name, f.mime)]
                const owner = memberName(members, f.uploaded_by)
                const task = f.task_id ? tasks.data?.find((t) => t.id === f.task_id) : undefined
                return (
                  <tr key={f.id} className="hover:bg-sunken/60">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => void openTeamFile(f.path)} className="flex items-center gap-3 text-left font-medium hover:underline">
                        <Icon className="size-[18px] shrink-0 text-text-2" aria-hidden /> <span className="truncate">{f.name}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <Avatar name={owner} url={members.find((m) => m.id === f.uploaded_by)?.avatar_url} className="size-6 text-[10px]" /> {owner}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {task ? <span className="rounded-md bg-surface-3 px-2 py-0.5 text-[13px]">Task: {task.title}</span> : f.folder ? <span className="text-text-2">{f.folder}</span> : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-3 text-text-2">{relative(f.created_at)}</td>
                    <td className="px-4 py-3 text-right text-text-2">{formatBytes(f.size_bytes)}</td>
                    <td className="px-2 py-3">
                      {(f.uploaded_by === me || team.leader_id === me) && (
                        <ConfirmButton
                          title={`Delete ${f.name}?`}
                          description="Your team will lose access to it. This can’t be undone."
                          confirmLabel="Delete"
                          onConfirm={() => remove.mutate({ id: f.id, path: f.path })}
                          className="px-2"
                        >
                          <Trash2 aria-label={`Delete ${f.name}`} />
                        </ConfirmButton>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={folderOpen} onOpenChange={setFolderOpen}>
        <DialogContent title="New folder" description="Folders group files. A folder appears once it has a file in it.">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const slug = folderName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
              if (!slug) return
              setExtraFolders((f) => [...new Set([...f, slug])])
              setFilter({ kind: 'folder', value: slug })
              setFolderOpen(false)
              setFolderName('')
            }}
          >
            <Input autoFocus value={folderName} onChange={(e) => setFolderName(e.target.value)} placeholder="e.g. round-2" aria-label="Folder name" />
            <Button type="submit" disabled={!folderName.trim()}>
              Create
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
