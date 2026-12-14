import { CheckCircle2, Circle, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ConfirmButton } from '@/components/ConfirmButton'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Textarea } from '@/components/ui/input'
import { useDeleteProject, useProjectFiles, useSaveVersion, useUpdateProject } from '@/features/projects/api'
import { useProjectContext } from '@/features/projects/context'
import { readiness } from '@/features/projects/versions'
import type { Project } from '@/lib/database.types'

/** Project overview: edit the details, see what's still missing, save a version. */
export function ProjectOverview() {
  const { project } = useProjectContext()
  return <Editor key={project.updated_at} project={project} />
}

function Editor({ project }: { project: Project }) {
  const navigate = useNavigate()
  const update = useUpdateProject(project.id)
  const remove = useDeleteProject()
  const saveVersion = useSaveVersion(project.id)
  const files = useProjectFiles(project.id)
  const [form, setForm] = useState({ name: project.name, pitch: project.pitch ?? '', description: project.description ?? '', track: project.track ?? '', skills: project.skills })
  const [skill, setSkill] = useState('')
  const dirty = JSON.stringify(form) !== JSON.stringify({ name: project.name, pitch: project.pitch ?? '', description: project.description ?? '', track: project.track ?? '', skills: project.skills })
  const checklist = readiness(project, files.data?.length ?? 0)
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  const addSkill = () => {
    const s = skill.trim()
    if (s && !form.skills.includes(s) && form.skills.length < 20) set('skills', [...form.skills, s])
    setSkill('')
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="p-6">
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault()
            update.mutate({ name: form.name.trim(), pitch: form.pitch.trim() || null, description: form.description.trim() || null, track: form.track.trim() || null, skills: form.skills })
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="o-name">Project name</Label>
            <Input id="o-name" required maxLength={120} value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="o-pitch">One-line pitch</Label>
            <Input id="o-pitch" maxLength={80} value={form.pitch} onChange={(e) => set('pitch', e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="o-track">Track</Label>
            <Input id="o-track" maxLength={80} value={form.track} onChange={(e) => set('track', e.target.value)} placeholder="e.g. Climate Tech" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="o-desc">Description</Label>
            <Textarea id="o-desc" rows={8} maxLength={20000} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="o-skill">Skills used</Label>
            {form.skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {form.skills.map((s) => (
                  <span key={s} className="flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-text">
                    {s}
                    <button type="button" aria-label={`Remove ${s}`} onClick={() => set('skills', form.skills.filter((x) => x !== s))}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Input id="o-skill" value={skill} placeholder="Add a skill and press Enter" onChange={(e) => setSkill(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} />
              <Button type="button" variant="secondary" onClick={addSkill}>
                Add
              </Button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={!dirty || !form.name.trim() || update.isPending}>
              {update.isPending ? 'Saving…' : 'Save changes'}
            </Button>
            <Button type="button" variant="secondary" disabled={dirty || saveVersion.isPending} onClick={() => saveVersion.mutate('Saved version')} title={dirty ? 'Save your changes first' : undefined}>
              Save as version
            </Button>
            {project.owner_id && (
              <ConfirmButton
                className="ml-auto text-danger"
                title={`Delete ${project.name}?`}
                description="Its files and versions are deleted too. Submissions already sent to rounds stay with the organizers."
                confirmLabel="Delete project"
                onConfirm={() => remove.mutate(project.id, { onSuccess: () => navigate('/projects') })}
              >
                <Trash2 /> Delete
              </ConfirmButton>
            )}
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Ready to submit?</CardTitle>
        </CardHeader>
        <ul className="grid gap-2 px-5 pb-5">
          {checklist.map((c) => (
            <li key={c.label} className="flex items-start gap-2.5 text-sm">
              {c.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />}
              <span>
                <span className={c.ok ? '' : 'font-medium'}>{c.label}</span>
                {!c.ok && <span className="block text-xs text-muted-foreground">{c.hint}</span>}
              </span>
            </li>
          ))}
          <Button asChild variant="secondary" className="mt-2">
            <Link to="submission">Go to submission</Link>
          </Button>
        </ul>
      </Card>
    </div>
  )
}
