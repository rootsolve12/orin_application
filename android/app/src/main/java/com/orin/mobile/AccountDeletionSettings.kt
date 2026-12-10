package com.orin.mobile

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
fun AccountDeletionSettings() {
    val scope = rememberCoroutineScope()
    var confirm by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    TextButton(enabled = !busy, onClick = { confirm = true }) {
        Text("Request account deletion")
    }
    if (message.isNotBlank()) Text(message)
    if (confirm) AlertDialog(
        onDismissRequest = { confirm = false },
        title = { Text("Request account deletion?") },
        text = { Text("ORIN will review your request to delete this account and associated personal data.") },
        confirmButton = {
            TextButton(onClick = {
                confirm = false
                busy = true
                scope.launch {
                    try {
                        OrinApiClient().post("/api/account/deletion-request", JSONObject())
                        message = "Your deletion request is awaiting review."
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (error: Exception) {
                        message = error.localizedMessage ?: "Unable to submit your request."
                    } finally {
                        busy = false
                    }
                }
            }) { Text("Send request") }
        },
        dismissButton = { TextButton(onClick = { confirm = false }) { Text("Keep account") } },
    )
}
