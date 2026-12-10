package com.orin.mobile

import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

private data class TeamSummary(
    val name: String,
    val code: String,
    val leaderId: String,
    val eventId: String?,
    val memberIds: List<String>,
    val tasks: List<Map<String, Any?>>,
    val links: List<Map<String, Any?>>,
    val vault: List<Map<String, Any?>>,
)

private data class Message(
    val id: String,
    val sender: String,
    val text: String,
    val own: Boolean,
)

@Composable
fun TeamScreen(
    db: FirebaseFirestore,
    uid: String,
    displayName: String = "Member",
    registeredTeamEvents: List<Event> = emptyList(),
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    val storage = remember { OrinFirebase.storage() }
    val clipboard = LocalClipboardManager.current
    val uriHandler = LocalUriHandler.current

    var teamId by remember(uid) { mutableStateOf<String?>(null) }
    var loaded by remember(uid) { mutableStateOf(false) }
    var loadError by remember(uid) { mutableStateOf("") }
    var retryNonce by remember(uid) { mutableIntStateOf(0) }
    var team by remember(teamId) { mutableStateOf<TeamSummary?>(null) }
    var memberNames by remember(teamId) { mutableStateOf<List<String>>(emptyList()) }
    var linkedEventTitle by remember(teamId) { mutableStateOf("") }
    var messages by remember(teamId) { mutableStateOf(emptyList<Message>()) }

    var selectedEventId by remember(registeredTeamEvents) { mutableStateOf(registeredTeamEvents.firstOrNull()?.id) }
    var activeSection by remember { mutableStateOf("Chat") }
    var message by remember(teamId) { mutableStateOf("") }
    var teamName by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var newTaskTitle by remember { mutableStateOf("") }
    var newLinkTitle by remember { mutableStateOf("") }
    var newLinkUrl by remember { mutableStateOf("") }
    var uploadProgress by remember { mutableStateOf<Int?>(null) }
    var confirmAction by remember { mutableStateOf("") } // "leave" | "disband"
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var isErrorStatus by remember { mutableStateOf(false) }
    val chatListState = rememberLazyListState()

    DisposableEffect(uid, retryNonce) {
        loadError = ""
        val subscription = db.collection("users").document(uid).addSnapshotListener { profile, error ->
            if (error == null) {
                teamId = profile?.getString("teamId")
                loaded = true
            } else {
                loadError = error.localizedMessage ?: "Unable to load your team membership."
                loaded = true
            }
        }
        onDispose { subscription.remove() }
    }

    val currentId = teamId
    DisposableEffect(currentId) {
        if (currentId == null) return@DisposableEffect onDispose {}
        val ref = db.collection("teams").document(currentId)
        val teamListener = ref.addSnapshotListener { snapshot, error ->
            if (error == null && snapshot?.exists() == true) {
                val rawMembers = (snapshot.get("memberIds") as? List<*>)?.filterIsInstance<String>().orEmpty()
                val rawTasks = (snapshot.get("tasks") as? List<*>)?.mapNotNull { it as? Map<*, *> }?.map {
                    mapOf("id" to it["id"], "title" to it["title"], "status" to (it["status"] ?: "todo"))
                }.orEmpty()
                val rawLinks = (snapshot.get("links") as? List<*>)?.mapNotNull { it as? Map<*, *> }?.map {
                    mapOf("id" to it["id"], "title" to it["title"], "url" to it["url"])
                }.orEmpty()
                val rawVault = (snapshot.get("vault") as? List<*>)?.mapNotNull { it as? Map<*, *> }?.map {
                    mapOf(
                        "name" to it["name"],
                        "url" to it["url"],
                        "path" to it["path"],
                        "size" to it["size"],
                        "uploaderName" to it["uploaderName"],
                    )
                }.orEmpty()
                team = TeamSummary(
                    name = snapshot.getString("name").orEmpty(),
                    code = snapshot.getString("inviteCode").orEmpty(),
                    leaderId = snapshot.getString("leaderId").orEmpty(),
                    eventId = snapshot.getString("eventId"),
                    memberIds = rawMembers,
                    tasks = rawTasks,
                    links = rawLinks,
                    vault = rawVault,
                )
            } else {
                team = null
            }
        }
        val chatListener = ref.collection("messages").orderBy("timestamp").limitToLast(100)
            .addSnapshotListener { snapshot, err ->
                if (err == null) {
                    messages = snapshot?.documents.orEmpty().mapNotNull { doc ->
                        val text = doc.getString("text") ?: return@mapNotNull null
                        Message(
                            id = doc.id,
                            sender = doc.getString("displayName") ?: "Teammate",
                            text = text,
                            own = doc.getString("userId") == uid,
                        )
                    }
                }
            }
        onDispose { teamListener.remove(); chatListener.remove() }
    }

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) {
            runCatching { chatListState.animateScrollToItem(messages.lastIndex) }
        }
    }

    LaunchedEffect(team?.memberIds, team?.eventId) {
        val ids = team?.memberIds.orEmpty()
        memberNames = ids.map { id ->
            runCatching {
                val res = api.post("/api/profiles/directory/$id", JSONObject())
                res.optString("displayName").ifBlank { id.take(8) }
            }.getOrDefault(if (id == uid) displayName else id.take(8))
        }
        val evId = team?.eventId
        linkedEventTitle = if (!evId.isNullOrBlank()) {
            runCatching { db.collection("events").document(evId).get().await().getString("title").orEmpty() }.getOrDefault("")
        } else ""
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
                status = error.localizedMessage ?: "The team request failed."
            } finally {
                busy = false
            }
        }
    }

    val pickVaultFile = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val activeTeamId = currentId
        if (uri != null && activeTeamId != null) {
            perform {
                var sizeBytes = -1L
                val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
                    ?.use { result ->
                        if (result.moveToFirst()) {
                            val sizeIdx = result.getColumnIndex(OpenableColumns.SIZE)
                            if (sizeIdx >= 0 && !result.isNull(sizeIdx)) sizeBytes = result.getLong(sizeIdx)
                            result.getString(0)
                        } else null
                    }?.take(200) ?: "Vault file"
                if (sizeBytes > 50L * 1024L * 1024L) {
                    throw IllegalArgumentException("Vault files must be 50 MB or smaller.")
                }
                val safeName = name.replace(Regex("[^A-Za-z0-9._-]"), "_").takeLast(120)
                val path = "teams/$activeTeamId/vault/${System.currentTimeMillis()}_$safeName"
                uploadProgress = 0
                try {
                    val ref = storage.reference.child(path)
                    val task = ref.putFile(uri)
                    task.addOnProgressListener { snap ->
                        if (snap.totalByteCount > 0) {
                            uploadProgress = ((snap.bytesTransferred * 100) / snap.totalByteCount).toInt().coerceIn(0, 100)
                        }
                    }
                    task.await()
                    val downloadUrl = runCatching { ref.downloadUrl.await().toString() }.getOrDefault("")
                    val sizeLabel = if (sizeBytes > 0) "${"%.1f".format(sizeBytes / 1024.0)} KB" else "Uploaded"
                    val entry = mapOf(
                        "name" to name,
                        "path" to path,
                        "url" to downloadUrl,
                        "size" to sizeLabel,
                        "uploaderName" to displayName,
                    )
                    db.collection("teams").document(activeTeamId)
                        .update(mapOf("vault" to FieldValue.arrayUnion(entry), "updatedAt" to FieldValue.serverTimestamp())).await()
                    status = "Uploaded \"$name\" to Team Vault."
                } finally {
                    uploadProgress = null
                }
            }
        }
    }

    Column(Modifier.fillMaxSize().imePadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Team Workspace", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        if (status.isNotEmpty()) {
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = if (isErrorStatus) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.primaryContainer,
                ),
            ) {
                Text(
                    status,
                    Modifier.padding(12.dp),
                    style = MaterialTheme.typography.bodySmall,
                    color = if (isErrorStatus) MaterialTheme.colorScheme.onErrorContainer else MaterialTheme.colorScheme.onPrimaryContainer,
                )
            }
        }

        if (!loaded) {
            Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
        } else if (loadError.isNotBlank() && currentId == null) {
            OrinRetryCard(loadError, onRetry = { retryNonce += 1 })
        } else if (currentId == null) {
            if (registeredTeamEvents.isNotEmpty()) {
                Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Link Team to Event (Optional)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            item {
                                FilterChip(selected = selectedEventId == null, onClick = { selectedEventId = null }, label = { Text("General") })
                            }
                            items(registeredTeamEvents, key = { it.id }) { ev ->
                                FilterChip(selected = selectedEventId == ev.id, onClick = { selectedEventId = ev.id }, label = { Text(ev.title, maxLines = 1) })
                            }
                        }
                    }
                }
            }

            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Create a New Team", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    OutlinedTextField(teamName, { teamName = it }, label = { Text("Team name (2–100 chars)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Button(
                        enabled = !busy && teamName.trim().length in 2..100,
                        onClick = {
                            perform {
                                val payload = JSONObject().put("name", teamName.trim())
                                payload.put("eventId", selectedEventId ?: JSONObject.NULL)
                                api.post("/api/teams/create", payload)
                                teamName = ""
                            }
                        },
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) { Text("Create Team") }
                }
            }

            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Join via Invite Code", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    OutlinedTextField(code, { code = it }, label = { Text("Invite code (6-char or 24-hex)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedButton(
                        enabled = !busy && code.isNotBlank(),
                        onClick = {
                            perform {
                                api.post("/api/teams/join", JSONObject().put("code", code.trim().uppercase()))
                                code = ""
                            }
                        },
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) { Text("Join Team") }
                }
            }
        } else {
            val current = team
            if (current == null) {
                LinearProgressIndicator(Modifier.fillMaxWidth())
                return@Column
            }
            val isLeader = current.leaderId == uid

            Card(
                Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)),
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(current.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                            Text("Code: ${current.code} · ${current.memberIds.size} member(s)", style = MaterialTheme.typography.bodySmall)
                            if (linkedEventTitle.isNotBlank()) {
                                Text("Event: $linkedEventTitle", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                            }
                        }
                        OrinStatusPill(if (isLeader) "Leader" else "Member")
                    }
                    if (memberNames.isNotEmpty()) {
                        Text("Members: ${memberNames.joinToString(", ")}", style = MaterialTheme.typography.labelSmall)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = {
                            clipboard.setText(AnnotatedString(current.code))
                            status = "Invite code copied."
                        }) { Text("Copy Code") }
                        if (isLeader) {
                            TextButton(enabled = !busy, onClick = { confirmAction = "disband" }) {
                                Text("Disband Team", color = MaterialTheme.colorScheme.error)
                            }
                        } else {
                            TextButton(enabled = !busy, onClick = { confirmAction = "leave" }) {
                                Text("Leave Team", color = MaterialTheme.colorScheme.error)
                            }
                        }
                    }
                }
            }

            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(listOf("Chat", "Tasks", "Links", "Vault")) { section ->
                    FilterChip(
                        selected = activeSection == section,
                        onClick = { activeSection = section },
                        label = { Text(section) },
                    )
                }
            }

            when (activeSection) {
                "Tasks" -> {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(newTaskTitle, { newTaskTitle = it }, label = { Text("Add milestone task") }, singleLine = true, modifier = Modifier.weight(1f))
                        Button(
                            enabled = !busy && newTaskTitle.isNotBlank(),
                            onClick = {
                                val nextTasks = current.tasks + mapOf(
                                    "id" to "task_${System.currentTimeMillis()}",
                                    "title" to newTaskTitle.trim(),
                                    "status" to "todo",
                                )
                                newTaskTitle = ""
                                perform {
                                    db.collection("teams").document(currentId)
                                        .update(mapOf("tasks" to nextTasks, "updatedAt" to FieldValue.serverTimestamp())).await()
                                }
                            },
                            modifier = Modifier.heightIn(min = 48.dp),
                        ) { Text("Add") }
                    }

                    LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (current.tasks.isEmpty()) {
                            item { OrinEmptyCard("No shared tasks", "Add milestones here so teammates can track progress across To Do, In Progress, and Done.") }
                        }
                        itemsIndexed(current.tasks) { idx, task ->
                            val taskTitle = task["title"]?.toString().orEmpty()
                            val taskStatus = task["status"]?.toString() ?: "todo"
                            Card(
                                onClick = {
                                    val nextStatus = when (taskStatus) {
                                        "todo" -> "in-progress"
                                        "in-progress" -> "done"
                                        else -> "todo"
                                    }
                                    val updated = current.tasks.mapIndexed { i, t -> if (i == idx) t + ("status" to nextStatus) else t }
                                    perform {
                                        db.collection("teams").document(currentId)
                                            .update(mapOf("tasks" to updated, "updatedAt" to FieldValue.serverTimestamp())).await()
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(Modifier.padding(14.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text(taskTitle, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                        OrinStatusPill(
                                            when (taskStatus) {
                                                "done" -> "Done"
                                                "in-progress" -> "In Progress"
                                                else -> "To Do"
                                            },
                                        )
                                        if (isLeader) {
                                            TextButton(enabled = !busy, onClick = {
                                                val updated = current.tasks.filterIndexed { i, _ -> i != idx }
                                                perform {
                                                    db.collection("teams").document(currentId)
                                                        .update(mapOf("tasks" to updated, "updatedAt" to FieldValue.serverTimestamp())).await()
                                                }
                                            }) { Text("Del") }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                "Links" -> {
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(newLinkTitle, { newLinkTitle = it }, label = { Text("Resource title (GitHub / Figma)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            OutlinedTextField(newLinkUrl, { newLinkUrl = it }, label = { Text("https://...") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            Button(
                                enabled = !busy && newLinkTitle.isNotBlank() && newLinkUrl.trim().startsWith("https://"),
                                onClick = {
                                    val nextLinks = current.links + mapOf(
                                        "id" to "link_${System.currentTimeMillis()}",
                                        "title" to newLinkTitle.trim(),
                                        "url" to newLinkUrl.trim(),
                                    )
                                    newLinkTitle = ""
                                    newLinkUrl = ""
                                    perform {
                                        db.collection("teams").document(currentId)
                                            .update(mapOf("links" to nextLinks, "updatedAt" to FieldValue.serverTimestamp())).await()
                                    }
                                },
                                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                            ) { Text("Save Quick Link") }
                        }
                    }

                    LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (current.links.isEmpty()) {
                            item { OrinEmptyCard("No quick links saved", "Pin shared repos, decks, or design docs for your team.") }
                        }
                        itemsIndexed(current.links) { idx, link ->
                            val title = link["title"]?.toString().orEmpty()
                            val url = link["url"]?.toString().orEmpty()
                            Card(onClick = { runCatching { uriHandler.openUri(url) } }, modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.padding(14.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(title.ifEmpty { "Resource link" }, fontWeight = FontWeight.Bold)
                                        Text(url, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                                    }
                                    if (isLeader) {
                                        TextButton(enabled = !busy, onClick = {
                                            val updated = current.links.filterIndexed { i, _ -> i != idx }
                                            perform {
                                                db.collection("teams").document(currentId)
                                                    .update(mapOf("links" to updated, "updatedAt" to FieldValue.serverTimestamp())).await()
                                            }
                                        }) { Text("Del") }
                                    }
                                }
                            }
                        }
                    }
                }

                "Vault" -> {
                    uploadProgress?.let { pct ->
                        LinearProgressIndicator(progress = { pct / 100f }, modifier = Modifier.fillMaxWidth())
                        Text("Uploading to Team Vault: $pct%", style = MaterialTheme.typography.labelSmall)
                    }
                    Button(
                        enabled = !busy,
                        onClick = { pickVaultFile.launch(arrayOf("*/*")) },
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) { Text("Upload File to Vault") }

                    LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (current.vault.isEmpty()) {
                            item { OrinEmptyCard("Vault is empty", "Share slides, PDFs, or reference bundles with teammates (up to 50 MB).") }
                        }
                        itemsIndexed(current.vault) { idx, entry ->
                            val name = entry["name"]?.toString().orEmpty().ifBlank { "Shared file" }
                            val url = entry["url"]?.toString().orEmpty()
                            val size = entry["size"]?.toString().orEmpty()
                            val uploader = entry["uploaderName"]?.toString().orEmpty()
                            Card(
                                onClick = { if (url.startsWith("https://")) runCatching { uriHandler.openUri(url) } },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(Modifier.padding(14.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(name, fontWeight = FontWeight.Bold)
                                        val meta = listOf(size, uploader).filter { it.isNotBlank() }.joinToString(" · ")
                                        if (meta.isNotBlank()) Text(meta, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    if (isLeader) {
                                        TextButton(enabled = !busy, onClick = {
                                            val updated = current.vault.filterIndexed { i, _ -> i != idx }
                                            perform {
                                                db.collection("teams").document(currentId)
                                                    .update(mapOf("vault" to updated, "updatedAt" to FieldValue.serverTimestamp())).await()
                                            }
                                        }) { Text("Del") }
                                    }
                                }
                            }
                        }
                    }
                }

                else -> {
                    LazyColumn(Modifier.weight(1f), state = chatListState, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (messages.isEmpty()) {
                            item { OrinEmptyCard("Team chat ready", "Say hello to coordinate tasks and project deliverables.") }
                        }
                        items(messages, key = { it.id }) { m ->
                            Card(
                                Modifier.fillMaxWidth(),
                                colors = CardDefaults.cardColors(
                                    containerColor = if (m.own) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)
                                    else MaterialTheme.colorScheme.surface,
                                ),
                            ) {
                                Column(Modifier.padding(12.dp)) {
                                    Text(m.sender, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                                    Text(m.text, style = MaterialTheme.typography.bodyMedium)
                                }
                            }
                        }
                    }

                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(message, { message = it }, label = { Text("Message team") }, singleLine = true, modifier = Modifier.weight(1f))
                        Button(
                            enabled = !busy && message.trim().isNotEmpty(),
                            onClick = {
                                val text = message.trim()
                                message = ""
                                perform {
                                    db.collection("teams").document(currentId).collection("messages")
                                        .add(
                                            mapOf(
                                                "userId" to uid,
                                                "displayName" to displayName,
                                                "text" to text,
                                                "timestamp" to FieldValue.serverTimestamp(),
                                            ),
                                        ).await()
                                }
                            },
                            modifier = Modifier.heightIn(min = 48.dp),
                        ) { Text("Send") }
                    }
                }
            }
        }
    }

    if (confirmAction.isNotBlank() && currentId != null) {
        val isDisband = confirmAction == "disband"
        AlertDialog(
            onDismissRequest = { confirmAction = "" },
            title = { Text(if (isDisband) "Disband team?" else "Leave team?") },
            text = {
                Text(
                    if (isDisband) "Disbanding removes all members and closes this invite code permanently."
                    else "You will lose access to this team's chat, tasks, and vault until invited back.",
                )
            },
            confirmButton = {
                TextButton(
                    colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
                    onClick = {
                        confirmAction = ""
                        perform {
                            val endpoint = if (isDisband) "/api/teams/$currentId/disband" else "/api/teams/$currentId/leave"
                            api.post(endpoint, JSONObject())
                        }
                    },
                ) { Text(if (isDisband) "Disband" else "Leave") }
            },
            dismissButton = { TextButton(onClick = { confirmAction = "" }) { Text("Cancel") } },
        )
    }
}
