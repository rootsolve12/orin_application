package app.orin.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.orin.data.MentorRequestRow
import app.orin.data.OrinApi
import kotlinx.coroutines.launch

private fun statusText(s: String) = when (s) {
    "open" -> "Waiting for a mentor"
    "claimed" -> "A mentor picked this up"
    "answered" -> "Answered"
    else -> "Closed"
}

/** Ask a mentor at your college, and read the answers. Three open requests at a time. */
@Composable
fun MentorsSection(api: OrinApi) {
    var rows by remember { mutableStateOf<List<MentorRequestRow>?>(null) }
    var topic by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableStateOf(0) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(reload) {
        rows = runCatching { api.mentorRequests() }.getOrDefault(emptyList())
    }
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Column {
                Text("Ask a mentor", style = MaterialTheme.typography.titleMedium)
                Text("Organizers and admins from your college answer here.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 2.dp, bottom = 8.dp))
                OutlinedTextField(topic, { topic = it.take(120) }, label = { Text("Topic") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(message, { message = it.take(2000) }, label = { Text("What do you need help with?") }, minLines = 3, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
                Button(
                    enabled = !busy && topic.trim().length >= 3 && message.trim().length >= 10,
                    onClick = {
                        busy = true; error = null
                        scope.launch {
                            try { api.askMentor(topic, message); topic = ""; message = ""; reload++ } catch (e: Exception) { error = friendly(e) }
                            busy = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                ) { Text(if (busy) "Sending…" else "Send request") }
            }
        }
        val list = rows
        if (list != null && list.isEmpty()) item { Text("No requests yet.", style = MaterialTheme.typography.bodyMedium) }
        items(list.orEmpty(), key = { it.id }) { r ->
            OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text(r.topic, style = MaterialTheme.typography.titleSmall)
                    Text(statusText(r.status), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                    Text(r.message, modifier = Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodyMedium)
                    r.answer?.let { Text("Answer: $it", modifier = Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodyMedium) }
                    if (r.status != "closed") {
                        TextButton(onClick = { scope.launch { runCatching { api.closeMentorRequest(r.id) }; reload++ } }) { Text("Close request") }
                    }
                }
            }
        }
    }
}
