package app.orin.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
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
import app.orin.data.StaffApi
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull

private fun JsonObject.num(key: String): Double? = (this[key] as? JsonPrimitive)?.doubleOrNull
private fun JsonObject.list(key: String): List<JsonObject> = (this[key] as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()
private fun fmt(d: Double?) = d?.let { if (it % 1.0 == 0.0) it.toInt().toString() else "%.1f".format(it) } ?: "—"

/** What the judges said about me in each round, blind: scores per criterion, my rank, and any comments. */
@Composable
internal fun FeedbackPanel(api: OrinApi, eventId: String) {
    val staff = remember { StaffApi(api) }
    val data = load(eventId) {
        val reg = api.myRegistrations().firstOrNull { it.eventId == eventId } ?: return@load emptyList<JsonObject>()
        staff.rpcRows("my_feedback", "p_registration" to reg.id)
    }
    val rows = data.value
    when {
        rows == null -> Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) { if (data.error != null) Text(data.error, color = MaterialTheme.colorScheme.error) else CircularProgressIndicator() }
        rows.isEmpty() -> Text("No feedback yet. Scores and comments show up here after a round is judged and the organizer publishes it.", style = MaterialTheme.typography.bodyMedium, color = mutedColor())
        else -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            rows.forEach { r ->
                OrinCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(r.s("round_name").orEmpty(), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                            r.s("outcome")?.takeIf { it != "pending" }?.let { StatusChip(it) }
                        }
                        val avg = r.num("average")
                        if (avg != null) Text("Average ${fmt(avg)} of ${fmt(r.num("max"))} from ${r.n("judges")} judge${if (r.n("judges") == 1) "" else "s"}", style = MaterialTheme.typography.bodyMedium)
                        if (r.n("rank") > 0) Text("Rank ${r.n("rank")} of ${r.n("of")}", style = MaterialTheme.typography.bodyMedium, color = mutedColor())
                        r.list("criteria").forEach { c ->
                            val a = c.num("average"); val m = c.num("max") ?: 0.0
                            Column {
                                Row { Text(c.s("name").orEmpty(), Modifier.weight(1f), style = MaterialTheme.typography.bodySmall); Text("${fmt(a)} / ${fmt(m)}", style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                                LinearProgressIndicator(progress = { if (a != null && m > 0) (a / m).toFloat().coerceIn(0f, 1f) else 0f }, Modifier.fillMaxWidth().padding(top = 2.dp))
                            }
                        }
                        r.list("comments").forEach { c ->
                            Column(Modifier.padding(top = 4.dp)) {
                                Text(c.s("label").orEmpty(), style = MaterialTheme.typography.labelMedium, color = mutedColor())
                                Text(c.s("comment").orEmpty(), style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }
                }
            }
        }
    }
}

// Saved lists ------------------------------------------------------------------

private class SavedList(val id: String, val name: String, val eventIds: List<String>)

private suspend fun loadLists(s: StaffApi): List<SavedList> {
    val lists = s.rows("saved_lists", "select" to "id,name", "order" to "created_at.asc")
    if (lists.isEmpty()) return emptyList()
    val items = s.rows("saved_list_items", "select" to "list_id,event_id")
    return lists.map { l ->
        val id = l.s("id").orEmpty()
        SavedList(id, l.s("name").orEmpty(), items.filter { it.s("list_id") == id }.mapNotNull { it.s("event_id") })
    }
}

/** Named lists of events ("Summer goals"), each one comparable side by side. */
@Composable
internal fun SavedListsSection(api: OrinApi, onEvent: (String) -> Unit) {
    val staff = remember { StaffApi(api) }
    val lists = load(Unit) { loadLists(staff) }
    var open by remember { mutableStateOf<SavedList?>(null) }
    var creating by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    val run = rememberRunner()
    val current = open?.let { o -> lists.value?.firstOrNull { it.id == o.id } ?: o }
    androidx.activity.compose.BackHandler(enabled = open != null) { open = null }
    if (current != null) { SavedListDetail(api, staff, current, onChanged = { lists.reload() }, onDeleted = { open = null; lists.reload() }, onEvent = onEvent); return }
    val all = lists.value
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Group saved events into lists you can compare.", Modifier.weight(1f), style = MaterialTheme.typography.bodySmall, color = mutedColor())
            FilledTonalButton(onClick = { creating = true }) { Icon(Icons.Default.Add, null, Modifier.padding(end = 4.dp)); Text("New list") }
        }
        when {
            all == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { if (lists.error != null) Text(lists.error, color = MaterialTheme.colorScheme.error) else CircularProgressIndicator() }
            all.isEmpty() -> EmptyState(Icons.Default.Bookmark, "No lists yet", "Make one for what you are aiming at, like “Summer goals”.", "New list") { creating = true }
            else -> LazyColumn(contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(all, key = { it.id }) { l ->
                    OrinCard(Modifier.fillMaxWidth().clickable { open = l }) {
                        Column(Modifier.padding(16.dp)) {
                            Text(l.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text("${l.eventIds.size} event${if (l.eventIds.size == 1) "" else "s"}", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                        }
                    }
                }
            }
        }
    }
    if (creating) androidx.compose.material3.AlertDialog(
        onDismissRequest = { creating = false },
        title = { Text("New list") },
        text = { Column { Field("Name", name, { name = it }); RunnerMessages(run) } },
        confirmButton = { Button(enabled = name.isNotBlank() && !run.busy, onClick = { run.run(after = { creating = false; name = ""; lists.reload() }) { staff.insert("saved_lists", "user_id" to api.userId, "name" to name.trim()) } }) { Text("Create") } },
        dismissButton = { TextButton(onClick = { creating = false }) { Text("Cancel") } },
    )
}

@Composable
private fun SavedListDetail(api: OrinApi, staff: StaffApi, list: SavedList, onChanged: () -> Unit, onDeleted: () -> Unit, onEvent: (String) -> Unit) {
    var comparing by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var adding by remember { mutableStateOf(false) }
    val run = rememberRunner()
    val events = load(list.eventIds) { if (list.eventIds.isEmpty()) emptyList() else api.eventsByIds(list.eventIds) }
    val saved = load(adding) { if (adding) api.eventsByIds(api.watchlistIds()) else emptyList<EventSummary>() }
    androidx.activity.compose.BackHandler(enabled = comparing) { comparing = false }
    if (comparing) { CompareTab(api, onEvent, only = list.eventIds); return }
    SubScreen(list.name, onBack = onDeleted, actions = {
        IconButton(onClick = { confirmDelete = true }) { Icon(Icons.Default.Delete, "Delete list") }
    }) {
        RunnerMessages(run)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { adding = !adding }) { Text(if (adding) "Done adding" else "Add from saved") }
            Button(enabled = list.eventIds.size >= 2, onClick = { comparing = true }) { Text("Compare selected") }
        }
        if (adding) {
            val choices = saved.value?.filter { it.id !in list.eventIds }
            when {
                choices == null -> CircularProgressIndicator()
                choices.isEmpty() -> Text("Everything you saved is already in this list. Bookmark more events to add them.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                else -> choices.forEach { e ->
                    OrinCard(Modifier.fillMaxWidth().clickable { run.run(after = onChanged) { staff.insert("saved_list_items", "list_id" to list.id, "event_id" to e.id) } }) {
                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(e.title, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                            Icon(Icons.Default.Add, "Add")
                        }
                    }
                }
            }
        }
        val items = events.value
        when {
            items == null -> if (list.eventIds.isNotEmpty()) CircularProgressIndicator()
            items.isEmpty() -> if (!adding) Text("Empty so far. Use Add from saved.", color = mutedColor())
            else -> items.forEach { e ->
                Column {
                    EventListCard(e) { onEvent(e.id) }
                    TextButton(onClick = { run.run(after = onChanged) { staff.delete("saved_list_items", "list_id" to "eq.${list.id}", "event_id" to "eq.${e.id}") } }) { Text("Remove from list") }
                }
            }
        }
    }
    if (confirmDelete) Confirm("Delete ${list.name}?", "The events stay saved. Only the list goes.", "Delete", onDismiss = { confirmDelete = false }) {
        run.run(after = onDeleted) { staff.delete("saved_lists", "id" to "eq.${list.id}") }
    }
}
