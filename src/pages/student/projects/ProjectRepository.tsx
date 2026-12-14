import { ExternalLink, GitBranch } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldError, Input, Label } from '@/components/ui/input'
import { useUpdateProject } from '@/features/projects/api'
import { useProjectContext } from '@/features/projects/context'

const GITHUB = /^https:\/\/github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/?$/

/** Repository link (atlas STU-41W). Judges open it from your submission. */
export function ProjectRepository() {
  const { project } = useProjectContext()
  const update = useUpdateProject(project.id)
  const [url, setUrl] = useState(project.repo_url ?? '')
  const value = url.trim()
  const invalid = value !== '' && !GITHUB.test(value)
  const repo = project.repo_url?.replace('https://github.com/', '').replace(/\/$/, '')

  return (
    <div className="grid max-w-2xl gap-4">
      <Card className="grid gap-4 p-6">
        <div className="flex items-center gap-3">
          <GitBranch className="size-5 text-text-2" aria-hidden />
          <h2 className="font-semibold">GitHub repository</h2>
        </div>
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!invalid) update.mutate({ repo_url: value || null })
          }}
        >
          <Label htmlFor="repo">Repository URL</Label>
          <div className="flex gap-2">
            <Input id="repo" type="url" placeholder="https://github.com/your-team/your-project" value={url} onChange={(e) => setUrl(e.target.value)} aria-invalid={invalid} />
            <Button type="submit" disabled={invalid || value === (project.repo_url ?? '') || update.isPending}>
              {value ? 'Save link' : 'Remove link'}
            </Button>
          </div>
          <FieldError message={invalid ? 'Use a link like https://github.com/owner/repository' : undefined} />
          <p className="text-xs text-muted-foreground">Make sure the repository is public, or that judges can be given access. Orin stores the link only.</p>
        </form>
        {repo && (
          <a href={project.repo_url!} target="_blank" rel="noopener noreferrer" className="flex w-fit items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-sunken">
            {repo} <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
      </Card>
    </div>
  )
}
