package com.orin.mobile

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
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

    Text("Team workspace", style = MaterialTheme.typography.titleLarge)
    if (status.isNotEmpty()) Text(status)
    if (!loaded) {
        if (status.isEmpty()) CircularProgressIndicator()
    } else if (currentId == null) {
        OutlinedTextField(teamName, { teamName = it }, label = { Text("Team name") }, singleLine = true)
        Button(enabled = !busy && teamName.trim().length in 2..100, onClick = {
            perform {
                api.post("/api/teams/create", JSONObject().put("name", teamName.trim()))
                teamName = ""
            }
        }) { Text("Create team") }
        OutlinedTextField(code, { code = it }, label = { Text("Invite code") }, singleLine = true)
        Button(enabled = !busy && code.isNotBlank(), onClick = {
            perform {
                api.post("/api/teams/join", JSONObject().put("code", code.trim()))
                code = ""
            }
        }) { Text("Join team") }
    } else {
        val current = team
        if (current == null) {
            LinearProgressIndicator(Modifier.fillMaxWidth())
            return
        }
        Text(current.name, style = MaterialTheme.typography.titleMedium)
        TextButton(onClick = {
            clipboard.setText(AnnotatedString(current.code))
            status = "Invite code copied."
        }) { Text("Copy invite code") }
        if (current.leaderId != uid) {
            TextButton(enabled = !busy, onClick = {
                perform { api.post("/api/teams/$currentId/leave", JSONObject()) }
            }) { Text("Leave team") }
        }
        LazyColumn(Modifier.heightIn(max = 260.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(messages, key = { it.id }) { entry ->
                Text(if (entry.own) "You: ${entry.text}" else entry.text)
            }
        }
        OutlinedTextField(message, { message = it }, label = { Text("Message") }, modifier = Modifier.fillMaxWidth())
        Button(enabled = !busy && message.trim().length in 1..4000, onClick = {
            perform {
                db.collection("teams").document(currentId).collection("messages")
                    .add(mapOf("userId" to uid, "text" to message.trim(), "timestamp" to FieldValue.serverTimestamp()))
                    .await()
                message = ""
            }
        }) { Text("Send") }
    }
}
