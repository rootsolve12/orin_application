import { bucketEvents, bucketOf, splitQueue } from './queue'

describe('splitQueue', () => {
  it('puts pending first, oldest first, and reviewed newest first', () => {
    const items = [
      { id: 'a', status: 'pending', created_at: '2026-12-03' },
      { id: 'b', status: 'approved', created_at: '2026-12-01' },
      { id: 'c', status: 'pending', created_at: '2026-12-01' },
      { id: 'd', status: 'rejected', created_at: '2026-12-05' },
    ]
    const { pending, reviewed } = splitQueue(items)
    expect(pending.map((i) => i.id)).toEqual(['c', 'a'])
    expect(reviewed.map((i) => i.id)).toEqual(['d', 'b'])
  })
})

describe('bucketEvents', () => {
  it('sorts events into approval, live and past and drops drafts', () => {
    expect(bucketOf('draft')).toBeNull()
    const b = bucketEvents([
      { status: 'pending_approval' as const },
      { status: 'in_progress' as const },
      { status: 'registration_closed' as const },
      { status: 'archived' as const },
      { status: 'draft' as const },
    ])
    expect(b.approval).toHaveLength(1)
    expect(b.live).toHaveLength(2)
    expect(b.past).toHaveLength(1)
  })
})
