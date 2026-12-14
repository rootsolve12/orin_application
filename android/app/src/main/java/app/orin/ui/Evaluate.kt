package app.orin.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.orin.data.ApiException
import app.orin.data.JudgeAssignment
import app.orin.data.OrinApi
import app.orin.data.QueueRow
import app.orin.data.RubricItem
import kotlinx.coroutines.launch

private fun msg(e: Throwable) = (e as? ApiException)?.message ?: "Something went wrong. Try again."

@Composable
fun JudgeTab(api: OrinApi, onOpen: (String, String) -> Unit) {
    var items by remember { mutableStateOf<List<JudgeAssignment>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var version by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(version) { try { items = api.judging() } catch (e: Exception) { error = msg(e) } }
    Text("Evaluator desk", style = MaterialTheme.typography.headlineSmall, modifier = Modifier.padding(start = 16.dp, top = 16.dp))
    val list = items
    when {
        error != null -> Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(16.dp))
        list == null -> Text("Loading…", modifier = Modifier.padding(16.dp))
        list.isEmpty() -> Text("You haven’t been invited to judge any event.", modifier = Modifier.padding(16.dp))
        else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(list, key = { it.eventId }) { j ->
                val title = j.events?.title ?: "Event"
                OrinCard(Modifier.fillMaxWidth().then(if (j.status == "accepted") Modifier.clickable { onOpen(j.eventId, title) } else Modifier)) {
                    Column(Modifier.padding(16.dp)) {
                        Text(title, style = MaterialTheme.typography.titleMedium)
                        if (j.status == "invited") {
                            Text("You’re invited to evaluate this event.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp))
                            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(onClick = { scope.launch { try { api.respondInvite(j.eventId, true); version++ } catch (e: Exception) { error = msg(e) } } }) { Text("Accept") }
                                OutlinedButton(onClick = { scope.launch { try { api.respondInvite(j.eventId, false); version++ } catch (e: Exception) { error = msg(e) } } }) { Text("Decline") }
                            }
                        } else {
                            Text("Open review queue", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 6.dp))
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReviewQueueScreen(api: OrinApi, eventId: String, title: String, onOpen: (QueueRow) -> Unit, onBack: () -> Unit) {
    var rows by remember { mutableStateOf<List<QueueRow>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { try { rows = api.judgeQueue(eventId) } catch (e: Exception) { error = msg(e) } }
    Scaffold(topBar = { TopAppBar(title = { Text(title, maxLines = 1) }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        val list = rows
        when {
            error != null -> Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(pad).padding(16.dp))
            list == null -> Text("Loading…", modifier = Modifier.padding(pad).padding(16.dp))
            list.isEmpty() -> Text("No entries to review yet.", modifier = Modifier.padding(pad).padding(16.dp))
            else -> LazyColumn(Modifier.padding(pad), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(list, key = { it.submissionId }) { r ->
                    OrinCard(Modifier.fillMaxWidth().then(if (r.status == "conflict") Modifier else Modifier.clickable { onOpen(r) })) {
                        Column(Modifier.padding(14.dp)) {
                            Text("${r.label} · ${r.roundName}", style = MaterialTheme.typography.titleSmall)
                            Text(
                                when (r.status) { "done" -> "Scored ${r.myTotal?.let { "%.1f".format(it) } ?: ""}"; "draft" -> "Draft saved"; "conflict" -> "Conflict declared"; else -> "To review" },
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReviewScreen(api: OrinApi, submissionId: String, roundId: String, label: String, onBack: () -> Unit) {
    var content by remember { mutableStateOf<String?>(null) }
    var rubric by remember { mutableStateOf<List<RubricItem>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(submissionId) {
        try { rubric = api.rubric(roundId); content = api.submissionContent(submissionId) } catch (e: Exception) { error = msg(e) }
    }
    Scaffold(topBar = { TopAppBar(title = { Text(label) }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        val r = rubric
        Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp)) {
            when {
                r == null && error != null -> Text(error!!, color = MaterialTheme.colorScheme.error)
                r == null -> Text("Loading…")
                else -> {
                    Text(content ?: "No written answer. Open the web app to view attached files.", style = MaterialTheme.typography.bodyMedium)
                    ScoreForm(api, submissionId, r, onDone = onBack)
                }
            }
        }
    }
}

@Composable
private fun ScoreForm(api: OrinApi, submissionId: String, rubric: List<RubricItem>, onDone: () -> Unit) {
    val values = remember { mutableStateMapOf<String, String>() }
    var comment by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val parsed = rubric.associate { it.name to values[it.name]?.toDoubleOrNull() }
    val valid = rubric.isNotEmpty() && rubric.all { c -> parsed[c.name]?.let { it in 0.0..c.max } == true }
    Text("Score", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 20.dp))
    rubric.forEach { c ->
        OutlinedTextField(
            value = values[c.name].orEmpty(), onValueChange = { values[c.name] = it },
            label = { Text("${c.name} (0 to ${c.max.toInt()})") }, singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
        )
    }
    OutlinedTextField(
        value = comment, onValueChange = { comment = it }, label = { Text("Feedback shown anonymously to the team after results") },
        minLines = 3, modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
    )
    error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
    Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Button(
            enabled = valid && !busy,
            onClick = {
                busy = true; error = null
                scope.launch {
                    try {
                        api.submitEvaluation(submissionId, parsed.mapValues { it.value ?: 0.0 }, comment)
                        onDone()
                    } catch (e: Exception) { error = msg(e) }
                    busy = false
                }
            },
        ) { Text(if (busy) "Submitting…" else "Submit score") }
    }
}

@Composable
fun ApprovalsTab(api: OrinApi) {
    var events by remember { mutableStateOf<List<app.orin.data.PendingEvent>?>(null) }
    var requests by remember { mutableStateOf<List<app.orin.data.OrgRequest>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var version by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(version) {
        try { events = api.pendingEvents(); requests = api.pendingOrganizerRequests() } catch (e: Exception) { error = msg(e) }
    }
    fun act(block: suspend () -> Unit) {
        error = null
        scope.launch { try { block(); version++ } catch (e: Exception) { error = msg(e) } }
    }
    val list = events
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("Approvals", style = MaterialTheme.typography.headlineSmall) }
        error?.let { e -> item { Text(e, color = MaterialTheme.colorScheme.error) } }
        item { Text("Events waiting for review", style = MaterialTheme.typography.titleMedium) }
        if (list == null) item { Text("Loading…") }
        else if (list.isEmpty()) item { Text("Nothing waiting.", style = MaterialTheme.typography.bodyMedium) }
        else items(list, key = { "e" + it.id }) { e ->
            OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text(e.title, style = MaterialTheme.typography.titleSmall)
                    e.summary?.let { Text(it, style = MaterialTheme.typography.bodySmall, maxLines = 2) }
                    Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { act { api.transitionEvent(e.id, "published") } }) { Text("Approve") }
                        OutlinedButton(onClick = { act { api.transitionEvent(e.id, "draft") } }) { Text("Send back") }
                    }
                }
            }
        }
        item { Text("Organizer requests", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 8.dp)) }
        if (requests.isEmpty()) item { Text("No pending requests.", style = MaterialTheme.typography.bodyMedium) }
        items(requests, key = { "r" + it.id }) { r ->
            OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text(r.clubName, style = MaterialTheme.typography.titleSmall)
                    r.reason?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                    Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { act { api.reviewOrganizerRequest(r.id, true) } }) { Text("Approve") }
                        OutlinedButton(onClick = { act { api.reviewOrganizerRequest(r.id, false) } }) { Text("Decline") }
                    }
                }
            }
        }
    }
}
