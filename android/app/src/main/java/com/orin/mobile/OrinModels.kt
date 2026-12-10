package com.orin.mobile

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

data class EventRound(
    val name: String,
    val type: String = "Round",
    val submissionRequired: Boolean = false,
    val deadline: String = "",
)

data class Event(
    val id: String,
    val title: String,
    val description: String,
    val status: String,
    val category: String = "",
    val mode: String = "",
    val location: String = "",
    val date: String = "",
    val registrationDeadline: String = "",
    val isTeamEvent: Boolean = false,
    val maxCapacity: Long = 0L,
    val registeredCount: Long = 0L,
    val currentRoundIndex: Int = 0,
    val rounds: List<EventRound> = emptyList(),
    val tags: List<String> = emptyList(),
    val phase: String = "",
) {
    val activeRound: EventRound?
        get() = rounds.getOrNull(currentRoundIndex)

    val isSubmissionOpen: Boolean
        get() = phase.equals("Submission", ignoreCase = true) || activeRound?.submissionRequired == true
}

fun normalizeRounds(rawRounds: List<*>?): List<EventRound> {
    if (rawRounds.isNullOrEmpty()) return emptyList()
    return rawRounds.mapIndexedNotNull { index, entry ->
        when (entry) {
            is String -> {
                val trimmed = entry.trim()
                if (trimmed.isEmpty()) null
                else EventRound(
                    name = trimmed,
                    type = trimmed,
                    submissionRequired = trimmed.equals("Submission", ignoreCase = true),
                )
            }
            is Map<*, *> -> {
                val name = (entry["name"] as? String)?.trim().orEmpty().ifEmpty { "Round ${index + 1}" }
                val type = (entry["type"] as? String)?.trim().orEmpty().ifEmpty { "Round" }
                val submissionRequired = (entry["submissionRequired"] as? Boolean) == true ||
                    name.equals("Submission", ignoreCase = true) ||
                    type.equals("Submission", ignoreCase = true)
                val deadline = (entry["deadline"] as? String)?.trim().orEmpty()
                EventRound(name = name, type = type, submissionRequired = submissionRequired, deadline = deadline)
            }
            else -> null
        }
    }
}

fun extractPhase(rounds: List<EventRound>, currentRoundIndex: Int): String {
    val current = rounds.getOrNull(currentRoundIndex) ?: return ""
    return if (current.submissionRequired) "Submission" else current.name
}

@Composable
fun OrinStatusPill(
    label: String,
    containerColor: Color = MaterialTheme.colorScheme.secondaryContainer,
    contentColor: Color = MaterialTheme.colorScheme.onSecondaryContainer,
) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = containerColor,
    ) {
        Text(
            text = label,
            color = contentColor,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }
}
