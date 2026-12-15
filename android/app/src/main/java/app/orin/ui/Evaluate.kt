package app.orin.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Gavel
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.orin.data.ApiException
import app.orin.data.EntryContent
import app.orin.data.JudgeAssignment
import app.orin.data.OrinApi
import app.orin.data.QueueRow
import app.orin.data.RubricItem
import app.orin.data.isComplete
import app.orin.data.maxTotal
import app.orin.data.missingCount
import app.orin.data.parseScore
import app.orin.data.queueProgress
import app.orin.data.runningTotal
import app.orin.data.scoreText
import kotlinx.coroutines.launch

private fun msg(e: Throwable) = (e as? ApiException)?.message ?: "Something went wrong. Try again."

/** The reminder shown on every judging screen: entrants are labels, never names. */
@Composable
private fun BlindNotice(modifier: Modifier = Modifier) {
    Row(
        modifier.fillMaxWidth()
            .background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(Icons.Default.VisibilityOff, null, tint = MaterialTheme.colorScheme.onPrimaryContainer)
        Column {
            Text("Blind judging", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onPrimaryContainer)
            Text(
                "Entries show a label, never a name or college. You never see other judges’ scores.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onPrimaryContainer,
            )
        }
    }
}

@Composable
fun JudgeTab(api: OrinApi, onOpen: (String, String) -> Unit) {
    var items by remember { mutableStateOf<List<JudgeAssignment>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var version by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(version) { try { items = api.judging() } catch (e: Exception) { error = msg(e) } }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Evaluator desk", "Events you were invited to judge")
        val list = items
        when {
            error != null && list == null -> StateCard(Icons.Default.Gavel, "Couldn’t load your events", error!!, primary = "Try again" to { error = null; version++ })
            list == null -> SkeletonList(3, 110.dp, Modifier.padding(horizontal = 16.dp))
            list.isEmpty() -> EmptyState(Icons.Default.Gavel, "No events to judge", "When an organizer invites you as an evaluator, the event appears here.")
            else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                item { BlindNotice() }
                error?.let { e -> item { Text(e, color = MaterialTheme.colorScheme.error) } }
                items(list, key = { it.eventId }) { j ->
                    val title = j.events?.title ?: "Event"
                    val invited = j.status == "invited"
                    OrinCard(Modifier.fillMaxWidth().then(if (!invited) Modifier.clickable { onOpen(j.eventId, title) } else Modifier)) {
                        Column(Modifier.padding(16.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                if (invited) Chip("Invited", WarningBg, WarningFg) else Chip("Accepted", SuccessBg, SuccessFg)
                            }
                            j.events?.startsAt?.let { Text(shortWhen(it), style = MaterialTheme.typography.bodySmall, color = mutedColor(), modifier = Modifier.padding(top = 2.dp)) }
                            if (invited) {
                                Text("Accept to see the entries and start scoring.", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp))
                                Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(onClick = { scope.launch { try { api.respondInvite(j.eventId, true); version++ } catch (e: Exception) { error = msg(e) } } }) { Text("Accept") }
                                    OutlinedButton(onClick = { scope.launch { try { api.respondInvite(j.eventId, false); version++ } catch (e: Exception) { error = msg(e) } } }) { Text("Decline") }
                                }
                            } else {
                                Text("Open review queue", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 10.dp))
                            }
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
    var version by remember { mutableIntStateOf(0) }
    LaunchedEffect(version) { try { rows = api.judgeQueue(eventId) } catch (e: Exception) { error = msg(e) } }
    Scaffold(topBar = { TopAppBar(title = { Text(title, maxLines = 1) }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        val list = rows
        when {
            error != null && list == null -> Box(Modifier.padding(pad)) { StateCard(Icons.Default.Gavel, "Couldn’t load the queue", error!!, primary = "Try again" to { error = null; version++ }) }
            list == null -> SkeletonList(4, 80.dp, Modifier.padding(pad).padding(horizontal = 16.dp))
            list.isEmpty() -> Box(Modifier.padding(pad)) { EmptyState(Icons.Default.Gavel, "No entries yet", "Entries appear here once teams submit their work.") }
            else -> {
                val p = queueProgress(list)
                LazyColumn(Modifier.padding(pad), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item {
                        OrinCard(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(16.dp)) {
                                Text("${p.done} of ${p.total} scored", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                                LinearProgressIndicator(progress = { p.fraction }, modifier = Modifier.fillMaxWidth().padding(top = 10.dp))
                                Text(
                                    buildString {
                                        append("${p.left} left")
                                        if (p.drafts > 0) append(" · ${p.drafts} draft${if (p.drafts == 1) "" else "s"}")
                                        if (p.conflicts > 0) append(" · ${p.conflicts} conflict${if (p.conflicts == 1) "" else "s"}")
                                    },
                                    style = MaterialTheme.typography.bodySmall, color = mutedColor(), modifier = Modifier.padding(top = 8.dp),
                                )
                            }
                        }
                    }
                    item { BlindNotice() }
                    items(list, key = { it.submissionId }) { r ->
                        OrinCard(Modifier.fillMaxWidth().then(if (r.status == "conflict") Modifier else Modifier.clickable { onOpen(r) })) {
                            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(r.label, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                    Text(r.roundName, style = MaterialTheme.typography.bodySmall, color = mutedColor())
                                }
                                when (r.status) {
                                    "done" -> Chip("Scored ${r.myTotal?.let { scoreText(it) } ?: ""}".trim(), SuccessBg, SuccessFg)
                                    "draft" -> Chip("Draft", WarningBg, WarningFg)
                                    "conflict" -> Chip("Conflict", DangerBg, DangerFg)
                                    else -> Chip("To review", NeutralBg, NeutralFg)
                                }
                            }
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
    var entry by remember { mutableStateOf<EntryContent?>(null) }
    var rubric by remember { mutableStateOf<List<RubricItem>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var version by remember { mutableIntStateOf(0) }
    var conflict by remember { mutableStateOf(false) }
    LaunchedEffect(submissionId, version) {
        try { rubric = api.rubric(roundId); entry = api.entryContent(submissionId) } catch (e: Exception) { error = msg(e) }
    }
    Scaffold(topBar = { TopAppBar(title = { Text(label) }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        val r = rubric
        val e = entry
        if (r == null || e == null) {
            if (error != null) Box(Modifier.padding(pad)) { StateCard(Icons.Default.Gavel, "Couldn’t open this entry", error!!, primary = "Try again" to { error = null; version++ }) }
            else SkeletonList(3, 140.dp, Modifier.padding(pad).padding(horizontal = 16.dp))
        } else {
            Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                BlindNotice()
                OrinCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Text("Entry", style = MaterialTheme.typography.labelLarge, color = mutedColor())
                        Text(
                            e.content?.takeIf { it.isNotBlank() } ?: "No written answer. Open the web app to view attached files.",
                            style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 6.dp),
                        )
                        e.links.forEach { link ->
                            val ctx = androidx.compose.ui.platform.LocalContext.current
                            Text(
                                link, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary, maxLines = 1,
                                modifier = Modifier.padding(top = 10.dp).clickable {
                                    runCatching { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(link))) }
                                },
                            )
                        }
                    }
                }
                ScoreForm(api, submissionId, r, onDone = onBack, onConflict = { conflict = true })
            }
        }
    }
    if (conflict) ConflictDialog(api, submissionId, onClose = { conflict = false }, onDone = onBack)
}

@Composable
private fun ScoreForm(api: OrinApi, submissionId: String, rubric: List<RubricItem>, onDone: () -> Unit, onConflict: () -> Unit) {
    val values = remember { mutableStateMapOf<String, String>() }
    var comment by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(submissionId) {
        runCatching { api.myScoreSheet(submissionId) }.getOrNull()?.let { s ->
            s.criteria.forEach { (k, v) -> values[k] = scoreText(v) }
            comment = s.comment.orEmpty()
        }
    }
    val complete = isComplete(rubric, values)
    val total = runningTotal(rubric, values)
    fun parsed() = rubric.associate { it.name to (parseScore(values[it.name].orEmpty(), it.max) ?: 0.0) }

    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Score", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                Chip("${scoreText(total)} / ${scoreText(maxTotal(rubric))}", MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer)
            }
            if (rubric.isEmpty()) Text("This round has no rubric yet, so it can’t be scored.", color = mutedColor())
            rubric.forEach { c ->
                val bad = values[c.name].orEmpty().isNotBlank() && parseScore(values[c.name].orEmpty(), c.max) == null
                OutlinedTextField(
                    value = values[c.name].orEmpty(), onValueChange = { values[c.name] = it; note = null },
                    label = { Text("${c.name} (0 to ${scoreText(c.max)})") }, singleLine = true, isError = bad,
                    supportingText = if (bad) ({ Text("Enter a number from 0 to ${scoreText(c.max)}") }) else null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            OutlinedTextField(
                value = comment, onValueChange = { comment = it; note = null }, label = { Text("Feedback shown anonymously to the team after results") },
                minLines = 3, modifier = Modifier.fillMaxWidth(),
            )
            error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            note?.let { Text(it, color = SuccessFg, style = MaterialTheme.typography.bodySmall) }
            if (!complete && rubric.isNotEmpty()) {
                Text("${missingCount(rubric, values)} score${if (missingCount(rubric, values) == 1) "" else "s"} still needed to submit.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    enabled = !busy && rubric.isNotEmpty(), modifier = Modifier.weight(1f),
                    onClick = {
                        busy = true; error = null
                        scope.launch {
                            try { api.saveScoreDraft(submissionId, parsed().filterKeys { values[it].orEmpty().isNotBlank() }, comment); note = "Draft saved" } catch (e: Exception) { error = msg(e) }
                            busy = false
                        }
                    },
                ) { Text("Save draft") }
                Button(enabled = complete && !busy, onClick = { confirm = true }, modifier = Modifier.weight(1f)) { Text(if (busy) "Submitting…" else "Submit score") }
            }
            TextButton(onClick = onConflict, enabled = !busy) { Text("I know this team: declare a conflict", color = DangerFg) }
        }
    }
    if (confirm) androidx.compose.material3.AlertDialog(
        onDismissRequest = { confirm = false },
        title = { Text("Submit this score?") },
        text = { Text("You are giving ${scoreText(total)} out of ${scoreText(maxTotal(rubric))}. A submitted score can’t be changed.") },
        confirmButton = {
            TextButton(onClick = {
                confirm = false; busy = true; error = null
                scope.launch {
                    try { api.submitEvaluation(submissionId, parsed(), comment); onDone() } catch (e: Exception) { error = msg(e) }
                    busy = false
                }
            }) { Text("Submit") }
        },
        dismissButton = { TextButton(onClick = { confirm = false }) { Text("Review again") } },
    )
}

@Composable
private fun ConflictDialog(api: OrinApi, submissionId: String, onClose: () -> Unit, onDone: () -> Unit) {
    var reason by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    androidx.compose.material3.AlertDialog(
        onDismissRequest = { if (!busy) onClose() },
        title = { Text("Declare a conflict") },
        text = {
            Column {
                Text("Say why you shouldn’t score this entry. It is removed from your queue and the organizer is told.", style = MaterialTheme.typography.bodyMedium)
                OutlinedTextField(
                    value = reason, onValueChange = { reason = it.take(500) }, label = { Text("Reason") }, minLines = 2,
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                )
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
            }
        },
        confirmButton = {
            TextButton(enabled = reason.trim().length >= 3 && !busy, onClick = {
                busy = true; error = null
                scope.launch {
                    try { api.declareConflict(submissionId, reason); onDone() } catch (e: Exception) { error = msg(e) }
                    busy = false
                }
            }) { Text(if (busy) "Saving…" else "Declare") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = onClose) { Text("Cancel") } },
    )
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
        if (list == null) item { SkeletonList(2, 100.dp) }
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
