package app.orin.data

/** One line of an event's impact report: what was measured and the number a person reads. */
data class ImpactLine(val label: String, val value: String)

private fun percent(part: Int, whole: Int): String = if (whole <= 0) "n/a" else "${Math.round(part * 100.0 / whole)}%"

/**
 * The organizer's after-event summary, built only from counts that exist. A figure that cannot be worked out
 * (nobody approved, no fee) says "n/a" or is left out, never a made-up number.
 */
fun impactReport(
    signUps: Int,
    approved: Int,
    checkedIn: Int,
    lastRoundEntries: Int?,
    certificates: Int,
    paidCount: Int,
    fee: Double?,
): List<ImpactLine> = buildList {
    add(ImpactLine("Sign-ups", "$signUps"))
    add(ImpactLine("Approval rate", percent(approved, signUps)))
    add(ImpactLine("Attendance", "$checkedIn of $approved (${percent(checkedIn, approved)})"))
    if (lastRoundEntries != null) add(ImpactLine("Reached the last round", "$lastRoundEntries of $approved (${percent(lastRoundEntries, approved)})"))
    add(ImpactLine("Certificates issued", "$certificates"))
    if (fee != null && fee > 0) add(ImpactLine("Fees collected", "₹${Math.round(paidCount * fee)} from $paidCount paid"))
}

/** The same report as plain text, for sharing with a faculty lead or a sponsor. */
fun impactText(title: String, lines: List<ImpactLine>): String =
    (listOf("$title — impact report") + lines.map { "${it.label}: ${it.value}" }).joinToString("\n")
