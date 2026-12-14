package app.orin.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.EventSummary
import app.orin.data.OrinApi

internal val EVENT_CATEGORIES = listOf("Hackathon", "Competition", "Coding", "Fest", "Workshop", "Seminar", "Cultural", "Sports", "Other")

/** What the person asked the radar to show. Empty or null means "anything". */
internal data class Radar(val categories: Set<String> = emptySet(), val mode: String? = null, val freeOnly: Boolean = false, val mySkills: Boolean = false) {
    val count get() = categories.size + (if (mode != null) 1 else 0) + (if (freeOnly) 1 else 0) + (if (mySkills) 1 else 0)
}

internal fun applyRadar(events: List<EventSummary>, r: Radar, skills: Set<String>): List<EventSummary> {
    val mine = skills.map { it.trim().lowercase() }.toSet()
    return events.filter { e ->
        (r.categories.isEmpty() || e.category in r.categories) &&
            (r.mode == null || e.mode == r.mode) &&
            (!r.freeOnly || (e.feeAmount ?: 0.0) <= 0.0) &&
            (!r.mySkills || e.skills.any { it.trim().lowercase() in mine })
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ExploreTab(api: OrinApi, onEvent: (String) -> Unit) {
    var search by remember { mutableStateOf("") }
    var events by remember { mutableStateOf<List<EventSummary>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var radar by remember { mutableStateOf(Radar()) }
    var tuning by remember { mutableStateOf(false) }
    var skills by remember { mutableStateOf<Set<String>>(emptySet()) }
    LaunchedEffect(search) {
        error = null
        // A short pause, so a search runs once the typing stops rather than on every letter.
        if (search.isNotBlank()) kotlinx.coroutines.delay(300)
        try { events = api.events(search) } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { error = friendly(e) }
    }
    LaunchedEffect(Unit) { skills = runCatching { api.passport().map { it.skill }.toSet() }.getOrDefault(emptySet()) }
    ScreenHeader("Explore", "Find events at your college and beyond")
    Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 8.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(
            value = search, onValueChange = { search = it }, singleLine = true, placeholder = { Text("Search events") },
            leadingIcon = { Icon(Icons.Default.Search, null) },
            trailingIcon = { if (search.isNotEmpty()) IconButton(onClick = { search = "" }) { Icon(Icons.Default.Close, "Clear search") } },
            shape = RoundedCornerShape(16.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = MaterialTheme.colorScheme.surface,
                unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                unfocusedBorderColor = MaterialTheme.colorScheme.outline,
            ),
            modifier = Modifier.weight(1f),
        )
        IconButton(onClick = { tuning = true }) {
            BadgedBox(badge = { if (radar.count > 0) Badge { Text("${radar.count}") } }) { Icon(Icons.Default.Tune, "Tune your radar") }
        }
    }
    val list = events?.let { applyRadar(it, radar, skills) }
    when {
        error != null -> Message(error!!)
        list == null -> Loading()
        list.isEmpty() && radar.count > 0 -> EmptyState(Icons.Default.Tune, "Nothing matches your radar", "Loosen a filter to see more events.", "Clear filters") { radar = Radar() }
        list.isEmpty() -> EmptyState(Icons.Default.Search, "No events found", if (search.isBlank()) "Nothing is open for registration yet. Check back soon." else "Nothing matches “$search”. Try a different word.")
        else -> LazyColumn(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (search.isNotBlank() || radar.count > 0) item { Text("${list.size} ${if (list.size == 1) "event" else "events"}", style = MaterialTheme.typography.labelLarge, color = mutedColor()) }
            // Upcoming events first; events that have already ended sink to the bottom.
            items(list.sortedBy { isPast(it.endsAt ?: it.startsAt) }, key = { it.id }) { e -> EventListCard(e) { onEvent(e.id) } }
        }
    }
    if (tuning) RadarSheet(radar, skills.isNotEmpty(), onApply = { radar = it; tuning = false }, onClose = { tuning = false })
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RadarSheet(start: Radar, hasSkills: Boolean, onApply: (Radar) -> Unit, onClose: () -> Unit) {
    var r by remember { mutableStateOf(start) }
    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Tune your radar", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
            Text("Category", style = MaterialTheme.typography.labelLarge)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                EVENT_CATEGORIES.forEach { c -> FilterChip(selected = c in r.categories, onClick = { r = r.copy(categories = if (c in r.categories) r.categories - c else r.categories + c) }, label = { Text(c) }) }
            }
            Text("Mode", style = MaterialTheme.typography.labelLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(null to "Any", "online" to "Online", "offline" to "In person", "hybrid" to "Hybrid").forEach { (k, l) -> FilterChip(selected = r.mode == k, onClick = { r = r.copy(mode = k) }, label = { Text(l) }) }
            }
            Toggle("Free only", "Hide events with an entry fee", r.freeOnly) { r = r.copy(freeOnly = it) }
            Toggle("Match my skills", if (hasSkills) "Only events that build skills on your passport" else "Earn a skill at an event first, then this can match it", r.mySkills, hasSkills) { r = r.copy(mySkills = it) }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedButton(onClick = { r = Radar() }, modifier = Modifier.weight(1f)) { Text("Clear") }
                Button(onClick = { onApply(r) }, modifier = Modifier.weight(1f)) { Text("Show events") }
            }
        }
    }
}

@Composable
internal fun Toggle(title: String, body: String, on: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(body, style = MaterialTheme.typography.bodySmall, color = mutedColor())
        }
        Switch(checked = on, onCheckedChange = onChange, enabled = enabled)
    }
}
