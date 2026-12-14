import { describe, expect, it } from 'vitest'
import type { CollegeStudent } from '@/lib/database.types'
import { buildReport, STUDENT_COLUMNS, type Column } from './reports'

const student = (over: Partial<CollegeStudent>): CollegeStudent => ({
  id: 'x', full_name: 'A', headline: null, skills: [], joined_events: 0, attended_events: 0, certificates: 0, last_activity: null, ...over,
})

const rows = [
  student({ id: '1', full_name: 'Asha Rao', skills: ['Python', 'ML'], joined_events: 3, last_activity: '2026-03-10T08:00:00Z' }),
  student({ id: '2', full_name: 'Ben Roy', headline: 'Designer', certificates: 2, last_activity: '2026-05-01T08:00:00Z' }),
  student({ id: '3', full_name: 'Chen Li' }),
]

describe('buildReport', () => {
  it('keeps only the selected columns, in table order', () => {
    const r = buildReport({ columns: STUDENT_COLUMNS, selected: ['certificates', 'name'], rows })
    expect(r.headers).toEqual(['Name', 'Certificates'])
    expect(r.rows[1]).toEqual(['Ben Roy', 2])
  })

  it('searches across every column, not only the selected ones', () => {
    const r = buildReport({ columns: STUDENT_COLUMNS, selected: ['name'], rows, search: 'python' })
    expect(r.rows).toEqual([['Asha Rao']])
  })

  it('filters by date range and drops undated rows once a bound is set', () => {
    const dateOf = (s: CollegeStudent) => s.last_activity?.slice(0, 10) ?? null
    const r = buildReport({ columns: STUDENT_COLUMNS, selected: ['name'], rows, dateOf, from: '2026-04-01' })
    expect(r.rows).toEqual([['Ben Roy']])
    const all = buildReport({ columns: STUDENT_COLUMNS, selected: ['name'], rows, dateOf })
    expect(all.rows).toHaveLength(3)
  })

  it('treats the end date as inclusive', () => {
    const dateOf = (s: CollegeStudent) => s.last_activity?.slice(0, 10) ?? null
    const r = buildReport({ columns: STUDENT_COLUMNS, selected: ['name'], rows, dateOf, to: '2026-03-10' })
    expect(r.rows).toEqual([['Asha Rao']])
  })

  it('works with any row shape', () => {
    const cols: Column<{ n: number }>[] = [{ key: 'n', label: 'N', value: (r) => r.n }]
    expect(buildReport({ columns: cols, selected: ['n'], rows: [{ n: 1 }, { n: 2 }] }).rows).toEqual([[1], [2]])
  })
})
