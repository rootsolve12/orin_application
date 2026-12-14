import { File, FileImage, FileText, Trash2, Upload } from 'lucide-react'
import { useRef } from 'react'
import { ConfirmButton } from '@/components/ConfirmButton'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { openProjectFile, useDeleteProjectFile, useProjectFiles, useUploadProjectFile } from '@/features/projects/api'
import { useProjectContext } from '@/features/projects/context'
import { fileKind, formatBytes } from '@/features/teams/board'
import { relative } from '@/lib/dates'

const ICON = { media: FileImage, docs: FileText, other: File }

/** Draft files for the project (atlas STU-40W). */
export function ProjectFiles() {
  const { project } = useProjectContext()
  const files = useProjectFiles(project.id)
  const upload = useUploadProjectFile(project.id)
  const remove = useDeleteProjectFile(project.id)
  const input = useRef<HTMLInputElement>(null)
  const onFiles = async (list: FileList | null) => {
    for (const f of Array.from(list ?? [])) await upload.mutateAsync(f).catch(() => undefined)
  }

  return (
    <div className="grid gap-4" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void onFiles(e.dataTransfer.files) }}>
      <div className="flex items-center justify-between">
        <p className="text-sm text-text-2">Demo video, slides, documents. Up to 50 MB each. Only you and your team can see them until you submit.</p>
        <input ref={input} type="file" multiple className="sr-only" onChange={(e) => void onFiles(e.target.files).finally(() => (e.target.value = ''))} />
        <Button onClick={() => input.current?.click()} disabled={upload.isPending}>
          <Upload /> {upload.isPending ? 'Uploading…' : 'Upload'}
        </Button>
      </div>
      {files.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : !files.data?.length ? (
        <EmptyState icon={Upload} title="No files yet" body="Drop files anywhere on this page or use Upload." />
      ) : (
        <ul className="divide-y divide-border rounded-[var(--radius-card)] border border-border bg-surface">
          {files.data.map((f) => {
            const Icon = ICON[fileKind(f.name, f.mime)]
            return (
              <li key={f.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <Icon className="size-[18px] shrink-0 text-text-2" aria-hidden />
                <button type="button" onClick={() => void openProjectFile(f.path)} className="min-w-0 flex-1 truncate text-left font-medium hover:underline">
                  {f.name}
                </button>
                <span className="text-text-2">{relative(f.created_at)}</span>
                <span className="w-20 text-right text-text-2">{formatBytes(f.size_bytes)}</span>
                <ConfirmButton title={`Delete ${f.name}?`} description="It will no longer be part of future versions." confirmLabel="Delete" onConfirm={() => remove.mutate({ id: f.id, path: f.path })} className="px-2">
                  <Trash2 aria-label={`Delete ${f.name}`} />
                </ConfirmButton>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
