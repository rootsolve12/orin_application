import { X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useCreateProject } from '@/features/projects/api'
import { useMyTeams } from '@/features/teams/api'
import { usePageCrumb } from '@/layouts/crumbs'

/** New project form (atlas STU-39W). */
export function NewProject() {
  usePageCrumb('New project')
  const navigate = useNavigate()
  const teams = useMyTeams()
  const create = useCreateProject()
  const [name, setName] = useState('')
  const [pitch, setPitch] = useState('')
  const [teamId, setTeamId] = useState('')
  const [description, setDescription] = useState('')
  const [skills, setSkills] = useState<string[]>([])
  const [skill, setSkill] = useState('')

  const addSkill = () => {
    const s = skill.trim()
    if (s && !skills.includes(s) && skills.length < 20) setSkills([...skills, s])
    setSkill('')
  }

  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader title="New project" />
      <Card className="p-6">
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault()
            create.mutate(
              { name: name.trim(), pitch: pitch.trim() || null, description: description.trim() || null, skills, team_id: teamId || null },
              { onSuccess: (p) => navigate(`/projects/${p.id}`) },
            )
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="p-name">Project name</Label>
            <Input id="p-name" autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="p-pitch">One-line pitch</Label>
            <Input id="p-pitch" maxLength={80} value={pitch} onChange={(e) => setPitch(e.target.value)} />
            <p className="text-xs text-muted-foreground">Shown to judges · {pitch.length} / 80</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="p-team">Team</Label>
            <Select id="p-team" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
              <option value="">Just me, not linked to an event</option>
              {teams.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {t.event?.title ?? 'Event'} · {t.memberIds.length} members
                </option>
              ))}
            </Select>
            <p className="text-xs text-muted-foreground">Linking a team shares the project with it and ties it to that team’s event, so you can submit to its rounds.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="p-desc">Description</Label>
            <Textarea id="p-desc" rows={6} maxLength={20000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What problem does it solve, and how? Markdown is supported." />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="p-skill">Skills used</Label>
            {skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <span key={s} className="flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-text">
                    {s}
                    <button type="button" aria-label={`Remove ${s}`} onClick={() => setSkills(skills.filter((x) => x !== s))}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Input
                id="p-skill"
                value={skill}
                placeholder="Add a skill and press Enter"
                onChange={(e) => setSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addSkill()
                  }
                }}
              />
              <Button type="button" variant="secondary" onClick={addSkill}>
                Add
              </Button>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => navigate('/projects')}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              {create.isPending ? 'Creating…' : 'Create project'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
