import type { CertificateKind, Registration } from '@/lib/database.types'

export type Impact = {
  registered: number
  approved: number
  attended: number
  attendanceRate: number | null
  teams: number
  certificates: Record<CertificateKind, number>
  certificatesTotal: number
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null)

/** Headline numbers for an event, computed only from records that exist. Nothing is estimated. */
export function buildImpact(
  registrations: Pick<Registration, 'status' | 'checked_in_at' | 'team_id'>[],
  certificates: { kind: CertificateKind }[],
): Impact {
  const active = registrations.filter((r) => r.status !== 'withdrawn')
  const approved = active.filter((r) => r.status === 'approved')
  const attended = approved.filter((r) => r.checked_in_at).length
  const kinds: Record<CertificateKind, number> = { participation: 0, merit: 0, winner: 0 }
  for (const c of certificates) kinds[c.kind] += 1
  return {
    registered: active.length,
    approved: approved.length,
    attended,
    attendanceRate: pct(attended, approved.length),
    teams: new Set(active.map((r) => r.team_id).filter(Boolean)).size,
    certificates: kinds,
    certificatesTotal: certificates.length,
  }
}
