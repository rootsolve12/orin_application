package app.orin.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Sensors
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.orin.data.EventSummary
import app.orin.data.OrinApi
import java.time.Duration
import java.time.OffsetDateTime

private fun parse(iso: String?): OffsetDateTime? = iso?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() }

/** An event is live from its start until its end, or while the organizer has it in progress. */
internal fun isLive(e: EventSummary, now: OffsetDateTime = OffsetDateTime.now()): Boolean {
    val start = parse(e.startsAt)
    val end = parse(e.endsAt)
    if (e.status == "in_progress") return end == null || end.isAfter(now)
    return start != null && end != null && !start.isAfter(now) && end.isAfter(now)
}

/** How long a live event has left, in words a person would say. */
internal fun timeLeft(e: EventSummary, now: OffsetDateTime = OffsetDateTime.now()): String? {
    val end = parse(e.endsAt) ?: return null
    val mins = Duration.between(now, end).toMinutes()
    return when {
        mins <= 0 -> null
        mins < 60 -> "$mins min left"
        mins < 60 * 24 -> "${mins / 60} h left"
        else -> "${mins / (60 * 24)} days left"
    }
}

/** Everything happening right now, with how long is left. */
@Composable
internal fun LiveNowScreen(api: OrinApi, onEvent: (String) -> Unit, onFind: () -> Unit) {
    val events = load(Unit) { api.events("") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
        ScreenHeader("Live now", "Events happening this minute")
        val list = events.value
        when {
            events.error != null -> Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(events.error, color = DangerFg, style = MaterialTheme.typography.bodyMedium)
                Button(onClick = events.reload) { Text("Try again") }
            }
            list == null -> Loading()
            else -> {
                val live = list.filter { isLive(it) }
                if (live.isEmpty()) {
                    EmptyState(Icons.Default.Sensors, "Nothing is live right now", "When an event starts, it shows up here with the time left.", "Find events", onFind)
                } else {
                    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        live.forEach { e ->
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Chip(listOfNotNull("Live", timeLeft(e)).joinToString(" · "), SuccessBg, SuccessFg)
                                EventListCard(e) { onEvent(e.id) }
                            }
                        }
                    }
                }
            }
        }
    }
}
