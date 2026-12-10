package com.orin.mobile

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.text.SimpleDateFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.Date
import java.util.Locale

data class EventRound(
    val id: String = "",
    val name: String,
    val type: String = "General",
    val submissionRequired: Boolean = false,
    val startDate: String = "",
    val deadline: String = "",
    val instructions: String = "",
    val cutoffCount: Long? = null,
    val quizUrl: String = "",
    val meetingUrl: String = "",
    val requireShortlist: Boolean = false,
    val order: Int = 0,
) {
    val isSubmissionRound: Boolean
        get() = submissionRequired || type.equals("Submission", ignoreCase = true) ||
            name.contains("submi", ignoreCase = true)
}

data class EventTrack(val title: String, val description: String)
data class EventContact(val name: String, val role: String, val email: String, val phone: String)
data class EventFaq(val question: String, val answer: String)
data class EventResource(val title: String, val url: String)

data class Event(
    val id: String,
    val title: String,
    val description: String,
    val status: String,
    val category: String = "",
    val mode: String = "",
    val location: String = "",
    val hallDetails: String = "",
    val date: String = "",
    val startTime: String = "",
    val endDate: String = "",
    val endTime: String = "",
    val registrationDeadline: String = "",
    val submissionDeadline: String = "",
    val difficulty: String = "",
    val eligibility: String = "",
    val organizerId: String = "",
    val organizerName: String = "",
    val hostingCollege: String = "",
    val hostDepartment: String = "",
    val aboutHost: String = "",
    val feeLabel: String = "Free",
    val waitlistEnabled: Boolean = false,
    val isTeamEvent: Boolean = false,
    val minTeamSize: Long = 1L,
    val maxTeamSize: Long = 1L,
    val maxCapacity: Long = 0L,
    val registeredCount: Long = 0L,
    val currentRoundIndex: Int = 0,
    val rounds: List<EventRound> = emptyList(),
    val tags: List<String> = emptyList(),
    val tracks: List<EventTrack> = emptyList(),
    val contacts: List<EventContact> = emptyList(),
    val faqs: List<EventFaq> = emptyList(),
    val resources: List<EventResource> = emptyList(),
    val detailsText: String = "",
    val assessmentGuidelines: String = "",
    val rewardsSummary: String = "",
    val phase: String = "",
    val viewsCount: Long = 0L,
    val resultsPublished: Boolean = false,
    val createdAtMs: Long = 0L,
) {
    val activeRound: EventRound?
        get() = rounds.getOrNull(currentRoundIndex.coerceIn(0, (rounds.size - 1).coerceAtLeast(0)))

    val isSubmissionOpen: Boolean
        get() = isSubmissionOpen(System.currentTimeMillis())

    val isCampusRestricted: Boolean
        get() = eligibility.equals("In-Campus (Restricted to Hosting College)", ignoreCase = true)

    val isFullWithoutWaitlist: Boolean
        get() = maxCapacity > 0L && registeredCount >= maxCapacity && !waitlistEnabled

    fun isSubmissionOpen(nowMs: Long): Boolean {
        if (status !in listOf("Active", "Published", "In Progress")) return false
        val current = activeRound ?: return phase.equals("Submission", ignoreCase = true)
        if (!current.isSubmissionRound && !phase.equals("Submission", ignoreCase = true)) return false
        val deadline = parseDateMillis(current.deadline.ifBlank { submissionDeadline.ifBlank { endDate.ifBlank { date } } })
        return deadline == null || deadline > nowMs
    }

    fun isRegistrationOpen(nowMs: Long = System.currentTimeMillis()): Boolean {
        if (status !in listOf("Active", "Published")) return false
        val deadline = parseDateMillis(registrationDeadline.ifBlank { date })
        return deadline == null || deadline > nowMs
    }
}

fun parseDateMillis(raw: String?): Long? {
    val value = raw?.trim().orEmpty()
    if (value.isEmpty()) return null
    if (Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(value)) {
        return runCatching {
            LocalDate.parse(value).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli() + 86_400_000L
        }.getOrNull()
    }
    return runCatching { Instant.parse(value).toEpochMilli() }.getOrElse {
        runCatching { SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US).parse(value)?.time }.getOrNull()
    }
}

fun formatCountdownLabel(raw: String?, nowMs: Long = System.currentTimeMillis()): String {
    val target = parseDateMillis(raw) ?: return if (raw.isNullOrBlank()) "Open" else raw.take(10)
    val diff = target - nowMs
    if (diff <= 0L) return "Ended"
    val days = diff / 86_400_000L
    val hours = (diff % 86_400_000L) / 3_600_000L
    if (days > 0L) return "${days}d ${hours}h left"
    val mins = ((diff % 3_600_000L) / 60_000L).coerceAtLeast(1L)
    return if (hours > 0L) "${hours}h ${mins}m left" else "${mins}m left"
}

fun deriveDisplayStatus(event: Event, nowMs: Long = System.currentTimeMillis()): String {
    val lower = event.status.lowercase(Locale.US)
    if (lower in listOf("draft", "paused", "completed", "archived")) return event.status
    val startMs = parseDateMillis(event.date)
    val endMs = parseDateMillis(event.endDate.ifBlank { event.date })
    val regMs = parseDateMillis(event.registrationDeadline)
    if (endMs != null && endMs < nowMs) return "Closed"
    if (startMs != null && startMs <= nowMs && (endMs == null || endMs >= nowMs)) return "Live"
    if (regMs != null && regMs <= nowMs && (startMs == null || startMs > nowMs)) return "Registration Closed"
    return event.status
}

fun inferRoundType(name: String): String {
    val lower = name.lowercase(Locale.US)
    return when {
        listOf("submit", "submission", "project", "prototype").any { it in lower } -> "Submission"
        listOf("quiz", "assess", "test").any { it in lower } -> "Quiz"
        listOf("interview", "pitch", "presentation").any { it in lower } -> "Interview"
        listOf("review", "judge", "shortlist").any { it in lower } -> "Review"
        listOf("result", "winner").any { it in lower } -> "Results"
        "cert" in lower -> "Certification"
        listOf("regist", "screen").any { it in lower } -> "Registration"
        else -> "General"
    }
}

fun normalizeRounds(rawRounds: List<*>?, subcollectionRounds: List<Map<String, Any?>> = emptyList()): List<EventRound> {
    val source: List<Any?> = if (subcollectionRounds.isNotEmpty()) {
        subcollectionRounds.sortedBy { (it["order"] as? Number)?.toInt() ?: 0 }
    } else {
        rawRounds.orEmpty()
    }
    if (source.isEmpty()) return emptyList()
    return source.mapIndexedNotNull { index, entry ->
        when (entry) {
            is String -> {
                val trimmed = entry.trim()
                if (trimmed.isEmpty()) null
                else {
                    val inferred = inferRoundType(trimmed)
                    EventRound(
                        id = "round-${index + 1}",
                        name = trimmed,
                        type = inferred,
                        submissionRequired = inferred == "Submission",
                        order = index,
                    )
                }
            }
            is Map<*, *> -> {
                val id = (entry["id"] as? String)?.trim().orEmpty().ifEmpty { "round-${index + 1}" }
                val name = (entry["name"] as? String)?.trim().orEmpty()
                    .ifEmpty { (entry["title"] as? String)?.trim().orEmpty() }
                    .ifEmpty { "Round ${index + 1}" }
                val type = (entry["type"] as? String)?.trim().orEmpty().ifEmpty { inferRoundType(name) }
                val submissionRequired = (entry["submissionRequired"] as? Boolean) == true ||
                    type.equals("Submission", ignoreCase = true) ||
                    name.contains("submi", ignoreCase = true)
                val startDate = (entry["startDate"] ?: entry["date"])?.toString()?.take(16).orEmpty()
                val deadline = (entry["endDate"] ?: entry["deadline"])?.toString()?.take(16).orEmpty()
                val instructions = (entry["instructions"] ?: entry["description"])?.toString()?.trim().orEmpty()
                val cutoff = (entry["cutoffCount"] as? Number)?.toLong()
                val quizUrl = (entry["quizUrl"] as? String)?.trim().orEmpty()
                val meetingUrl = (entry["meetingUrl"] as? String)?.trim().orEmpty()
                val requireShortlist = (entry["requireShortlist"] as? Boolean) == true
                val order = (entry["order"] as? Number)?.toInt() ?: index
                EventRound(
                    id = id,
                    name = name,
                    type = type,
                    submissionRequired = submissionRequired,
                    startDate = startDate,
                    deadline = deadline,
                    instructions = instructions,
                    cutoffCount = cutoff,
                    quizUrl = quizUrl,
                    meetingUrl = meetingUrl,
                    requireShortlist = requireShortlist,
                    order = order,
                )
            }
            else -> null
        }
    }
}

fun extractPhase(rounds: List<EventRound>, currentRoundIndex: Int): String {
    val current = rounds.getOrNull(currentRoundIndex) ?: return ""
    return if (current.isSubmissionRound) "Submission" else current.name
}

object OrinWebRoutes {
    fun baseUrl(): String = BuildConfig.ORIN_WEB_URL.ifBlank { "https://orinacad.vercel.app" }.trimEnd('/')
    fun eventDetails(eventId: String): String = "${baseUrl()}/event/$eventId"
    fun organizerEvent(eventId: String): String = "${baseUrl()}/organizer/events/$eventId"
    fun organizerEditEvent(eventId: String): String = "${baseUrl()}/organizer/events/$eventId/edit"
    fun organizerCreate(): String = "${baseUrl()}/organizer/create"
    fun organizerHub(): String = "${baseUrl()}/organizer"
    fun evaluatorStudio(): String = "${baseUrl()}/evaluator"
    fun governanceConsole(): String = "${baseUrl()}/governance"
    fun collegeAdminLogin(): String = "${baseUrl()}/college-admin/login"
    fun adminLogin(): String = "${baseUrl()}/admin/login"
    fun verifyCertificate(certId: String): String = "${baseUrl()}/verify/$certId"
    fun publicPortfolio(username: String): String = "${baseUrl()}/u/$username"
    fun privacyPolicy(): String = "${baseUrl()}/privacy-policy"
    fun termsOfService(): String = "${baseUrl()}/terms-of-service"
    fun accountDeletion(): String = "${baseUrl()}/account-deletion"
}

@Composable
fun OrinStatusPill(
    label: String,
    containerColor: Color? = null,
    contentColor: Color? = null,
    borderColor: Color? = null,
) {
    val normalized = label.lowercase(Locale.US)
    val defaultColors = when {
        normalized in listOf("approved", "published", "active", "live", "submitted", "shortlisted", "checked in", "verified", "done") ->
            Color(0xFFDCFCE7) to Color(0xFF166534)
        normalized in listOf("pending", "waitlisted", "in progress", "draft", "self-added", "submission open", "to do") ->
            MaterialTheme.colorScheme.primaryContainer to MaterialTheme.colorScheme.onPrimaryContainer
        normalized in listOf("rejected", "cancelled", "revoked", "closed", "ended", "archived") ->
            MaterialTheme.colorScheme.errorContainer to MaterialTheme.colorScheme.onErrorContainer
        else ->
            MaterialTheme.colorScheme.secondaryContainer to MaterialTheme.colorScheme.onSecondaryContainer
    }
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = containerColor ?: defaultColors.first,
        border = borderColor?.let { BorderStroke(1.dp, it) },
    ) {
        Text(
            text = label,
            color = contentColor ?: defaultColors.second,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }
}

@Composable
fun OrinEmptyCard(
    title: String,
    subtitle: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Card(
        Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)),
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (actionLabel != null && onAction != null) {
                OutlinedButton(onClick = onAction) { Text(actionLabel) }
            }
        }
    }
}

@Composable
fun OrinRetryCard(
    message: String,
    onRetry: () -> Unit,
    secondaryLabel: String? = null,
    onSecondary: (() -> Unit)? = null,
) {
    Card(
        Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.65f)),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(message, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onErrorContainer)
            androidx.compose.foundation.layout.Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = onRetry) { Text("Retry") }
                if (secondaryLabel != null && onSecondary != null) {
                    OutlinedButton(onClick = onSecondary) { Text(secondaryLabel) }
                }
            }
        }
    }
}
