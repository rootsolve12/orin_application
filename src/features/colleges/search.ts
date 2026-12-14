export type CollegeOption = { id: string; name: string; city: string | null }

const STOP = new Set(['of', 'and', 'for', 'the', 'in', 'at'])

function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** First letters of the meaningful words: "Saveetha School of Engineering" gives "sse". */
export function acronym(name: string): string {
  return normalise(name)
    .split(' ')
    .filter((w) => w && !STOP.has(w))
    .map((w) => w[0])
    .join('')
}

/** Colleges whose name or city contains every word typed, or whose initials start with what was typed. The picked one always stays. */
export function filterColleges<T extends CollegeOption>(list: T[], query: string, keepId?: string): T[] {
  const q = normalise(query)
  if (!q) return list
  const words = q.split(' ')
  const compact = q.replace(/ /g, '')
  return list.filter((c) => {
    if (c.id === keepId) return true
    const hay = normalise(`${c.name} ${c.city ?? ''}`)
    if (words.every((w) => hay.includes(w))) return true
    return compact.length >= 2 && acronym(c.name).startsWith(compact)
  })
}
