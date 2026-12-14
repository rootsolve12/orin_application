const WEEK = 7 * 86_400_000

type Dated = { at: string | null }

/** A plain recap of the last seven days and the seven ahead, counted from the student's own rows. */
export function weeklyDigest(
  input: { joined: Dated[]; certificates: Dated[]; deadlines: Dated[] },
  now: Date,
) {
  const t = now.getTime()
  const within = (rows: Dated[], from: number, to: number) =>
    rows.filter((r) => r.at && new Date(r.at).getTime() >= from && new Date(r.at).getTime() < to).length
  const joined = within(input.joined, t - WEEK, t + 1)
  const certificates = within(input.certificates, t - WEEK, t + 1)
  const deadlines = within(input.deadlines, t, t + WEEK)
  return { joined, certificates, deadlines, quiet: joined + certificates + deadlines === 0 }
}
