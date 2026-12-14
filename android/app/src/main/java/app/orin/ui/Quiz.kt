package app.orin.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import app.orin.data.ApiException
import app.orin.data.OrinApi
import app.orin.data.QuizPayload
import kotlinx.coroutines.launch

/** Answers are graded on the server; the correct options never reach this device. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuizScreen(api: OrinApi, roundId: String, title: String, onBack: () -> Unit) {
    var payload by remember { mutableStateOf<QuizPayload?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val chosen = remember { mutableStateMapOf<String, Int>() }
    val scope = rememberCoroutineScope()
    fun msg(e: Exception) = (e as? ApiException)?.message ?: "Something went wrong. Try again."

    LaunchedEffect(roundId) {
        try {
            val p = api.quizStart(roundId)
            chosen.putAll(p.attempt.answers)
            payload = p
        } catch (e: Exception) { error = msg(e) }
    }
    Scaffold(topBar = { TopAppBar(title = { Text(title, maxLines = 1) }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        val p = payload
        Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (p == null) {
                Text(error ?: "Loading…", color = if (error != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onBackground)
            } else if (p.attempt.submittedAt != null) {
                Text("Quiz submitted", style = MaterialTheme.typography.headlineSmall)
                if (p.attempt.score != null && p.attempt.maxScore != null) {
                    Text("Your score: ${"%.1f".format(p.attempt.score)} of ${"%.1f".format(p.attempt.maxScore)}", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
                }
            } else {
                p.attempt.deadline?.let { Text("Ends ${whenText(it)}. Answers save as you go.", style = MaterialTheme.typography.bodySmall) }
                p.questions.sortedBy { it.position }.forEachIndexed { i, q ->
                    OrinCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(14.dp)) {
                            Text("${i + 1}. ${q.prompt}", style = MaterialTheme.typography.titleSmall)
                            q.options.forEachIndexed { idx, option ->
                                Row(
                                    Modifier.fillMaxWidth().selectable(selected = chosen[q.id] == idx, role = Role.RadioButton, onClick = {
                                        chosen[q.id] = idx
                                        scope.launch { try { api.quizSave(p.attempt.id, q.id, idx) } catch (e: Exception) { error = msg(e) } }
                                    }),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    RadioButton(selected = chosen[q.id] == idx, onClick = null)
                                    Text(option, modifier = Modifier.padding(start = 8.dp, top = 6.dp, bottom = 6.dp))
                                }
                            }
                        }
                    }
                }
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                Button(
                    enabled = !busy,
                    onClick = {
                        busy = true; error = null
                        scope.launch { try { payload = api.quizSubmit(p.attempt.id) } catch (e: Exception) { error = msg(e) }; busy = false }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text(if (busy) "Submitting…" else "Submit quiz") }
            }
        }
    }
}
