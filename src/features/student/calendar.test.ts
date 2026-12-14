import { describe, expect, it } from 'vitest'
import { agenda, buildCalendarItems, itemsOn, monthGrid, toICS } from './calendar'

const ev = (id: string, starts: string | null, ends: string | null = null) => ({ id, title: `Event ${id}`, starts_at: starts, ends_at: ends })

describe('buildCalendarItems', () => {
  it('shows an event I registered for and saved once, as mine, and names deadlines by event', () => {
    const items = buildCalendarItems({
      mine: [ev('a', '2027-02-14T09:00:00Z', '2027-02-16T18:00:00Z')],
      saved: [ev('a', '2027-02-14T09:00:00Z'), ev('b', '2027-02-18T09:00:00Z'), ev('c', null)],
      rounds: [{ id: 'r1', event_id: 'a', name: 'Round 2', ends_at: '2027-02-05T18:00:00Z' }],
    })
    expect(items.map((i) => [i.kind, i.title])).toEqual([
      ['deadline', 'Round 2 due · Event a'],
      ['mine', 'Event a'],
      ['saved', 'Event b'],
    ])
    expect(items[0].href).toBe('/events/a/workspace')
  })

  it('puts a multi-day event on every day it runs', () => {
    const items = buildCalendarItems({ mine: [ev('a', '2027-02-14T09:00:00', '2027-02-16T18:00:00')], saved: [], rounds: [] })
    expect(itemsOn(items, new Date('2027-02-15T12:00:00'))).toHaveLength(1)
    expect(itemsOn(items, new Date('2027-02-17T12:00:00'))).toHaveLength(0)
  })
})

describe('monthGrid', () => {
  it('starts on a Monday and covers six weeks', () => {
    const days = monthGrid(new Date('2027-02-10T12:00:00'))
    expect(days).toHaveLength(42)
    expect(days[0].getDay()).toBe(1)
    expect(days[0].getDate()).toBe(1)
  })
})

describe('agenda and ics', () => {
  it('groups by day and escapes text for calendar apps', () => {
    const items = buildCalendarItems({ mine: [{ id: 'x', title: 'A, B; C', starts_at: '2027-02-04T10:00:00', ends_at: null }], saved: [], rounds: [] })
    expect(agenda(items, new Date('2027-02-01T00:00:00'))).toHaveLength(1)
    const ics = toICS(items, 'https://orin.app')
    expect(ics).toContain('SUMMARY:A\\, B\\; C')
    expect(ics).toContain('URL:https://orin.app/events/x')
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true)
  })
})
