package app.orin.data

import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

enum class JourneyBucket(val label: String) { Active("Active"), Upcoming("Upcoming"), Completed("Completed"), Cancelled("Cancelled") }

private fun at(iso: String?): OffsetDateTime? = iso?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() }

/** Which My events tab a registration belongs on, from its status and the event's dates. */
fun journeyBucket(regStatus: String, event: JourneyEvent?, now: OffsetDateTime = OffsetDateTime.now()): JourneyBucket {
    if (regStatus == "withdrawn" || regStatus == "rejected") return JourneyBucket.Cancelled
    val end = at(event?.endsAt)
    val start = at(event?.startsAt)
    val ended = event?.status == "completed" || event?.status == "archived" || (end != null && end.isBefore(now))
    if (ended) return JourneyBucket.Completed
    val started = event?.status == "in_progress" || (start != null && !start.isAfter(now))
    return if (started) JourneyBucket.Active else JourneyBucket.Upcoming
}

fun regStatusLabel(status: String): String = when (status) {
    "approved" -> "Registered"
    "pending" -> "Pending"
    "waitlisted" -> "Waitlisted"
    "rejected" -> "Not approved"
    "withdrawn" -> "Withdrawn"
    else -> status.replaceFirstChar { it.uppercase() }
}

fun teamSizeLabel(min: Int, max: Int): String = when {
    max <= 1 -> "Solo"
    min <= 1 -> "Solo or up to $max"
    min == max -> "Teams of $max"
    else -> "$min–$max"
}

data class CompareRow(val label: String, val values: List<String>, val differs: Boolean)

private fun day(iso: String?): String? = at(iso)?.atZoneSameInstant(ZoneId.systemDefault())?.format(DateTimeFormatter.ofPattern("d MMM yyyy", Locale.getDefault()))

private fun modeLabel(m: String) = when (m) { "online" -> "Online"; "hybrid" -> "Hybrid"; else -> "On campus" }

/** Rows of the comparison, built only from what organizers entered. */
fun compareRows(events: List<CompareEvent>): List<CompareRow> {
    fun row(label: String, f: (CompareEvent) -> String) = events.map(f).let { CompareRow(label, it, it.toSet().size > 1) }
    return listOf(
        row("Starts") { day(it.startsAt) ?: "Not set" },
        row("Mode") { listOfNotNull(modeLabel(it.mode), it.venue?.takeIf { v -> v.isNotBlank() }).joinToString(" · ") },
        row("Team size") { teamSizeLabel(it.teamMin, it.teamMax) },
        row("Capacity") { it.capacity?.let { c -> "$c spots" } ?: "No limit" },
        row("Rewards") { e -> if (e.rewards.isEmpty()) "None listed" else e.rewards.joinToString(", ") { r -> if (r.amount.isNullOrBlank()) r.title else "${r.title} · ${r.amount}" } },
        row("Registration closes") { day(it.registrationClosesAt) ?: "Not set" },
        row("Tracks") { e -> e.tracks.joinToString(", ") { it.title }.ifBlank { "Open theme" } },
    )
}

/** The first of my events whose dates overlap this one. */
fun scheduleClash(event: CompareEvent, mine: List<CompareEvent>): CompareEvent? {
    val s = at(event.startsAt) ?: return null
    val e = at(event.endsAt ?: event.startsAt) ?: s
    return mine.firstOrNull { m ->
        val ms = at(m.startsAt) ?: return@firstOrNull false
        val me = at(m.endsAt ?: m.startsAt) ?: ms
        m.id != event.id && !ms.isAfter(e) && !me.isBefore(s)
    }
}
