package com.orin.mobile

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
fun OrganizerOperations(db: FirebaseFirestore, uid: String, events: List<Event>) {
    var selected by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var result by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    val scanner = rememberLauncherForActivityResult(ScanContract()) { scanned ->
        val code = scanned.contents
        if (code != null) {
            busy = true
            scope.launch {
                try {
                    require(code.matches(Regex("orin-pass:[A-Za-z0-9_-]{43}"))) { "Scan an ORIN attendance pass." }
                    api.post("/api/attendance/$selected/check-in", JSONObject().put("code", code))
                    result = "Attendance confirmed."
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (error: Exception) {
                    result = error.localizedMessage ?: "Unable to check in this participant."
                } finally {
                    busy = false
                }
            }
        }
    }
    Text("Event communications", style = MaterialTheme.typography.titleLarge)
    LazyColumn(Modifier.weightForList(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items(events, key = { it.id }) { e -> FilterChip(selected = selected == e.id, onClick = { selected = e.id }, label = { Text(e.title) }) }
    }
    OutlinedButton(
        enabled = !busy && events.any { it.id == selected && it.status in listOf("Active", "Published") },
        onClick = {
            scanner.launch(ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                .setPrompt("Scan the participant’s ORIN attendance pass").setBeepEnabled(false))
        },
    ) { Text("Scan attendance pass") }
    OutlinedTextField(message, { message = it }, label = { Text("Announcement") }, modifier = Modifier.fillMaxWidth())
    Button(enabled = !busy && events.any { it.id == selected } && message.trim().length in 1..2000, onClick = {
        busy = true
        db.collection("events").document(selected).collection("announcements").add(mapOf("organizerId" to uid, "message" to message.trim(), "pinned" to false, "createdAt" to FieldValue.serverTimestamp())).addOnCompleteListener {
            busy = false
            result = if (it.isSuccessful) "Announcement published." else "Announcement failed."
            if (it.isSuccessful) message = ""
        }
    }) { Text("Publish announcement") }
    if (result.isNotEmpty()) Text(result)
}
private fun Modifier.weightForList(): Modifier = this.heightIn(max = 180.dp)
