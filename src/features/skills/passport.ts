export type SkillEvidence = { event: string; date: string }
export type PassportSkill = {
  skill: string
  level: 'Claimed' | 'Verified' | 'Proficient' | 'Advanced'
  evidence: SkillEvidence[]
  lastVerified: string | null
}

const key = (s: string) => s.trim().toLowerCase()

/** Level comes only from how many certified events exercised the skill. A skill with none stays "Claimed". */
export function levelFor(count: number): PassportSkill['level'] {
  if (count === 0) return 'Claimed'
  if (count === 1) return 'Verified'
  if (count < 4) return 'Proficient'
  return 'Advanced'
}

export function buildPassport(
  claimed: string[],
  certified: { title: string; skills: string[]; date: string }[],
): PassportSkill[] {
  const names = new Map<string, string>()
  for (const s of claimed) if (s.trim()) names.set(key(s), s.trim())
  for (const e of certified) for (const s of e.skills) if (s.trim() && !names.has(key(s))) names.set(key(s), s.trim())
  return [...names].map(([k, skill]) => {
    const evidence = certified
      .filter((e) => e.skills.some((s) => key(s) === k))
      .map((e) => ({ event: e.title, date: e.date }))
      .sort((a, b) => b.date.localeCompare(a.date))
    return { skill, level: levelFor(evidence.length), evidence, lastVerified: evidence[0]?.date ?? null }
  }).sort((a, b) => b.evidence.length - a.evidence.length || a.skill.localeCompare(b.skill))
}

/** Share of a role's required skills that I hold, 0 to 100. Null when the role lists none. */
export function fitScore(required: string[], mine: string[]): number | null {
  if (!required.length) return null
  const have = new Set(mine.map(key))
  return Math.round((required.filter((s) => have.has(key(s))).length / required.length) * 100)
}
