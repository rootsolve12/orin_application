import type { RubricCriterion } from '@/lib/database.types'

/** Starting rubric organizers can rename or change. Each criterion is scored from 0 to its max. */
export const DEFAULT_RUBRIC: RubricCriterion[] = [
  { name: 'Innovation', max: 10 },
  { name: 'Technical depth', max: 10 },
  { name: 'Impact', max: 10 },
  { name: 'Design and usability', max: 10 },
  { name: 'Presentation', max: 10 },
  { name: 'Feasibility', max: 10 },
]

export function rubricMax(rubric: RubricCriterion[]): number {
  return rubric.reduce((sum, c) => sum + c.max, 0)
}

/** Average of every judge's total for one submission, or null when nobody has scored it. */
export function averageScore(totals: number[]): number | null {
  if (totals.length === 0) return null
  return Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10
}
