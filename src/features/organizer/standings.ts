export type StandingInput = {
  registrations: { id: string; name: string; teamName: string | null; team_id: string | null }[]
  rounds: { id: string; name: string }[]
  submissions: { id: string; round_id: string; registration_id: string }[]
  scores: { submission_id: string; total: number }[]
}
export type Standing = { rank: number; entrant: string; roundAvg: Record<string, number>; total: number }

/** Preview of the leaderboard: each entrant's average score per round, summed. Teams count once. */
export function computeStandings(i: StandingInput): Standing[] {
  const subRound = new Map(i.submissions.map((s) => [s.id, s]))
  const perEntrant = new Map<string, { name: string; rounds: Map<string, number[]> }>()
  const regById = new Map(i.registrations.map((r) => [r.id, r]))
  for (const sc of i.scores) {
    const sub = subRound.get(sc.submission_id)
    const reg = sub && regById.get(sub.registration_id)
    if (!sub || !reg) continue
    const key = reg.team_id ?? reg.id
    const e = perEntrant.get(key) ?? { name: reg.teamName ?? reg.name, rounds: new Map<string, number[]>() }
    e.rounds.set(sub.round_id, [...(e.rounds.get(sub.round_id) ?? []), Number(sc.total)])
    perEntrant.set(key, e)
  }
  const rows = [...perEntrant.values()].map((e) => {
    const roundAvg: Record<string, number> = {}
    let total = 0
    for (const [rid, totals] of e.rounds) {
      const avg = totals.reduce((a, b) => a + b, 0) / totals.length
      roundAvg[rid] = Math.round(avg * 10) / 10
      total += avg
    }
    return { entrant: e.name, roundAvg, total: Math.round(total * 10) / 10 }
  })
  rows.sort((a, b) => b.total - a.total)
  return rows.map((r, idx) => ({ ...r, rank: idx > 0 && rows[idx - 1].total === r.total ? 0 : idx + 1 })).map((r, idx, all) => ({ ...r, rank: r.rank || all[idx - 1].rank }))
}
