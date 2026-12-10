package com.orin.mobile

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

private val RUBRIC_CRITERIA = listOf(
    "Innovation",
    "Technical depth",
    "Problem solving",
    "Feasibility",
    "Impact",
    "Presentation",
)

private val RUBRIC_KEYS = listOf(
    "innovation",
    "technicalDepth",
    "problemSolving",
    "feasibility",
    "impact",
    "presentation",
)

@Composable
fun DemoEvaluatorScreen(demo: DemoState) {
    val uriHandler = LocalUriHandler.current
    var selectedId by remember { mutableStateOf(demo.evaluationAssignments.firstOrNull()?.id.orEmpty()) }
    val selected = demo.evaluationAssignments.find { it.id == selectedId } ?: demo.evaluationAssignments.firstOrNull()
    val scores = remember(selected?.id) {
        mutableStateListOf<Int>().apply {
            addAll(selected?.scores ?: listOf(7, 7, 7, 7, 7, 7))
        }
    }
    var feedback by remember(selected?.id) { mutableStateOf(selected?.feedback.orEmpty()) }
    var shortlisted by remember(selected?.id) { mutableStateOf(selected?.shortlisted == true) }
    var confirmConflict by remember { mutableStateOf(false) }
    var notice by remember { mutableStateOf("") }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("Evaluator Studio", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
            Text(
                "Score deliverables across the 60-point blind rubric or flag conflicts of interest.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (notice.isNotBlank()) {
                Spacer(Modifier.height(6.dp))
                Text(notice, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
            }
        }

        items(demo.evaluationAssignments, key = { it.id }) { item ->
            val active = item.id == selected?.id
            Card(
                onClick = { selectedId = item.id; notice = "" },
                modifier = Modifier.fillMaxWidth(),
                colors = if (active) CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f))
                else CardDefaults.cardColors(),
            ) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(item.projectName, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        OrinStatusPill(item.status)
                    }
                    Text("${item.eventTitle} · ${item.teamName}", style = MaterialTheme.typography.bodySmall)
                    if (item.status in listOf("Evaluated", "Shortlisted")) {
                        Text("Recorded score: ${item.totalScore}/60", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
        }

        if (selected != null) {
            item {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Rubric: ${selected.projectName}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            OrinStatusPill("${scores.sum()} / 60")
                        }

                        if (selected.deliverableUrl.startsWith("https://")) {
                            TextButton(onClick = { runCatching { uriHandler.openUri(selected.deliverableUrl) } }) {
                                Text("Open Deliverable Link")
                            }
                        }

                        if (selected.status == "Assigned") {
                            RUBRIC_CRITERIA.forEachIndexed { idx, label ->
                                Column {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(label, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                                        Text("${scores[idx]}/10", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                                    }
                                    Slider(
                                        value = scores[idx].toFloat(),
                                        onValueChange = { scores[idx] = it.roundToInt().coerceIn(0, 10) },
                                        valueRange = 0f..10f,
                                        steps = 9,
                                    )
                                }
                            }

                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(checked = shortlisted, onCheckedChange = { shortlisted = it })
                                Text("Recommend for Finals Shortlist")
                            }

                            OutlinedTextField(
                                value = feedback,
                                onValueChange = { feedback = it },
                                label = { Text("Judge Feedback") },
                                modifier = Modifier.fillMaxWidth(),
                            )

                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = {
                                        AndroidDemoStore.submitEvaluation(selected.id, scores.toList(), feedback.trim(), shortlisted)
                                        notice = "Saved ${scores.sum()}/60 evaluation for ${selected.projectName}."
                                    },
                                    modifier = Modifier.weight(1f),
                                ) { Text("Submit Score") }

                                OutlinedButton(onClick = { confirmConflict = true }) {
                                    Text("Conflict")
                                }
                            }
                        } else {
                            Text(
                                "Final evaluation locked (${selected.status}).",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                            )
                            if (selected.feedback.isNotBlank()) {
                                Text("Feedback: ${selected.feedback}", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }
    }

    if (confirmConflict && selected != null) {
        AlertDialog(
            onDismissRequest = { confirmConflict = false },
            title = { Text("Report conflict of interest?") },
            text = { Text("Reporting a conflict removes ${selected.projectName} from your scoring queue.") },
            confirmButton = {
                TextButton(onClick = {
                    AndroidDemoStore.reportEvaluationConflict(selected.id)
                    confirmConflict = false
                    notice = "Conflict reported for ${selected.projectName}."
                }) { Text("Confirm conflict") }
            },
            dismissButton = {
                TextButton(onClick = { confirmConflict = false }) { Text("Cancel") }
            },
        )
    }
}

private data class LiveAssignment(
    val id: String,
    val eventId: String,
    val eventTitle: String,
    val submissionUid: String,
    val status: String,
    val links: List<String>,
)

@Composable
fun LiveEvaluatorScreen() {
    val api = remember { OrinApiClient() }
    val scope = rememberCoroutineScope()
    val uriHandler = LocalUriHandler.current
    var queue by remember { mutableStateOf<List<LiveAssignment>?>(null) }
    var selected by remember { mutableStateOf<LiveAssignment?>(null) }
    var error by remember { mutableStateOf("") }
    var statusMsg by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scores = remember(selected?.id) { mutableStateListOf(7, 7, 7, 7, 7, 7) }
    var feedback by remember(selected?.id) { mutableStateOf("") }
    var shortlisted by remember(selected?.id) { mutableStateOf(false) }

    suspend fun reload() {
        val resp = api.post("/api/projects/evaluator/queue", JSONObject())
        val arr = resp.optJSONArray("assignments") ?: JSONArray()
        val parsed = buildList {
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val linksArr = o.optJSONArray("links") ?: JSONArray()
                val links = buildList {
                    for (j in 0 until linksArr.length()) {
                        val url = linksArr.optJSONObject(j)?.optString("url").orEmpty()
                        if (url.startsWith("https://")) add(url)
                    }
                }
                add(
                    LiveAssignment(
                        id = o.optString("id"),
                        eventId = o.optString("eventId"),
                        eventTitle = o.optString("eventTitle", "ORIN Event"),
                        submissionUid = o.optString("submissionUid"),
                        status = o.optString("status", "Assigned"),
                        links = links,
                    ),
                )
            }
        }
        queue = parsed
        if (selected == null) selected = parsed.firstOrNull()
    }

    LaunchedEffect(Unit) {
        try {
            reload()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (ex: Exception) {
            error = ex.localizedMessage ?: "Unable to load evaluation queue."
            queue = emptyList()
        }
    }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("Evaluator Studio", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
            if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error)
            if (statusMsg.isNotBlank()) Text(statusMsg, color = MaterialTheme.colorScheme.primary)
        }
        val currentQueue = queue
        if (currentQueue == null) {
            item { CircularProgressIndicator() }
        } else if (currentQueue.isEmpty()) {
            item { Text("No evaluation assignments in your queue right now.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            items(currentQueue, key = { it.id }) { item ->
                Card(onClick = { selected = item }, modifier = Modifier.fillMaxWidth()) {
                    Row(Modifier.padding(14.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(item.eventTitle, fontWeight = FontWeight.Bold)
                            Text("Submission ${item.submissionUid}", style = MaterialTheme.typography.bodySmall)
                        }
                        OrinStatusPill(item.status)
                    }
                }
            }
            selected?.let { current ->
                item {
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("Score Submission (${scores.sum()}/60)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            current.links.forEach { link ->
                                TextButton(onClick = { runCatching { uriHandler.openUri(link) } }) { Text(link) }
                            }
                            if (current.status == "Assigned") {
                                RUBRIC_CRITERIA.forEachIndexed { idx, label ->
                                    Column {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                            Text(label, style = MaterialTheme.typography.bodySmall)
                                            Text("${scores[idx]}/10", style = MaterialTheme.typography.bodySmall)
                                        }
                                        Slider(
                                            value = scores[idx].toFloat(),
                                            onValueChange = { scores[idx] = it.roundToInt().coerceIn(0, 10) },
                                            valueRange = 0f..10f,
                                            steps = 9,
                                        )
                                    }
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(checked = shortlisted, onCheckedChange = { shortlisted = it })
                                    Text("Recommend shortlist")
                                }
                                OutlinedTextField(feedback, { feedback = it }, label = { Text("Feedback") }, modifier = Modifier.fillMaxWidth())
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        enabled = !busy,
                                        onClick = {
                                            busy = true; statusMsg = ""
                                            scope.launch {
                                                try {
                                                    val rubric = JSONObject()
                                                    RUBRIC_KEYS.forEachIndexed { i, k -> rubric.put(k, scores[i]) }
                                                    api.post(
                                                        "/api/projects/evaluator/${current.eventId}/${current.submissionUid}",
                                                        JSONObject().put("rubricScores", rubric).put("feedback", feedback).put("isShortlisted", shortlisted),
                                                    )
                                                    reload()
                                                    statusMsg = "Evaluation submitted."
                                                } catch (cancelled: CancellationException) {
                                                    throw cancelled
                                                } catch (ex: Exception) {
                                                    statusMsg = ex.localizedMessage ?: "Failed to submit evaluation."
                                                } finally {
                                                    busy = false
                                                }
                                            }
                                        },
                                        modifier = Modifier.weight(1f),
                                    ) { Text("Submit") }
                                    OutlinedButton(
                                        enabled = !busy,
                                        onClick = {
                                            busy = true; statusMsg = ""
                                            scope.launch {
                                                try {
                                                    api.post(
                                                        "/api/projects/evaluator/${current.eventId}/${current.submissionUid}",
                                                        JSONObject().put("action", "conflict"),
                                                    )
                                                    reload()
                                                    statusMsg = "Conflict reported."
                                                } catch (cancelled: CancellationException) {
                                                    throw cancelled
                                                } catch (ex: Exception) {
                                                    statusMsg = ex.localizedMessage ?: "Failed to report conflict."
                                                } finally {
                                                    busy = false
                                                }
                                            }
                                        },
                                    ) { Text("Conflict") }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
