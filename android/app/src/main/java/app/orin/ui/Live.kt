package app.orin.ui

import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import app.orin.data.activeRound
import app.orin.data.formatClock
import kotlinx.coroutines.delay
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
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
internal fun LiveNowScreen(api: OrinApi, onEvent: (String) -> Unit, onTicket: (String, String) -> Unit, onWorkspace: (String, String, String) -> Unit, onFind: () -> Unit) {
    val events = load(Unit) { api.events("") }
    val mine = load(Unit) { runCatching { api.myRegistrations() }.getOrDefault(emptyList()) }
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
                            val reg = mine.value.orEmpty().firstOrNull { it.eventId == e.id && it.status == "approved" }
                            if (reg != null) {
                                MyLiveCard(api, e, reg.id, onTicket, onWorkspace)
                            } else Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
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

/** An event I am in, running now: the clock for the open round, the agenda, the latest news, and the way in. */
@Composable
private fun MyLiveCard(api: OrinApi, e: EventSummary, regId: String, onTicket: (String, String) -> Unit, onWorkspace: (String, String, String) -> Unit) {
    val rounds = load(e.id) { runCatching { api.rounds(e.id) }.getOrDefault(emptyList()) }
    val news = load(e.id) { runCatching { api.announcements(e.id) }.getOrDefault(emptyList()) }
    var now by remember { mutableStateOf(OffsetDateTime.now()) }
    LaunchedEffect(Unit) { while (true) { delay(1000); now = OffsetDateTime.now() } }
    val list = rounds.value.orEmpty()
    val open = activeRound(list, now)
    val end = (open?.endsAt ?: e.endsAt)?.let { parse(it) }
    val left = end?.let { Duration.between(now, it).seconds }

    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Chip("LIVE", SuccessBg, SuccessFg)
                Text(e.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, maxLines = 2)
            }
            Text(if (open != null) "Time left in ${open.name}" else "Time left in the event", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            Text(left?.let { formatClock(it) } ?: "No end time set", fontSize = 40.sp, fontWeight = FontWeight.Bold)
        }
    }
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Agenda", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            if (list.isEmpty()) Text("The organizer has not added rounds yet.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            list.forEach { r ->
                val ended = parse(r.endsAt)?.isBefore(now) == true
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(r.name, style = MaterialTheme.typography.bodyMedium, color = mutedColor())
                    Text(if (ended) "Done" else r.endsAt?.let { shortWhen(it) } ?: "No deadline", style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Announcements", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            val items = news.value.orEmpty().take(3)
            if (items.isEmpty()) Text("No announcements yet.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            items.forEach { a ->
                Text(a.title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                Text(a.body, style = MaterialTheme.typography.bodySmall, color = mutedColor(), maxLines = 3)
            }
        }
    }
    PillButton("Show check-in pass", { onTicket(regId, e.title) })
    PillOutlined("Open workspace", { onWorkspace(e.id, regId, e.title) })
}
