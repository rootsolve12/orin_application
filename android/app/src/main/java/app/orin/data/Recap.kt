package app.orin.data

import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime

/** Counts ISO timestamps that fall in the seven days before [now]. Unreadable or missing values are skipped. */
fun countLastWeek(isoDates: List<String?>, now: Instant): Int {
    val from = now.minus(Duration.ofDays(7))
    return isoDates.count { iso ->
        val at = iso?.let { runCatching { OffsetDateTime.parse(it).toInstant() }.getOrNull() }
        at != null && !at.isBefore(from) && !at.isAfter(now)
    }
}

/** Mentor answers from the last 14 days, newest first. */
fun recentMentorAnswers(rows: List<MentorRequestRow>, now: Instant): List<MentorRequestRow> {
    val from = now.minus(Duration.ofDays(14))
    return rows
        .filter { r ->
            val at = r.answer?.let { r.answeredAt }?.let { runCatching { OffsetDateTime.parse(it).toInstant() }.getOrNull() }
            at != null && !at.isBefore(from)
        }
        .sortedByDescending { it.answeredAt }
}
