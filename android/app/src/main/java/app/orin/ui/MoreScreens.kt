package app.orin.ui

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.IconButton
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import app.orin.data.EventSummary
import app.orin.data.OrinApi
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private const val WEB_BASE = "https://orin.orinapp.workers.dev"

// Tab ids used by HomeScreen. Primary tabs live in the bottom bar; the rest open from More.
internal const val TAB_HOME = 8
internal const val TAB_EXPLORE = 0
internal const val TAB_TICKETS = 1
internal const val TAB_ALERTS = 2
internal const val TAB_WALLET = 3
internal const val TAB_SCAN = 4
internal const val TAB_JUDGE = 5
internal const val TAB_APPROVE = 6
internal const val TAB_CONNECT = 7
internal const val TAB_MORE = 9
internal const val TAB_SAVED = 10
internal const val TAB_SETTINGS = 11
internal const val TAB_CALENDAR = 12
internal const val TAB_PORTFOLIO = 13
internal const val TAB_PEOPLE = 14
internal const val TAB_ACHIEVEMENTS = 15
internal const val TAB_JOURNEY = 16
internal const val TAB_COMPARE = 17
internal const val TAB_ORGANIZER = 18
internal const val TAB_COLLEGE = 19
internal const val TAB_HELP = 20
const val TAB_STAFF_ORG = 21
const val TAB_STAFF_COLLEGE = 22
const val TAB_STAFF_ADMIN = 23
internal const val TAB_LIVE = 24

internal data class MoreItem(val tab: Int, val icon: ImageVector, val title: String, val subtitle: String)
internal data class MoreSection(val title: String, val items: List<MoreItem>)

/** The "More" screen: everything that does not fit in the bottom bar, grouped the way people think about it. */
@Composable
internal fun MoreTab(sections: List<MoreSection>, onOpen: (Int) -> Unit, onProfile: () -> Unit, onSignOut: () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
        ScreenHeader("More")
        sections.forEach { section ->
            Text(section.title.uppercase(), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = mutedColor(), modifier = Modifier.padding(start = 24.dp, top = 16.dp, bottom = 8.dp))
            OrinCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                section.items.forEachIndexed { i, item ->
                    if (i > 0) Box(Modifier.fillMaxWidth().padding(start = 72.dp).height(1.dp).background(MaterialTheme.colorScheme.outline))
                    MoreRow(item.icon, item.title, item.subtitle) { onOpen(item.tab) }
                }
            }
        }
        Text("ACCOUNT", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = mutedColor(), modifier = Modifier.padding(start = 24.dp, top = 16.dp, bottom = 8.dp))
        OrinCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
            MoreRow(Icons.Default.Settings, "Settings", "Appearance, notifications, your data") { onOpen(TAB_SETTINGS) }
            Box(Modifier.fillMaxWidth().padding(start = 72.dp).height(1.dp).background(MaterialTheme.colorScheme.outline))
            MoreRow(Icons.Default.Person, "Profile", "Your name, headline, bio and college", onClick = onProfile)
            Box(Modifier.fillMaxWidth().padding(start = 72.dp).height(1.dp).background(MaterialTheme.colorScheme.outline))
            MoreRow(Icons.AutoMirrored.Filled.Logout, "Sign out", "", danger = true, onClick = onSignOut)
        }
    }
}

@Composable
internal fun MoreRow(icon: ImageVector, title: String, subtitle: String, danger: Boolean = false, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(40.dp).background(if (danger) DangerBg else MaterialTheme.colorScheme.primaryContainer, CircleShape),
            contentAlignment = Alignment.Center,
        ) { Icon(icon, null, Modifier.size(20.dp), tint = if (danger) DangerFg else MaterialTheme.colorScheme.onPrimaryContainer) }
        Column(Modifier.weight(1f).padding(start = 16.dp)) {
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, color = if (danger) DangerFg else MaterialTheme.colorScheme.onSurface)
            if (subtitle.isNotBlank()) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = mutedColor(), maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (!danger) Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = mutedColor())
    }
}

/** Saved events and recently viewed events, one screen with two lists. */
@Composable
internal fun SavedTab(api: OrinApi, onEvent: (String) -> Unit) {
    var mode by remember { mutableIntStateOf(0) }
    var saved by remember { mutableStateOf<List<EventSummary>?>(null) }
    var recent by remember { mutableStateOf<List<EventSummary>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) {
        try {
            coroutineScope {
                launch { saved = api.eventsByIds(api.watchlistIds()) }
                launch { recent = api.eventsByIds(api.recentIds()) }
            }
        } catch (e: Exception) { error = friendly(e) }
    }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Saved", "Events you are keeping an eye on")
        Row(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = mode == 0, onClick = { mode = 0 }, label = { Text("Saved${saved?.let { " (${it.size})" } ?: ""}") })
            FilterChip(selected = mode == 1, onClick = { mode = 1 }, label = { Text("Recently viewed${recent?.let { " (${it.size})" } ?: ""}") })
            FilterChip(selected = mode == 2, onClick = { mode = 2 }, label = { Text("Lists") })
        }
        if (mode == 2) { SavedListsSection(api, onEvent); return@Column }
        val list = if (mode == 0) saved else recent
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            list.isEmpty() -> EmptyState(
                if (mode == 0) Icons.Default.Bookmark else Icons.Default.History,
                if (mode == 0) "Nothing saved yet" else "Nothing viewed yet",
                if (mode == 0) "Tap the bookmark on an event to keep it here." else "Events you open show up here.",
            )
            else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                items(list, key = { it.id }) { e -> EventListCard(e) { onEvent(e.id) } }
            }
        }
    }
}

private data class CalEntry(val eventId: String, val title: String, val start: OffsetDateTime, val tag: String)

private fun icsText(entries: List<CalEntry>): String {
    val stamp = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(java.time.ZoneOffset.UTC)
    fun esc(t: String) = t.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", " ")
    val out = StringBuilder("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Orin//Calendar//EN\r\n")
    entries.forEach {
        out.append("BEGIN:VEVENT\r\nUID:${it.eventId}@orin\r\nDTSTAMP:${stamp.format(java.time.Instant.now())}\r\n")
        out.append("DTSTART:${stamp.format(it.start.toInstant())}\r\nSUMMARY:${esc(it.title)}\r\nEND:VEVENT\r\n")
    }
    return out.append("END:VCALENDAR\r\n").toString()
}

/** A month grid with a dot on every day you have something, the day's events below it, and an export to any calendar app. */
@Composable
internal fun CalendarTab(api: OrinApi, onEvent: (String) -> Unit) {
    var entries by remember { mutableStateOf<List<CalEntry>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var month by remember { mutableStateOf(java.time.YearMonth.now()) }
    var picked by remember { mutableStateOf<LocalDate?>(null) }
    val context = LocalContext.current
    LaunchedEffect(Unit) {
        try {
            val regs = api.myRegistrations().filter { it.status != "cancelled" && it.status != "rejected" }
            val savedEvents = api.eventsByIds(api.watchlistIds())
            val regIds = regs.map { it.eventId }.toSet()
            entries = (regs.mapNotNull { r ->
                val start = r.events?.startsAt?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() } ?: return@mapNotNull null
                CalEntry(r.eventId, r.events?.title ?: "Event", start, "Registered")
            } + savedEvents.filter { it.id !in regIds }.mapNotNull { e ->
                val start = e.startsAt?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() } ?: return@mapNotNull null
                CalEntry(e.id, e.title, start, "Saved")
            }).sortedBy { it.start }
        } catch (e: Exception) { error = friendly(e) }
    }
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/calendar")) { uri: Uri? ->
        val list = entries
        if (uri != null && list != null) {
            runCatching { context.contentResolver.openOutputStream(uri)?.use { it.write(icsText(list.filter { it.tag == "Registered" }.ifEmpty { list }).toByteArray()) } }
                .onSuccess { Toast.makeText(context, "Calendar file saved. Open it to add the events.", Toast.LENGTH_LONG).show() }
                .onFailure { Toast.makeText(context, "Could not save the file.", Toast.LENGTH_LONG).show() }
        }
    }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { ScreenHeader("Calendar", "Your registered and saved events") }
            if (!entries.isNullOrEmpty()) TextButton(onClick = { export.launch("orin-events.ics") }) { Text("Export") }
        }
        val list = entries
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            else -> {
                val zone = ZoneId.systemDefault()
                val byDay = list.groupBy { it.start.atZoneSameInstant(zone).toLocalDate() }
                val today = LocalDate.now()
                val shown = if (picked != null) byDay[picked].orEmpty() else list.filter { java.time.YearMonth.from(it.start.atZoneSameInstant(zone)) == month }
                LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item {
                        OrinCard(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(12.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(onClick = { month = month.minusMonths(1); picked = null }) { Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, "Previous month") }
                                    Text(month.format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.getDefault())), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                                    IconButton(onClick = { month = month.plusMonths(1); picked = null }) { Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, "Next month") }
                                }
                                Row(Modifier.fillMaxWidth()) {
                                    java.time.DayOfWeek.values().forEach { d ->
                                        Text(d.getDisplayName(java.time.format.TextStyle.NARROW, Locale.getDefault()), Modifier.weight(1f), textAlign = androidx.compose.ui.text.style.TextAlign.Center, style = MaterialTheme.typography.labelSmall, color = mutedColor())
                                    }
                                }
                                val lead = month.atDay(1).dayOfWeek.value - 1
                                val cells = lead + month.lengthOfMonth()
                                for (row in 0 until (cells + 6) / 7) {
                                    Row(Modifier.fillMaxWidth().padding(top = 4.dp)) {
                                        for (col in 0 until 7) {
                                            val dayNo = row * 7 + col - lead + 1
                                            Box(Modifier.weight(1f).height(40.dp), contentAlignment = Alignment.Center) {
                                                if (dayNo in 1..month.lengthOfMonth()) {
                                                    val date = month.atDay(dayNo)
                                                    val has = byDay.containsKey(date)
                                                    val on = picked == date
                                                    Column(
                                                        Modifier.size(38.dp)
                                                            .background(if (on) MaterialTheme.colorScheme.primary else androidx.compose.ui.graphics.Color.Transparent, CircleShape)
                                                            .clickable { picked = if (on) null else date },
                                                        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
                                                    ) {
                                                        Text("$dayNo", style = MaterialTheme.typography.bodyMedium, fontWeight = if (date == today) FontWeight.Bold else FontWeight.Normal, color = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface)
                                                        if (has) Box(Modifier.size(5.dp).background(if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.primary, CircleShape))
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (shown.isEmpty()) item {
                        Text(if (picked != null) "Nothing on this day." else if (list.isEmpty()) "Register for or save an event and its date shows up here." else "Nothing this month.", color = mutedColor(), modifier = Modifier.padding(top = 8.dp))
                    }
                    items(shown, key = { "${it.eventId}-${it.tag}" }) { e ->
                        OrinCard(Modifier.fillMaxWidth().clickable { onEvent(e.eventId) }) {
                            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(e.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    IconText(Icons.Default.CalendarMonth, e.start.atZoneSameInstant(zone).format(DateTimeFormatter.ofPattern("EEE d MMM, h:mm a", Locale.getDefault())))
                                }
                                if (e.tag == "Registered") Chip("Registered", SuccessBg, SuccessFg) else Chip("Saved", NeutralBg, NeutralFg)
                            }
                        }
                    }
                }
            }
        }
    }
}

private val NOTIFICATION_ROWS = listOf(
    "registration" to "Registration approved, waitlisted or not approved",
    "round_opened" to "A round opened",
    "deadline" to "Deadline in 24 hours",
    "results" to "Round results published",
    "certificates" to "Certificate issued",
    "team" to "Someone joined my team",
)

@Composable
internal fun SettingsTab(api: OrinApi, onSignOut: () -> Unit, onLegal: () -> Unit = {}) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val theme = LocalThemeController.current
    var muted by remember { mutableStateOf<List<String>?>(null) }
    var confirmDelete by remember { mutableStateOf(false) }
    var typed by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { muted = runCatching { api.mutedCategories() }.getOrDefault(emptyList()) }

    val saveFile = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            try {
                val text = api.exportMyData()
                context.contentResolver.openOutputStream(uri)?.use { it.write(text.toByteArray()) }
                Toast.makeText(context, "Your data was saved.", Toast.LENGTH_LONG).show()
            } catch (e: Exception) { Toast.makeText(context, friendly(e), Toast.LENGTH_LONG).show() }
        }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
        ScreenHeader("Settings")

        SectionLabel("Appearance")
        OrinCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Theme", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("system" to "System", "light" to "Light", "dark" to "Dark").forEach { (key, label) ->
                        FilterChip(selected = theme.mode == key, onClick = { theme.set(key) }, label = { Text(label) })
                    }
                }
            }
        }

        SectionLabel("Notifications")
        OrinCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
            val current = muted
            if (current == null) {
                Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            } else {
                NOTIFICATION_ROWS.forEachIndexed { i, (key, label) ->
                    if (i > 0) Box(Modifier.fillMaxWidth().padding(horizontal = 16.dp).height(1.dp).background(MaterialTheme.colorScheme.outline))
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f).padding(end = 12.dp))
                        Switch(checked = key !in current, onCheckedChange = { on ->
                            val before = current
                            val next = if (on) current - key else current + key
                            muted = next
                            scope.launch {
                                try { api.setMuted(next) } catch (e: Exception) {
                                    muted = before
                                    Toast.makeText(context, friendly(e), Toast.LENGTH_LONG).show()
                                }
                            }
                        })
                    }
                }
                Box(Modifier.fillMaxWidth().padding(horizontal = 16.dp).height(1.dp).background(MaterialTheme.colorScheme.outline))
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Account and safety messages · always on", style = MaterialTheme.typography.bodyMedium, color = mutedColor(), modifier = Modifier.weight(1f).padding(end = 12.dp))
                    Switch(checked = true, onCheckedChange = null, enabled = false)
                }
            }
        }

        SectionLabel("Privacy and data")
        OrinCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Download everything Orin holds about you as a file you can keep.", style = MaterialTheme.typography.bodyMedium, color = mutedColor())
                OutlinedButton(onClick = { saveFile.launch("orin-my-data.json") }, modifier = Modifier.fillMaxWidth()) { Text("Download my data") }
                Box(Modifier.fillMaxWidth().height(1.dp).background(MaterialTheme.colorScheme.outline))
                Text("Deleting your account removes your profile and registrations. Content others rely on, such as team posts, stays but shows as “Deleted user”. This cannot be undone.", style = MaterialTheme.typography.bodyMedium, color = mutedColor())
                OutlinedButton(
                    onClick = { typed = ""; confirmDelete = true },
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = DangerFg),
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Delete my account") }
            }
        }

        SectionLabel("About")
        OrinCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
            Column {
                Row(
                    Modifier.fillMaxWidth().clickable(onClick = onLegal).padding(horizontal = 16.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Terms, privacy and trust", style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
                    Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = mutedColor())
                }
                Text("Orin ${app.orin.BuildConfig.VERSION_NAME}", style = MaterialTheme.typography.labelMedium, color = mutedColor(), modifier = Modifier.padding(16.dp))
            }
        }
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { if (!busy) confirmDelete = false },
            title = { Text("Delete your account?") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("This permanently removes your account. Type DELETE to confirm.")
                    OutlinedTextField(value = typed, onValueChange = { typed = it }, singleLine = true, placeholder = { Text("DELETE") })
                }
            },
            confirmButton = {
                TextButton(
                    enabled = typed.trim() == "DELETE" && !busy,
                    onClick = {
                        busy = true
                        scope.launch {
                            try {
                                api.deleteMyAccount()
                                confirmDelete = false
                                onSignOut()
                            } catch (e: Exception) {
                                Toast.makeText(context, friendly(e), Toast.LENGTH_LONG).show()
                            }
                            busy = false
                        }
                    },
                ) { Text("Delete", color = DangerFg) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }, enabled = !busy) { Text("Cancel") } },
        )
    }
}

@Composable
private fun SectionLabel(text: String) {
    Text(text.uppercase(), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = mutedColor(), modifier = Modifier.padding(start = 24.dp, top = 20.dp, bottom = 8.dp))
}
