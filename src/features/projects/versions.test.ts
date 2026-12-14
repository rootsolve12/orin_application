import { describe, expect, it } from 'vitest'
import type { ProjectSnapshot } from '@/lib/database.types'
import { diffSnapshots, readiness } from './versions'

const snap = (extra: Partial<ProjectSnapshot> = {}): ProjectSnapshot => ({
  name: 'FloodLine', pitch: 'Flood alerts', description: 'Sensors', track: null, skills: ['Python'], repo_url: null, files: [], ...extra,
})

describe('diffSnapshots', () => {
  it('reports no changes for identical snapshots', () => {
    expect(diffSnapshots(snap(), snap())).toEqual([])
  })

  it('lists field, skill and file changes', () => {
    const changes = diffSnapshots(
      snap({ files: [{ name: 'demo-v2.mp4', path: 'a', size: 1 }, { name: 'deck.pdf', path: 'b', size: 5 }] }),
      snap({ pitch: 'Hyperlocal flood alerts', skills: ['Python', 'React'], repo_url: 'https://github.com/a/b', files: [{ name: 'demo-v3.mp4', path: 'c', size: 2 }, { name: 'deck.pdf', path: 'b', size: 9 }] }),
    )
    expect(changes).toEqual([
      { kind: 'changed', label: 'Pitch', from: 'Flood alerts', to: 'Hyperlocal flood alerts' },
      { kind: 'changed', label: 'Repository', from: '', to: 'https://github.com/a/b' },
      { kind: 'added', label: 'Skill React' },
      { kind: 'added', label: 'demo-v3.mp4' },
      { kind: 'changed', label: 'deck.pdf' },
      { kind: 'removed', label: 'demo-v2.mp4' },
    ])
  })
})

describe('readiness', () => {
  it('flags what is missing', () => {
    const r = readiness({ pitch: 'x', description: '  ', repo_url: null }, 0)
    expect(r.filter((i) => !i.ok).map((i) => i.label)).toEqual(['Description', 'Repository linked', 'Files attached'])
  })
})
