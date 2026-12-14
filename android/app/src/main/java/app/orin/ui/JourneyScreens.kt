package app.orin.ui

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.CompareArrows
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Route
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import app.orin.data.CompareEvent
import app.orin.data.JourneyBucket
import app.orin.data.JourneyReg
import app.orin.data.LeaderRow
import app.orin.data.OrinApi
import app.orin.data.RoundSummary
import app.orin.data.compareRows
import app.orin.data.journeyBucket
import app.orin.data.regStatusLabel
import app.orin.data.scheduleClash

/** My events grouped the way a person thinks about them: running, coming up, done, or called off. */
@Composable
internal fun JourneyTab(api: OrinApi, onEvent: (String) -> Unit, onWorkspace: (String, String, String) -> Unit, onTicket: (String, String) -> Unit, onFind: () -> Unit) {
    var regs by remember { mutableStateOf<List<JourneyReg>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var bucket by remember { mutableStateOf(JourneyBucket.Active) }
    var results by remember { mutableStateOf<Pair<String, String>?>(null) }
    LaunchedEffect(Unit) {
        try { regs = api.journey() } catch (e: Exception) { error = friendly(e) }
    }
    androidx.activity.compose.BackHandler(enabled = results != null) { results = null }
    val open = results
    if (open != null) {
        ResultsScreen(api, open.first, open.second, onBack = { results = null })
        return
    }
    val list = regs
    val grouped = list?.groupBy { journeyBucket(it.status, it.events) } ?: emptyMap()
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            JourneyBucket.entries.forEach { b ->
                FilterChip(selected = bucket == b, onClick = { bucket = b }, label = { Text("${b.label}${list?.let { " (${grouped[b]?.size ?: 0})" } ?: ""}") })
            }
        }
        val rows = grouped[bucket].orEmpty()
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            rows.isEmpty() -> EmptyState(
                Icons.Default.Route,
                when (bucket) {
                    JourneyBucket.Active -> "Nothing running right now"
                    JourneyBucket.Upcoming -> "No upcoming events"
                    JourneyBucket.Completed -> "No finished events yet"
                    JourneyBucket.Cancelled -> "Nothing withdrawn or declined"
                },
                if (bucket == JourneyBucket.Upcoming) "Find one and register. It shows up here with its deadlines." else "Events show up here as they move along.",
                if (bucket == JourneyBucket.Upcoming) "Find events" else null,
                onFind,
            )
            else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (bucket == JourneyBucket.Active) item(key = "week") { WeekCards(api, list.map { it.createdAt }) }
                items(rows, key = { it.id }) { r ->
                    JourneyCard(
                        r, bucket,
                        onOpen = { onEvent(r.eventId) },
                        onResults = { results = r.eventId to (r.events?.title ?: "Event") },
                        onWorkspace = { onWorkspace(r.eventId, r.id, r.events?.title ?: "Event") },
                        onTicket = { onTicket(r.id, r.events?.title ?: "Event") },
                    )
                }
            }
        }
    }
}

@Composable
private fun JourneyCard(r: JourneyReg, bucket: JourneyBucket, onOpen: () -> Unit, onResults: () -> Unit, onWorkspace: () -> Unit, onTicket: () -> Unit) {
    val (bg, fg) = when (r.status) {
        "approved" -> SuccessBg to SuccessFg
        "pending", "waitlisted" -> WarningBg to WarningFg
        "rejected" -> DangerBg to DangerFg
        else -> NeutralBg to NeutralFg
    }
    OrinCard(Modifier.fillMaxWidth().clickable(onClick = onOpen)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                Text(r.events?.title ?: "Event", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                Chip(regStatusLabel(r.status), bg, fg)
            }
            r.events?.startsAt?.let { Text(shortWhen(it), style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(if (r.teamId == null) "Solo" else "Team entry", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                when (r.paymentStatus) {
                    "paid" -> Chip("Paid", SuccessBg, SuccessFg)
                    "awaiting" -> if (r.status != "rejected" && r.status != "cancelled") Chip("Payment due", WarningBg, WarningFg)
                    "refunded" -> Chip("Refunded", NeutralBg, NeutralFg)
                }
            }
            when {
                bucket == JourneyBucket.Completed && r.status == "approved" ->
                    OutlinedButton(onClick = onResults) {
                        Icon(Icons.Default.EmojiEvents, null, Modifier.size(18.dp))
                        Text("Results", modifier = Modifier.padding(start = 8.dp))
                    }
                r.status == "approved" && (bucket == JourneyBucket.Active || bucket == JourneyBucket.Upcoming) ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = onWorkspace, modifier = Modifier.weight(1f)) { Text("Workspace", maxLines = 1) }
                        if (r.checkedInAt == null) FilledTonalButton(onClick = onTicket, modifier = Modifier.weight(1f)) { Text("Check-in QR", maxLines = 1) }
                    }
                else -> FilledTonalButton(onClick = onOpen) { Text("View event") }
            }
        }
    }
}

/** The final leaderboard for a finished event, with my own place on top. */
@Composable
internal fun ResultsScreen(api: OrinApi, eventId: String, title: String, onBack: () -> Unit) {
    var rows by remember { mutableStateOf<List<LeaderRow>?>(null) }
    var rounds by remember { mutableStateOf<List<RoundSummary>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var tab by remember { mutableStateOf(0) }
    val ctx = LocalContext.current
    LaunchedEffect(eventId) {
        try {
            rounds = api.rounds(eventId)
            rows = api.leaderboard(eventId)
        } catch (e: Exception) { error = friendly(e) }
    }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.padding(start = 4.dp, top = 8.dp, end = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
            Column(Modifier.weight(1f)) {
                Text("Results", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text(title, style = MaterialTheme.typography.bodySmall, color = mutedColor())
            }
        }
        Row(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = tab == 0, onClick = { tab = 0 }, label = { Text("Leaderboard") })
            FilterChip(selected = tab == 1, onClick = { tab = 1 }, label = { Text("Your result") })
        }
        val list = rows
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            tab == 1 -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val mine = list?.firstOrNull { it.isMine }
                if (mine != null && list != null) Column(
                    Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(20.dp)).padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text("YOUR RESULT", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
                    Text("#${mine.rank} of ${list.size}", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
                    Text("Final score ${"%.1f".format(mine.total)}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
                    Button(onClick = {
                        val text = "I finished #${mine.rank} of ${list.size} at $title on Orin."
                        ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, text) }, "Share result"))
                    }) { Icon(Icons.Default.Share, null, Modifier.size(18.dp)); Text("Share", modifier = Modifier.padding(start = 8.dp)) }
                } else if (list != null) Text("You are not on this leaderboard.", color = mutedColor())
                Text("Judges' feedback", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                FeedbackPanel(api, eventId)
                Text("Certificates for this event appear under Profile, then Certificates, once the organizer issues them.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            }
            list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            list.isEmpty() -> EmptyState(Icons.Default.EmojiEvents, "Results aren’t out yet", "The leaderboard appears once the organizers mark this event completed.")
            else -> {
                LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(list, key = { it.entrant }) { r ->
                        OrinCard(Modifier.fillMaxWidth()) {
                            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text("#${r.rank}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.padding(end = 14.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(r.label + if (r.isMine) " (you)" else "", style = MaterialTheme.typography.bodyLarge, fontWeight = if (r.isMine) FontWeight.Bold else FontWeight.Normal)
                                    val parts = rounds.mapNotNull { rd -> r.roundScores[rd.id]?.let { "${rd.name} ${"%.1f".format(it)}" } }
                                    if (parts.isNotEmpty()) Text(parts.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                                }
                                Text("%.1f".format(r.total), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Pick two to four saved events and see their differences stacked, row by row. */
@Composable
internal fun CompareTab(api: OrinApi, onEvent: (String) -> Unit, only: List<String>? = null) {
    var saved by remember { mutableStateOf<List<app.orin.data.EventSummary>?>(null) }
    var picked by remember { mutableStateOf<List<String>>(emptyList()) }
    var shown by remember { mutableStateOf<List<CompareEvent>?>(null) }
    var mine by remember { mutableStateOf<List<CompareEvent>>(emptyList()) }
    var registered by remember { mutableStateOf<Set<String>>(emptySet()) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) {
        try { saved = api.eventsByIds(only ?: api.watchlistIds()) } catch (e: Exception) { error = friendly(e) }
    }
    androidx.activity.compose.BackHandler(enabled = shown != null) { shown = null }
    val result = shown
    if (result != null) {
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.padding(start = 4.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { shown = null }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                Text("Compare", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            }
            Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                result.forEach { e ->
                    OrinCard(Modifier.fillMaxWidth().clickable { onEvent(e.id) }) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(e.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            val clash = scheduleClash(e, mine)
                            if (clash != null) Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Warning, null, Modifier.size(16.dp), tint = WarningFg)
                                Text("Clashes with ${clash.title}", style = MaterialTheme.typography.bodySmall, color = WarningFg, modifier = Modifier.padding(start = 6.dp))
                            } else Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.CheckCircle, null, Modifier.size(16.dp), tint = SuccessFg)
                                Text("No schedule clash", style = MaterialTheme.typography.bodySmall, color = SuccessFg, modifier = Modifier.padding(start = 6.dp))
                            }
                            if (e.id in registered) Chip("Registered", SuccessBg, SuccessFg)
                        }
                    }
                }
                compareRows(result).forEach { row ->
                    OrinCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(row.label, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                if (row.differs) Chip("Differs", WarningBg, WarningFg)
                            }
                            result.forEachIndexed { i, e ->
                                Row {
                                    Text(e.title, style = MaterialTheme.typography.bodySmall, color = mutedColor(), maxLines = 1, modifier = Modifier.weight(0.4f))
                                    Text(row.values[i], style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(0.6f))
                                }
                            }
                        }
                    }
                }
            }
        }
        return
    }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Compare", if (only != null) "Pick two to four from this list" else "Pick two to four saved events")
        val list = saved
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            list.size < 2 -> EmptyState(Icons.Default.CompareArrows, "Save at least two events", "Tap the bookmark on events you like, then come back to compare them.")
            else -> {
                var loading by remember { mutableStateOf(false) }
                LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(list, key = { it.id }) { e ->
                        val on = e.id in picked
                        OrinCard(
                            Modifier.fillMaxWidth().clickable {
                                picked = if (on) picked - e.id else if (picked.size < 4) picked + e.id else picked
                            },
                        ) {
                            Row(Modifier.padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(checked = on, onCheckedChange = null, modifier = Modifier.padding(8.dp))
                                Column(Modifier.weight(1f).padding(end = 8.dp)) {
                                    Text(e.title, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
                                    e.startsAt?.let { Text(shortWhen(it), style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                                }
                            }
                        }
                    }
                }
                val scope = androidx.compose.runtime.rememberCoroutineScope()
                Button(
                    enabled = picked.size >= 2 && !loading,
                    onClick = {
                        loading = true
                        scope.launch {
                            try {
                                val regs = api.myRegistrations()
                                registered = regs.map { it.eventId }.toSet()
                                val all = api.compareEvents((picked + regs.map { it.eventId }).distinct())
                                mine = all.filter { it.id in registered }
                                shown = all.filter { it.id in picked }.sortedBy { picked.indexOf(it.id) }
                            } catch (e: Exception) { error = friendly(e) }
                            loading = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth().padding(16.dp),
                ) { Text(if (picked.size < 2) "Choose at least 2" else "Compare ${picked.size} events") }
            }
        }
    }
}
