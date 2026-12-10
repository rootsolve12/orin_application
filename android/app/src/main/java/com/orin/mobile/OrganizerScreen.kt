package com.orin.mobile

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

private data class LiveRegistrant(val uid: String, val name: String, val institute: String, val status: String)

@Composable
fun OrganizerOperations(db: FirebaseFirestore, uid: String, events: List<Event>) {
    var selected by remember { mutableStateOf(events.firstOrNull()?.id.orEmpty()) }
    var message by remember { mutableStateOf("") }
    var result by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var roster by remember { mutableStateOf(emptyList<LiveRegistrant>()) }
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }

    LaunchedEffect(events) {
        if (selected.isEmpty() && events.isNotEmpty()) selected = events.first().id
    }

    DisposableEffect(selected) {
        if (selected.isBlank()) {
            roster = emptyList()
            return@DisposableEffect onDispose {}
        }
        val listener = db.collection("events").document(selected).collection("registrations")
            .addSnapshotListener { snap, _ ->
                roster = snap?.documents.orEmpty().map { doc ->
                    val first = doc.getString("firstName").orEmpty()
                    val last = doc.getString("lastName").orEmpty()
                    val fullName = "$first $last".trim().ifEmpty { doc.id }
                    LiveRegistrant(
                        uid = doc.id,
                        name = fullName,
                        institute = doc.getString("institute").orEmpty(),
                        status = doc.getString("status") ?: "Pending",
                    )
                }
            }
        onDispose { listener.remove() }
    }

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

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("Organizer Operations", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
            if (events.isEmpty()) {
                Text("Create an event on ORIN Web to manage operations here.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(events, key = { it.id }) { e ->
                        FilterChip(selected = selected == e.id, onClick = { selected = e.id }, label = { Text(e.title) })
                    }
                }
            }
        }

        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Check-in & Communications", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    OutlinedButton(
                        enabled = !busy && events.any { it.id == selected && it.status in listOf("Active", "Published", "In Progress") },
                        onClick = {
                            scanner.launch(
                                ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                                    .setPrompt("Scan the participant’s ORIN attendance pass")
                                    .setBeepEnabled(false),
                            )
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Scan attendance pass") }

                    OutlinedTextField(message, { message = it }, label = { Text("Announcement") }, modifier = Modifier.fillMaxWidth())
                    Button(
                        enabled = !busy && events.any { it.id == selected } && message.trim().length in 1..2000,
                        onClick = {
                            busy = true
                            db.collection("events").document(selected).collection("announcements")
                                .add(mapOf("organizerId" to uid, "message" to message.trim(), "pinned" to false, "createdAt" to FieldValue.serverTimestamp()))
                                .addOnCompleteListener {
                                    busy = false
                                    result = if (it.isSuccessful) "Announcement published." else "Announcement failed."
                                    if (it.isSuccessful) message = ""
                                }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Publish announcement") }
                    if (result.isNotEmpty()) Text(result, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                }
            }
        }

        item { Text("Live Registrations (${roster.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        if (roster.isEmpty()) {
            item { Text("No registrations loaded for this event yet.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            items(roster, key = { it.uid }) { entry ->
                Card(Modifier.fillMaxWidth()) {
                    Row(
                        Modifier.padding(14.dp).fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(entry.name, fontWeight = FontWeight.Bold)
                            if (entry.institute.isNotBlank()) {
                                Text(entry.institute, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        OrinStatusPill(entry.status)
                    }
                }
            }
        }
    }
}

@Composable
fun DemoOrganizerOperations(demo: DemoState) {
    var selected by remember(demo.events) { mutableStateOf(demo.events.firstOrNull()?.id.orEmpty()) }
    var message by remember { mutableStateOf("") }
    var feedback by remember { mutableStateOf("") }
    val regsForEvent = demo.registrations.filter { it.eventId == selected }
    val approvedCount = regsForEvent.count { it.status == "Approved" }
    val evalCount = demo.evaluationAssignments.count { it.eventId == selected && it.status in listOf("Evaluated", "Shortlisted") }
    val resultsPublished = selected in demo.resultsPublishedEvents

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("Organizer Operations", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(demo.events, key = { it.id }) { e ->
                    FilterChip(selected = selected == e.id, onClick = { selected = e.id }, label = { Text(e.title) })
                }
            }
        }

        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Card(Modifier.weight(1f)) {
                    Column(Modifier.padding(12.dp)) {
                        Text("${regsForEvent.size}", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                        Text("Applicants", style = MaterialTheme.typography.labelSmall)
                    }
                }
                Card(Modifier.weight(1f)) {
                    Column(Modifier.padding(12.dp)) {
                        Text("$approvedCount", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                        Text("Approved", style = MaterialTheme.typography.labelSmall)
                    }
                }
                Card(Modifier.weight(1f)) {
                    Column(Modifier.padding(12.dp)) {
                        Text("$evalCount", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                        Text("Evaluated", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }

        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Live Check-in & Broadcast", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    OutlinedButton(
                        onClick = { feedback = "Demo QR Check-in simulated: Pass verified for Aarav Sharma." },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Simulate QR Pass Check-In") }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            enabled = selected.isNotBlank() && !resultsPublished,
                            onClick = {
                                AndroidDemoStore.publishDemoResults(selected)
                                feedback = "Official rankings & results published."
                            },
                            modifier = Modifier.weight(1f),
                        ) { Text(if (resultsPublished) "Results Live" else "Publish Results") }
                        Button(
                            enabled = selected.isNotBlank(),
                            onClick = {
                                val issued = AndroidDemoStore.issueDemoCredentials(selected)
                                feedback = if (issued > 0) "Issued $issued verified credential(s)." else "All approved participants already hold credentials."
                            },
                            modifier = Modifier.weight(1f),
                        ) { Text("Issue Certs") }
                    }
                    OutlinedTextField(
                        value = message,
                        onValueChange = { message = it },
                        label = { Text("Broadcast announcement") },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Button(
                        enabled = message.isNotBlank() && selected.isNotBlank(),
                        onClick = {
                            AndroidDemoStore.publishAnnouncement(selected, message.trim())
                            message = ""
                            feedback = "Announcement broadcast to event attendees."
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Publish announcement") }
                    if (feedback.isNotBlank()) Text(feedback, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                }
            }
        }

        item { Text("Applicant Review Queue (${regsForEvent.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        if (regsForEvent.isEmpty()) {
            item { Text("No applicants for this event yet.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            items(regsForEvent, key = { "${it.eventId}-${it.uid}" }) { reg ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(reg.participantName, fontWeight = FontWeight.Bold)
                                Text(reg.institution, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            OrinStatusPill(reg.status)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { AndroidDemoStore.updateRegistrationDecision(reg.eventId, reg.uid, "Approved") }) {
                                Text("Approve")
                            }
                            OutlinedButton(onClick = { AndroidDemoStore.updateRegistrationDecision(reg.eventId, reg.uid, "Waitlisted") }) {
                                Text("Waitlist")
                            }
                            TextButton(onClick = { AndroidDemoStore.updateRegistrationDecision(reg.eventId, reg.uid, "Rejected") }) {
                                Text("Reject")
                            }
                        }
                    }
                }
            }
        }
    }
}
