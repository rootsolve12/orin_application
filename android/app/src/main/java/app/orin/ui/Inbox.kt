package app.orin.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.NotificationsNone
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.PriorityHigh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.SupportAgent
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.AppNotification
import app.orin.data.OrinApi
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** The groups an inbox message can belong to. Kept as a pure function so it can be tested. */
internal enum class NoteGroup(val label: String, val icon: ImageVector) {
    Urgent("Urgent", Icons.Default.PriorityHigh),
    Events("Events", Icons.Default.Event),
    Payments("Payments", Icons.Default.Payments),
    Awards("Awards", Icons.Default.EmojiEvents),
    Team("Team", Icons.Default.Groups),
    Help("Help", Icons.Default.SupportAgent),
    Account("Account", Icons.Default.VerifiedUser),
}

internal fun noteGroup(type: String?, title: String): NoteGroup {
    val t = (type ?: "").lowercase()
    val h = title.lowercase()
    return when {
        "urgent" in t -> NoteGroup.Urgent
        "payment" in t || "refund" in t || "payment" in h -> NoteGroup.Payments
        "certificate" in t || "achievement" in t || "certificate" in h || "award" in h -> NoteGroup.Awards
        "team" in t || "mentor" in t -> NoteGroup.Team
        "support" in t -> NoteGroup.Help
        "role" in t || "college_admin" in t || "organizer" in t || "judge" in t || "suspend" in t -> NoteGroup.Account
        else -> NoteGroup.Events
    }
}

private fun dayLabel(iso: String): String = runCatching {
    val d = OffsetDateTime.parse(iso).atZoneSameInstant(ZoneId.systemDefault()).toLocalDate()
    val today = LocalDate.now()
    when (d) {
        today -> "Today"
        today.minusDays(1) -> "Yesterday"
        else -> d.format(DateTimeFormatter.ofPattern("d MMM yyyy"))
    }
}.getOrDefault("Earlier")

/**
 * One stream, so nothing is missed, with the groups as filters. Urgent broadcasts are pinned at the top
 * until read. Which kinds of message reach you at all is set under Settings → Notifications.
 */
@Composable
internal fun AlertsTab(api: OrinApi, onSettings: () -> Unit = {}) {
    var items by remember { mutableStateOf<List<AppNotification>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var group by remember { mutableStateOf<NoteGroup?>(null) }
    var unreadOnly by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) { try { items = api.notifications() } catch (e: Exception) { error = friendly(e) } }
    ScreenHeader("Inbox") {
        TextButton(onClick = { scope.launch { try { api.markAllRead(); items = api.notifications() } catch (e: Exception) { error = friendly(e) } } }) { Text("Mark all read") }
        IconButton(onClick = onSettings) { Icon(Icons.Default.Settings, "Notification settings") }
    }
    val all = items
    if (all != null) {
        val present = NoteGroup.entries.filter { g -> all.any { noteGroup(it.type, it.title) == g } }
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = group == null && !unreadOnly, onClick = { group = null; unreadOnly = false }, label = { Text("All") })
            FilterChip(selected = unreadOnly, onClick = { unreadOnly = !unreadOnly }, label = { Text("Unread ${all.count { it.readAt == null }}") })
            present.forEach { g ->
                val n = all.count { it.readAt == null && noteGroup(it.type, it.title) == g }
                FilterChip(selected = group == g, onClick = { group = if (group == g) null else g }, label = { Text(if (n > 0) "${g.label} $n" else g.label) })
            }
        }
    }
    val shown = all?.filter { (group == null || noteGroup(it.type, it.title) == group) && (!unreadOnly || it.readAt == null) }
    fun open(n: AppNotification) {
        if (n.readAt != null) return
        items = items?.map { if (it.id == n.id) it.copy(readAt = "now") else it }
        scope.launch { runCatching { api.markRead(n.id) } }
    }
    when {
        error != null -> Message(error!!)
        shown == null -> Loading()
        shown.isEmpty() -> EmptyState(Icons.Default.NotificationsNone, "You’re all caught up", "Updates about your events, rounds, payments and certificates show up here.")
        else -> {
            val urgent = shown.filter { it.readAt == null && noteGroup(it.type, it.title) == NoteGroup.Urgent }
            val rest = shown - urgent.toSet()
            LazyColumn(contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxSize()) {
                if (urgent.isNotEmpty()) {
                    items(urgent, key = { "u" + it.id }) { n ->
                        OrinCard(Modifier.fillMaxWidth().clickable { open(n) }) {
                            Row(Modifier.background(DangerBg.copy(alpha = 0.35f)).padding(14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                Icon(Icons.Default.Campaign, null, tint = DangerFg)
                                Column {
                                    Text("URGENT", style = MaterialTheme.typography.labelSmall, color = DangerFg, fontWeight = FontWeight.Bold)
                                    Text(n.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                    n.body?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor()) }
                                }
                            }
                        }
                    }
                }
                var lastDay = ""
                rest.forEach { n ->
                    val day = dayLabel(n.createdAt)
                    if (day != lastDay) { lastDay = day; item(key = "d$day") { Text(day, style = MaterialTheme.typography.labelLarge, color = mutedColor(), modifier = Modifier.padding(top = 4.dp)) } }
                    item(key = n.id) {
                        val unread = n.readAt == null
                        val g = noteGroup(n.type, n.title)
                        OrinCard(Modifier.fillMaxWidth().clickable(enabled = unread) { open(n) }) {
                            Row(Modifier.background(if (unread) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f) else Color.Transparent).padding(14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                Box(Modifier.size(36.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) { Icon(g.icon, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer) }
                                Column(Modifier.weight(1f)) {
                                    Text(n.title, style = MaterialTheme.typography.titleSmall, fontWeight = if (unread) FontWeight.Bold else FontWeight.Medium)
                                    n.body?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), modifier = Modifier.padding(top = 2.dp)) }
                                    Text("${g.label} · ${shortWhen(n.createdAt)}", style = MaterialTheme.typography.labelSmall, color = mutedColor(), modifier = Modifier.padding(top = 6.dp))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
