package com.orin.mobile

import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
fun AccountDeletionSettings() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    var confirm by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                enabled = !busy,
                onClick = {
                    busy = true
                    message = ""
                    scope.launch {
                        try {
                            val json = api.postRawText("/api/account/export")
                            val share = Intent(Intent.ACTION_SEND).apply {
                                type = "application/json"
                                putExtra(Intent.EXTRA_SUBJECT, "ORIN Account Data Export")
                                putExtra(Intent.EXTRA_TEXT, json.take(80_000))
                            }
                            context.startActivity(Intent.createChooser(share, "Save or share ORIN export"))
                            message = "Account export prepared."
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (error: Exception) {
                            message = error.localizedMessage ?: "Sign out and sign back in within 5 minutes to export data."
                        } finally {
                            busy = false
                        }
                    }
                },
                modifier = Modifier.weight(1f).heightIn(min = 48.dp),
            ) { Text("Export Data") }

            TextButton(
                enabled = !busy,
                onClick = { confirm = true },
                modifier = Modifier.weight(1f).heightIn(min = 48.dp),
            ) { Text("Delete Account") }
        }
        if (message.isNotBlank()) Text(message)
    }

    if (confirm) {
        AlertDialog(
            onDismissRequest = { confirm = false },
            title = { Text("Request account deletion?") },
            text = { Text("ORIN will review your request to delete this account and associated personal data. Recent sign-in (under 5 minutes) is required.") },
            confirmButton = {
                TextButton(onClick = {
                    confirm = false
                    busy = true
                    scope.launch {
                        try {
                            api.post("/api/account/deletion-request", JSONObject())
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
}
