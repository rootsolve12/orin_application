import { describe, expect, it } from 'vitest'
import type { TeamTask } from '@/lib/database.types'
import { fileKind, formatBytes, groupTasks, progress } from './board'

const task = (id: string, extra: Partial<TeamTask>): TeamTask => ({
  id, team_id: 't', title: id, notes: null, status: 'todo', priority: 'medium', assignee_id: null, due_on: null,
  created_by: 'u', created_at: `2026-12-0${id.length}T00:00:00Z`, updated_at: '', ...extra,
})

describe('task board', () => {
  it('puts urgent work first in each column', () => {
    const cols = groupTasks([
      task('a', { priority: 'low' }),
      task('bb', { priority: 'high', due_on: '2026-12-20' }),
      task('ccc', { priority: 'high', due_on: '2026-12-15' }),
      task('d', { status: 'done' }),
    ])
    expect(cols.get('todo')!.map((t) => t.id)).toEqual(['ccc', 'bb', 'a'])
    expect(cols.get('done')!).toHaveLength(1)
    expect(cols.get('review')).toEqual([])
  })

  it('measures progress', () => {
    expect(progress([{ status: 'done' }, { status: 'todo' }, { status: 'review' }, { status: 'done' }])).toEqual({ done: 2, total: 4, percent: 50 })
    expect(progress([]).percent).toBe(0)
  })
})

describe('files', () => {
  it('sorts files into media and docs', () => {
    expect(fileKind('demo.mp4', 'video/mp4')).toBe('media')
    expect(fileKind('pitch.pdf', null)).toBe('docs')
    expect(fileKind('notes.md', 'text/markdown')).toBe('docs')
    expect(fileKind('model.bin', null)).toBe('other')
    expect(formatBytes(4096)).toBe('4 KB')
    expect(formatBytes(6.2 * 1024 * 1024)).toBe('6.2 MB')
  })
})
