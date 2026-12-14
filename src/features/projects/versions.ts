import type { ProjectSnapshot } from '@/lib/database.types'

export type Change = { kind: 'added' | 'removed' | 'changed'; label: string; from?: string; to?: string }

const text = (v: string | null | undefined) => v?.trim() ?? ''

/** What changed between two snapshots of a project: fields and files. */
export function diffSnapshots(from: ProjectSnapshot, to: ProjectSnapshot): Change[] {
  const changes: Change[] = []
  const fields: [string, string, string][] = [
    ['Name', text(from.name), text(to.name)],
    ['Pitch', text(from.pitch), text(to.pitch)],
    ['Description', text(from.description), text(to.description)],
    ['Track', text(from.track), text(to.track)],
    ['Repository', text(from.repo_url), text(to.repo_url)],
  ]
  for (const [label, a, b] of fields) if (a !== b) changes.push({ kind: 'changed', label, from: a, to: b })

  const fromSkills = new Set(from.skills)
  const toSkills = new Set(to.skills)
  for (const s of to.skills) if (!fromSkills.has(s)) changes.push({ kind: 'added', label: `Skill ${s}` })
  for (const s of from.skills) if (!toSkills.has(s)) changes.push({ kind: 'removed', label: `Skill ${s}` })

  const fromFiles = new Map(from.files.map((f) => [f.name, f]))
  const toFiles = new Map(to.files.map((f) => [f.name, f]))
  for (const [name, f] of toFiles) {
    const old = fromFiles.get(name)
    if (!old) changes.push({ kind: 'added', label: name })
    else if (old.size !== f.size) changes.push({ kind: 'changed', label: name })
  }
  for (const name of fromFiles.keys()) if (!toFiles.has(name)) changes.push({ kind: 'removed', label: name })
  return changes
}

export type Readiness = { label: string; ok: boolean; hint: string }[]

/** What a project still needs before it is worth submitting. */
export function readiness(p: { description: string | null; repo_url: string | null; pitch: string | null }, fileCount: number): Readiness {
  return [
    { label: 'One-line pitch', ok: Boolean(p.pitch?.trim()), hint: 'Judges see this first' },
    { label: 'Description', ok: Boolean(p.description?.trim()), hint: 'Explain the problem and your approach' },
    { label: 'Repository linked', ok: Boolean(p.repo_url), hint: 'Link your GitHub repository' },
    { label: 'Files attached', ok: fileCount > 0, hint: 'Demo video, slides or documents' },
  ]
}
