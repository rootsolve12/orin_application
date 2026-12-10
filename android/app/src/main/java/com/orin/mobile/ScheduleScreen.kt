package com.orin.mobile

import android.content.ActivityNotFoundException
import android.content.Intent
import android.provider.CalendarContract
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

internal data class ScheduleEntry(
    val event: Event,
    val label: String,
    val date: LocalDate,
    val timeMs: Long?,
)

internal fun scheduleEntries(
    events: List<Event>,
    registeredIds: Set<String>,
    savedIds: Set<String>,
    zone: ZoneId,
): List<ScheduleEntry> = events
    .filter { it.id in registeredIds || it.id in savedIds }
    .flatMap { event ->
        buildList {
            val start = if (event.date.length == 10 && Regex("\\d{2}:\\d{2}(:\\d{2})?").matches(event.startTime)) {
                "${event.date}T${event.startTime}"
            } else event.date
            add("Event date" to start)
            if (event.id !in registeredIds) add("Registration deadline" to event.registrationDeadline)
            if (event.rounds.none { it.isSubmissionRound && it.deadline.isNotBlank() }) {
                add("Submission deadline" to event.submissionDeadline)
            }
            for (round in event.rounds) {
                add("${round.name} opens" to round.startDate)
                add("${round.name} deadline" to round.deadline)
            }
        }.mapNotNull { (label, raw) ->
            val date = runCatching { LocalDate.parse(raw.trim()) }.getOrNull()
            if (date != null) {
                ScheduleEntry(event, label, date, null)
            } else {
                val millis = runCatching { Instant.parse(raw.trim()).toEpochMilli() }
                    .recoverCatching { LocalDateTime.parse(raw.trim()).atZone(zone).toInstant().toEpochMilli() }
                    .getOrNull() ?: return@mapNotNull null
                ScheduleEntry(event, label, Instant.ofEpochMilli(millis).atZone(zone).toLocalDate(), millis)
            }
        }
    }
    .distinct()
    .sortedWith(compareBy({ it.date }, { it.timeMs }, { it.event.title }, { it.label }))

@Composable
internal fun ScheduleAgenda(
    db: FirebaseFirestore,
    events: List<Event>,
    registeredIds: Set<String>,
    savedIds: Set<String>,
    onOpenEvent: (Event) -> Unit,
) {
    val context = LocalContext.current
    val zone = ZoneId.systemDefault()
    val today = LocalDate.now(zone)
    val trackedIds = remember(events, registeredIds, savedIds) {
        events.map { it.id }.toSet().intersect(registeredIds + savedIds)
    }
    val roundData by produceState(emptyMap<String, List<EventRound>>(), db, trackedIds) {
        val repository = EventsRepository(db)
        value = coroutineScope {
            trackedIds.map { id ->
                async { id to normalizeRounds(null, repository.fetchEventRounds(id)) }
            }.awaitAll().toMap()
        }
    }
    val entries = remember(events, registeredIds, savedIds, zone, roundData) {
        val withRounds = events.map { event ->
            val rounds = roundData[event.id].orEmpty()
            if (rounds.isEmpty()) event else event.copy(rounds = rounds)
        }
        scheduleEntries(withRounds, registeredIds, savedIds, zone)
    }
    var past by rememberSaveable { mutableStateOf(false) }
    var calendarError by remember { mutableStateOf(false) }
    val visible = if (past) entries.filter { it.date < today }.asReversed() else entries.filter { it.date >= today }
    val dayFormat = DateTimeFormatter.ofLocalizedDate(FormatStyle.FULL)
    val timeFormat = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = !past, onClick = { past = false }, label = { Text("Upcoming") })
            FilterChip(selected = past, onClick = { past = true }, label = { Text("Past") })
        }
        if (calendarError) {
            Text("No calendar app could open this entry.", color = MaterialTheme.colorScheme.error)
        }
        if (visible.isEmpty()) {
            OrinEmptyCard(
                if (past) "No past dates" else "No upcoming dates",
                "Dates from events you save or join will appear here.",
            )
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                visible.groupBy { it.date }.forEach { (day, dayEntries) ->
                    item(key = day.toString()) {
                        Text(day.format(dayFormat), color = MaterialTheme.colorScheme.primary,
                            style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(top = 8.dp))
                    }
                    items(dayEntries) { entry ->
                        Card(
                            onClick = { onOpenEvent(entry.event) },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        ) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(entry.event.title, style = MaterialTheme.typography.titleMedium)
                                val time = entry.timeMs?.let {
                                    Instant.ofEpochMilli(it).atZone(zone).format(timeFormat)
                                }
                                Text(listOfNotNull(entry.label, time).joinToString(" · "),
                                    style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                TextButton(onClick = {
                                    val start = entry.timeMs ?: day.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
                                    val duration = if (entry.timeMs == null) 86_400_000L else 30 * 60_000L
                                    val intent = Intent(Intent.ACTION_INSERT, CalendarContract.Events.CONTENT_URI)
                                        .putExtra(CalendarContract.Events.TITLE, "${entry.event.title} · ${entry.label}")
                                        .putExtra(CalendarContract.Events.EVENT_LOCATION, entry.event.location)
                                        .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start)
                                        .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, start + duration)
                                        .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, entry.timeMs == null)
                                    try {
                                        context.startActivity(intent)
                                        calendarError = false
                                    } catch (_: ActivityNotFoundException) {
                                        calendarError = true
                                    }
                                }) { Text("Add to calendar") }
                            }
                        }
                    }
                }
            }
        }
    }
}
