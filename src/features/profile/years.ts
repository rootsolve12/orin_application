import type { YearOfStudy } from '@/lib/database.types'

export const YEAR_OPTIONS: { value: YearOfStudy; label: string }[] = [
  { value: '1', label: '1st year' },
  { value: '2', label: '2nd year' },
  { value: '3', label: '3rd year' },
  { value: '4', label: '4th year' },
  { value: '5', label: '5th year' },
  { value: 'postgraduate', label: 'Postgraduate' },
  { value: 'phd', label: 'PhD' },
  { value: 'alumni', label: 'Alumni' },
]

export function yearLabel(v: string | null | undefined): string | null {
  return YEAR_OPTIONS.find((o) => o.value === v)?.label ?? null
}

/** Turns "python, CAD ,python" into ["python", "CAD"]: trimmed, de-duplicated, at most 12. */
export function parseSkills(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split(',')) {
    const t = raw.trim().slice(0, 40)
    const key = t.toLowerCase()
    if (t && !seen.has(key)) {
      seen.add(key)
      out.push(t)
    }
  }
  return out.slice(0, 12)
}
