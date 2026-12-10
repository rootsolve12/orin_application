package com.orin.mobile

import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FirebaseFirestore
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONArray
import org.json.JSONObject

private data class ProjectFile(val path: String, val name: String, val sizeLabel: String = "")
private data class ProjectLink(val type: String = "GitHub", val url: String = "")
private data class SubmissionVersion(val versionIndex: Int, val timestamp: String, val isFinalLock: Boolean, val fileCount: Int, val linkCount: Int)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProjectScreen(
    db: FirebaseFirestore,
    uid: String,
    eventId: String,
    event: Event? = null,
    selectedRoundId: String? = null,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    val storage = remember { OrinFirebase.storage() }

    val submissionRounds = remember(event?.rounds, event?.phase) {
        val explicit = event?.rounds?.filter { it.isSubmissionRound }.orEmpty()
        if (explicit.isNotEmpty()) explicit
        else listOf(EventRound(id = "round-${(event?.currentRoundIndex ?: 0) + 1}", name = event?.activeRound?.name ?: "Submission", type = "Submission", submissionRequired = true))
    }

    var activeRoundIdx by remember(eventId, selectedRoundId, submissionRounds) {
        val target = selectedRoundId?.let { id -> submissionRounds.indexOfFirst { it.id == id } } ?: -1
        val currentRoundId = event?.activeRound?.id
        val currentIdx = if (target >= 0) target else currentRoundId?.let { id -> submissionRounds.indexOfFirst { it.id == id } } ?: 0
        mutableIntStateOf(currentIdx.coerceIn(0, (submissionRounds.size - 1).coerceAtLeast(0)))
    }
    val chosenRound = submissionRounds.getOrNull(activeRoundIdx) ?: submissionRounds.first()
    val roundId = chosenRound.id.ifBlank { "round-${activeRoundIdx + 1}" }

    var approved by remember(eventId) { mutableStateOf(false) }
    var regShortlistIds by remember(eventId) { mutableStateOf<List<String>>(emptyList()) }
    var draftReady by remember(eventId, roundId) { mutableStateOf(false) }
    var loadError by remember(eventId, roundId) { mutableStateOf("") }
    var reloadNonce by remember(eventId, roundId) { mutableIntStateOf(0) }

    var locked by remember(eventId, roundId) { mutableStateOf(false) }
    var submissionStatus by remember(eventId, roundId) { mutableStateOf("Draft") }
    var score by remember(eventId, roundId) { mutableStateOf<Long?>(null) }
    var feedback by remember(eventId, roundId) { mutableStateOf("") }
    var links by remember(eventId, roundId) { mutableStateOf(listOf(ProjectLink("GitHub", ""))) }
    var files by remember(eventId, roundId) { mutableStateOf(emptyList<ProjectFile>()) }
    var versions by remember(eventId, roundId) { mutableStateOf(emptyList<SubmissionVersion>()) }
    var showHistory by remember(eventId, roundId) { mutableStateOf(false) }
    var showFinalConfirmation by remember(eventId, roundId) { mutableStateOf(false) }

    var uploadProgress by remember { mutableStateOf<Int?>(null) }
    var busy by remember { mutableStateOf(false) }
    var status by remember(eventId, roundId) { mutableStateOf("") }
    var isErrorStatus by remember(eventId, roundId) { mutableStateOf(false) }

    DisposableEffect(eventId, uid) {
        val listener = db.collection("events").document(eventId).collection("registrations").document(uid)
            .addSnapshotListener { snapshot, error ->
                approved = error == null && snapshot?.getString("status") == "Approved"
                regShortlistIds = ((snapshot?.get("shortlistedRoundIds") as? List<*>)?.filterIsInstance<String>()).orEmpty()
            }
        onDispose { listener.remove() }
    }

    LaunchedEffect(eventId, uid, roundId, approved, reloadNonce) {
        if (!approved) return@LaunchedEffect
        draftReady = false
        loadError = ""
        try {
            val roundSnap = db.collection("events").document(eventId)
                .collection("submissions").document(uid)
                .collection("rounds").document(roundId).get().await()
            val saved = if (roundSnap.exists()) roundSnap else {
                val parent = db.collection("events").document(eventId).collection("submissions").document(uid).get().await()
                val parentRound = parent.getString("roundId")
                if (parent.exists() && (parentRound.isNullOrBlank() || parentRound == roundId)) parent else null
            }
            if (saved != null && saved.exists()) {
                locked = saved.safeBool("isFinalLock")
                submissionStatus = saved.safeStr("status").ifEmpty { if (locked) "Submitted" else "Draft" }
                score = saved.safeLong("totalScore")
                feedback = saved.safeStr("feedback")
                val loadedLinks = (saved.get("links") as? List<*>)?.mapNotNull { entry ->
                    val map = entry as? Map<*, *> ?: return@mapNotNull null
                    val url = map["url"]?.toString().orEmpty()
                    if (url.isBlank()) null else ProjectLink(map["type"]?.toString() ?: "GitHub", url)
                }.orEmpty()
                links = loadedLinks.ifEmpty { listOf(ProjectLink("GitHub", "")) }
                files = (saved.get("files") as? List<*>)?.mapNotNull { entry ->
                    val file = entry as? Map<*, *> ?: return@mapNotNull null
                    val path = file["path"] as? String ?: return@mapNotNull null
                    ProjectFile(path, file["name"] as? String ?: "Project file", file["size"]?.toString().orEmpty())
                }.orEmpty()
                versions = (saved.get("versions") as? List<*>)?.mapIndexedNotNull { idx, entry ->
                    val map = entry as? Map<*, *> ?: return@mapIndexedNotNull null
                    SubmissionVersion(
                        versionIndex = idx + 1,
                        timestamp = map["timestamp"]?.toString()?.take(19).orEmpty(),
                        isFinalLock = map["isFinalLock"] == true,
                        fileCount = (map["files"] as? List<*>)?.size ?: 0,
                        linkCount = (map["links"] as? List<*>)?.size ?: 0,
                    )
                }.orEmpty()
            } else {
                locked = false
                submissionStatus = "Draft"
                score = null
                feedback = ""
                links = listOf(ProjectLink("GitHub", ""))
                files = emptyList()
                versions = emptyList()
            }
            draftReady = true
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            loadError = error.localizedMessage ?: "Could not load your submission for ${chosenRound.name}."
            draftReady = true
        }
    }

    fun perform(action: suspend () -> Unit) {
        busy = true
        status = ""
        isErrorStatus = false
        scope.launch {
            try {
                action()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                isErrorStatus = true
                status = error.localizedMessage ?: "The project request failed."
            } finally {
                busy = false
            }
        }
    }

    val pickFile = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            perform {
                var sizeBytes = -1L
                val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
                    ?.use { result ->
                        if (result.moveToFirst()) {
                            val sizeIdx = result.getColumnIndex(OpenableColumns.SIZE)
                            if (sizeIdx >= 0 && !result.isNull(sizeIdx)) sizeBytes = result.getLong(sizeIdx)
                            result.getString(0)
                        } else null
                    }?.take(220) ?: "Project file"
                if (sizeBytes > 50L * 1024L * 1024L) {
                    throw IllegalArgumentException("File exceeds the 50 MB upload limit.")
                }
                val safeName = name.replace(Regex("[^A-Za-z0-9._-]"), "_").takeLast(150)
                val path = "submissions/$eventId/$uid/${UUID.randomUUID()}_$safeName"
                uploadProgress = 0
                try {
                    val task = storage.reference.child(path).putFile(uri)
                    task.addOnProgressListener { snap ->
                        if (snap.totalByteCount > 0) {
                            uploadProgress = ((snap.bytesTransferred * 100) / snap.totalByteCount).toInt().coerceIn(0, 100)
                        }
                    }
                    task.await()
                    val sizeLabel = if (sizeBytes > 0) "${"%.2f".format(sizeBytes / (1024.0 * 1024.0))} MB" else ""
                    files = files + ProjectFile(path, name, sizeLabel)
                    status = "Uploaded \"$name\". Save draft or finalize to record it for ${chosenRound.name}."
                } finally {
                    uploadProgress = null
                }
            }
        }
    }

    fun save(final: Boolean) {
        perform {
            val validLinks = links.filter { it.url.trim().isNotBlank() }
            if (validLinks.any { !it.url.trim().startsWith("https://") }) {
                throw IllegalArgumentException("All project links must start with https://")
            }
            val linksArray = JSONArray().apply {
                validLinks.forEach { put(JSONObject().put("type", it.type).put("url", it.url.trim())) }
            }
            val filesArray = JSONArray().apply {
                files.forEach { file -> put(JSONObject().put("path", file.path).put("name", file.name)) }
            }
            val body = JSONObject()
                .put("links", linksArray)
                .put("files", filesArray)
                .put("isFinalLock", final)
                .put("roundId", roundId)
            api.post("/api/projects/$eventId", body)
            locked = final
            submissionStatus = if (final) "Submitted" else "Draft"
            status = if (final) "Final submission locked for ${chosenRound.name}." else "Draft saved for ${chosenRound.name}."
            reloadNonce += 1
        }
    }

    if (!approved) {
        Text(
            "Approved registration is required before submitting deliverables.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        return
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Deliverables Portal", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                Text(chosenRound.name, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
            }
            OrinStatusPill(if (locked) submissionStatus else "Draft v${versions.size + 1}")
        }

        if (submissionRounds.size > 1) {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                itemsIndexed(submissionRounds) { idx, r ->
                    FilterChip(
                        selected = activeRoundIdx == idx,
                        onClick = { activeRoundIdx = idx; status = "" },
                        label = { Text(r.name) },
                    )
                }
            }
        }

        val roundDeadlineRaw = chosenRound.deadline.ifBlank { event?.submissionDeadline.orEmpty() }.ifBlank { event?.endDate.orEmpty() }
        val roundDeadlineMs = parseDateMillis(roundDeadlineRaw)
        val isDeadlinePassed = roundDeadlineMs != null && roundDeadlineMs <= System.currentTimeMillis()
        val roundNotStartedYet = (event != null) && chosenRound.order > event.currentRoundIndex
        val shortlistBlocked = chosenRound.requireShortlist && regShortlistIds.isNotEmpty() && roundId !in regShortlistIds

        if (roundDeadlineRaw.isNotBlank()) {
            Text(
                "Round deadline: $roundDeadlineRaw (${formatCountdownLabel(roundDeadlineRaw)})",
                style = MaterialTheme.typography.labelSmall,
                color = if (isDeadlinePassed) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        if (status.isNotBlank()) {
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = if (isErrorStatus) MaterialTheme.colorScheme.errorContainer
                    else MaterialTheme.colorScheme.secondaryContainer,
                ),
            ) {
                Text(
                    status,
                    Modifier.padding(12.dp),
                    style = MaterialTheme.typography.bodySmall,
                    color = if (isErrorStatus) MaterialTheme.colorScheme.onErrorContainer else MaterialTheme.colorScheme.onSecondaryContainer,
                )
            }
        }

        if (!draftReady) {
            LinearProgressIndicator(Modifier.fillMaxWidth())
            return
        }

        if (loadError.isNotBlank()) {
            OrinRetryCard(loadError, onRetry = { reloadNonce += 1 })
            return
        }

        if (score != null || feedback.isNotBlank()) {
            Card(
                Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)),
            ) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Evaluation Summary", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    if (score != null) Text("Score: $score / 60 · Status: $submissionStatus", fontWeight = FontWeight.SemiBold)
                    if (feedback.isNotBlank()) Text(feedback, style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        if (locked) {
            Card(
                Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.6f)),
            ) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Submission Finalized & Locked", fontWeight = FontWeight.Bold)
                    Text("Your deliverables for ${chosenRound.name} are locked for judging.", style = MaterialTheme.typography.bodySmall)
                    files.forEach { f -> Text("• File: ${f.name}", style = MaterialTheme.typography.bodySmall) }
                    links.filter { it.url.isNotBlank() }.forEach { l -> Text("• ${l.type}: ${l.url}", style = MaterialTheme.typography.bodySmall) }
                }
            }
        } else if (roundNotStartedYet) {
            OrinEmptyCard("Round not open yet", "Organizers have not advanced the competition to ${chosenRound.name} yet.")
        } else if (shortlistBlocked) {
            OrinEmptyCard("Shortlist Required", "Shortlist qualification from an earlier round is required to submit here.")
        } else if (isDeadlinePassed) {
            OrinEmptyCard("Submission Window Closed", "The deadline for ${chosenRound.name} has passed.")
        } else {
            Text("Project Links (HTTPS)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            links.forEachIndexed { idx, linkItem ->
                Card(
                    Modifier.fillMaxWidth(),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.4f)),
                ) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("GitHub", "Figma", "Google Drive", "YouTube Demo", "Website / Host").forEach { kind ->
                                FilterChip(
                                    selected = linkItem.type == kind,
                                    onClick = { links = links.mapIndexed { i, it -> if (i == idx) it.copy(type = kind) else it } },
                                    label = { Text(kind, style = MaterialTheme.typography.labelSmall) },
                                )
                            }
                        }
                        OutlinedTextField(
                            value = linkItem.url,
                            onValueChange = { nextUrl -> links = links.mapIndexed { i, it -> if (i == idx) it.copy(url = nextUrl) else it } },
                            label = { Text("${linkItem.type} URL (https://...)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        if (links.size > 1) {
                            TextButton(enabled = !busy, onClick = { links = links.filterIndexed { i, _ -> i != idx } }) {
                                Text("Remove link")
                            }
                        }
                    }
                }
            }
            if (links.size < 12) {
                OutlinedButton(
                    enabled = !busy,
                    onClick = { links = links + ProjectLink("Website / Host", "") },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("+ Add another link") }
            }

            Text("Project Files (PDF, ZIP, Slides, Images up to 50 MB)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            uploadProgress?.let { pct ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    LinearProgressIndicator(progress = { pct / 100f }, modifier = Modifier.fillMaxWidth())
                    Text("Uploading to Firebase Storage: $pct%", style = MaterialTheme.typography.labelSmall)
                }
            }
            files.forEach { file ->
                Card(Modifier.fillMaxWidth()) {
                    Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(file.name, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                            if (file.sizeLabel.isNotBlank()) Text(file.sizeLabel, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        TextButton(enabled = !busy, onClick = { files = files - file }) { Text("Remove") }
                    }
                }
            }
            OutlinedButton(
                enabled = !busy && files.size < 10,
                onClick = { pickFile.launch(arrayOf("application/pdf", "application/zip", "text/plain", "image/*", "*/*")) },
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
            ) { Text("Upload project file") }

            val canSave = !busy && (links.any { it.url.isNotBlank() } || files.isNotEmpty())
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedButton(
                    enabled = canSave,
                    onClick = { save(false) },
                    modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                ) { Text("Save draft") }
                Button(
                    enabled = canSave,
                    onClick = { showFinalConfirmation = true },
                    modifier = Modifier.weight(1.2f).heightIn(min = 48.dp),
                ) { Text("Finalize & Lock") }
            }
        }

        if (versions.isNotEmpty()) {
            TextButton(onClick = { showHistory = !showHistory }) {
                Text(if (showHistory) "Hide submission history (${versions.size})" else "Show submission history (${versions.size})")
            }
            if (showHistory) {
                versions.reversed().forEach { ver ->
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                "Version ${ver.versionIndex}" + if (ver.isFinalLock) " (Final Lock)" else " (Draft)",
                                fontWeight = FontWeight.Bold,
                                style = MaterialTheme.typography.bodySmall,
                            )
                            Text("${ver.fileCount} file(s) · ${ver.linkCount} link(s) · ${ver.timestamp}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
    }

    if (showFinalConfirmation) {
        AlertDialog(
            onDismissRequest = { showFinalConfirmation = false },
            title = { Text("Finalize ${chosenRound.name} submission?") },
            text = { Text("You cannot edit files or links for this round once finalized.") },
            confirmButton = {
                TextButton(onClick = {
                    showFinalConfirmation = false
                    save(true)
                }) { Text("Confirm & Lock") }
            },
            dismissButton = {
                TextButton(onClick = { showFinalConfirmation = false }) { Text("Keep editing") }
            },
        )
    }
}
