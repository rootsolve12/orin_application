package com.orin.mobile

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

private data class TeamSummary(val name: String, val code: String, val leaderId: String)
private data class Message(val id: String, val text: String, val own: Boolean)

@Composable
fun TeamScreen(db: FirebaseFirestore, uid: String) {
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    val clipboard = LocalClipboardManager.current
    var teamId by remember(uid) { mutableStateOf<String?>(null) }
    var loaded by remember(uid) { mutableStateOf(false) }
    var team by remember(teamId) { mutableStateOf<TeamSummary?>(null) }
    var messages by remember(teamId) { mutableStateOf(emptyList<Message>()) }
    var message by remember(teamId) { mutableStateOf("") }
    var teamName by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }

    DisposableEffect(uid) {
        val subscription = db.collection("users").document(uid).addSnapshotListener { profile, error ->
            if (error == null) {
                teamId = profile?.getString("teamId")
                loaded = true
            } else {
                status = "Unable to load your team membership."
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
                team = TeamSummary(snapshot.getString("name").orEmpty(), snapshot.getString("inviteCode").orEmpty(), snapshot.getString("leaderId").orEmpty())
            } else {
                team = null
            }
        }
        val chatListener = ref.collection("messages").orderBy("timestamp").limitToLast(100)
            .addSnapshotListener { snapshot, _ ->
                messages = snapshot?.documents.orEmpty().mapNotNull { doc ->
                    val text = doc.getString("text") ?: return@mapNotNull null
                    Message(doc.id, text, doc.getString("userId") == uid)
                }
            }
        onDispose { teamListener.remove(); chatListener.remove() }
    }

    fun perform(action: suspend () -> Unit) {
        busy = true
        status = ""
        scope.launch {
            try {
                action()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                status = error.localizedMessage ?: "The team request failed."
            } finally {
                busy = false
            }
        }
    }

    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Team Workspace", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        if (status.isNotEmpty()) Text(status, color = MaterialTheme.colorScheme.primary)
        if (!loaded) {
            if (status.isEmpty()) CircularProgressIndicator()
        } else if (currentId == null) {
            OutlinedTextField(teamName, { teamName = it }, label = { Text("Team name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Button(enabled = !busy && teamName.trim().length in 2..100, onClick = {
                perform {
                    api.post("/api/teams/create", JSONObject().put("name", teamName.trim()))
                    teamName = ""
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("Create team") }
            OutlinedTextField(code, { code = it }, label = { Text("Invite code") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedButton(enabled = !busy && code.isNotBlank(), onClick = {
                perform {
                    api.post("/api/teams/join", JSONObject().put("code", code.trim()))
                    code = ""
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("Join team") }
        } else {
            val current = team
            if (current == null) {
                LinearProgressIndicator(Modifier.fillMaxWidth())
                return@Column
            }
            Card(Modifier.fillMaxWidth()) {
                Row(
                    Modifier.padding(14.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Text(current.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text("Invite code: ${current.code}", style = MaterialTheme.typography.bodySmall)
                    }
                    Row {
                        TextButton(onClick = {
                            clipboard.setText(AnnotatedString(current.code))
                            status = "Invite code copied."
                        }) { Text("Copy") }
                        if (current.leaderId != uid) {
                            TextButton(enabled = !busy, onClick = {
                                perform { api.post("/api/teams/$currentId/leave", JSONObject()) }
                            }) { Text("Leave") }
                        }
                    }
                }
            }
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(messages, key = { it.id }) { m ->
                    Card(Modifier.fillMaxWidth()) {
                        Text(
                            if (m.own) "You: ${m.text}" else m.text,
                            Modifier.padding(12.dp),
                        )
                    }
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(message, { message = it }, label = { Text("Message") }, modifier = Modifier.weight(1f), singleLine = true)
                Button(enabled = !busy && message.trim().length in 1..2000, onClick = {
                    val sent = message.trim()
                    message = ""
                    db.collection("teams").document(currentId).collection("messages")
                        .add(mapOf("userId" to uid, "text" to sent, "timestamp" to FieldValue.serverTimestamp()))
                        .addOnFailureListener { status = "Unable to send message."; message = sent }
                }) { Text("Send") }
            }
        }
    }
}

@Composable
fun DemoTeamScreen(demo: DemoState) {
    val clipboard = LocalClipboardManager.current
    var teamNameInput by remember { mutableStateOf("") }
    var inviteInput by remember { mutableStateOf("") }
    var chatInput by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Team Workspace", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        if (notice.isNotBlank()) Text(notice, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)

        if (demo.teamName == null) {
            OutlinedTextField(teamNameInput, { teamNameInput = it }, label = { Text("New team name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
            Button(
                enabled = teamNameInput.trim().length >= 2,
                onClick = {
                    AndroidDemoStore.createOrJoinTeam(teamNameInput.trim())
                    teamNameInput = ""
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Create team") }
            OutlinedTextField(inviteInput, { inviteInput = it }, label = { Text("Invite code") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
            OutlinedButton(
                enabled = inviteInput.isNotBlank(),
                onClick = {
                    AndroidDemoStore.createOrJoinTeam("Joined Team (${inviteInput.trim().uppercase()})", inviteInput.trim().uppercase())
                    inviteInput = ""
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Join team") }
        } else {
            Card(Modifier.fillMaxWidth()) {
                Row(
                    Modifier.padding(14.dp).fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Text(demo.teamName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text("Invite code: ${demo.teamCode}", style = MaterialTheme.typography.bodySmall)
                    }
                    Row {
                        TextButton(onClick = {
                            clipboard.setText(AnnotatedString(demo.teamCode))
                            notice = "Invite code copied."
                        }) { Text("Copy") }
                        TextButton(onClick = { AndroidDemoStore.leaveTeam() }) { Text("Leave") }
                    }
                }
            }
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(demo.teamMessages, key = { it.id }) { m ->
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                if (m.own) "You (${m.senderName})" else m.senderName,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary,
                            )
                            Text(m.text, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(chatInput, { chatInput = it }, label = { Text("Message teammates") }, modifier = Modifier.weight(1f), singleLine = true)
                Button(
                    enabled = chatInput.isNotBlank(),
                    onClick = {
                        AndroidDemoStore.sendTeamMessage(chatInput.trim())
                        chatInput = ""
                    },
                ) { Text("Send") }
            }
        }
    }
}
