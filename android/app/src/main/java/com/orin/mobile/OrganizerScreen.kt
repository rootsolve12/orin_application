package com.orin.mobile

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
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
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

private data class LiveRegistrant(
    val uid: String,
    val name: String,
    val institute: String,
    val status: String,
    val checkedIn: Boolean,
)

private data class OrganizerAnnouncement(
    val id: String,
    val message: String,
    val pinned: Boolean,
    val createdMs: Long,
)

private data class CheckInOutcome(
    val success: Boolean,
    val title: String,
    val participantName: String,
    val institute: String,
    val detail: String,
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OrganizerOperations(
    db: FirebaseFirestore,
    uid: String,
    events: List<Event>,
    loading: Boolean = false,
    error: String? = null,
    onRetry: () -> Unit = {},
) {
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    val uriHandler = LocalUriHandler.current
    val clipboard = LocalClipboardManager.current
    val repository = remember(db) { EventsRepository(db) }

    var eventFilter by remember { mutableStateOf("All") }
    val filteredEvents = remember(events, eventFilter) {
        when (eventFilter) {
            "All" -> events
            "Published" -> events.filter { it.status in listOf("Published", "Active") }
            else -> events.filter { it.status.equals(eventFilter, ignoreCase = true) }
        }
    }

    var selectedId by remember { mutableStateOf(events.firstOrNull()?.id.orEmpty()) }
    LaunchedEffect(filteredEvents, events) {
        if (selectedId.isBlank() || filteredEvents.none { it.id == selectedId }) {
            selectedId = (filteredEvents.firstOrNull() ?: events.firstOrNull())?.id.orEmpty()
        }
    }
    val selectedEvent = events.find { it.id == selectedId }

    var opsTab by remember { mutableStateOf("Check-In") }
    var roster by remember { mutableStateOf(emptyList<LiveRegistrant>()) }
    var rosterError by remember { mutableStateOf("") }
    var rosterRetry by remember { mutableIntStateOf(0) }
    var rosterSearch by remember { mutableStateOf("") }
    var rosterStatusFilter by remember { mutableStateOf("All") }

    var announcements by remember { mutableStateOf(emptyList<OrganizerAnnouncement>()) }
    var emergencies by remember { mutableStateOf(emptyList<String>()) }
    var eventRounds by remember(selectedId) { mutableStateOf(emptyList<EventRound>()) }

    var announcementText by remember { mutableStateOf("") }
    var announcementPinned by remember { mutableStateOf(false) }
    var emergencyText by remember { mutableStateOf("") }
    var statusNotice by remember { mutableStateOf("") }
    var checkInOutcome by remember(selectedId) { mutableStateOf<CheckInOutcome?>(null) }
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(selectedId, selectedEvent?.rounds) {
        if (selectedId.isBlank()) {
            eventRounds = emptyList()
            return@LaunchedEffect
        }
        val sub = repository.fetchEventRounds(selectedId)
        eventRounds = if (sub.isNotEmpty()) normalizeRounds(null, sub) else selectedEvent?.rounds.orEmpty()
    }

    DisposableEffect(selectedId, rosterRetry) {
        if (selectedId.isBlank()) {
            roster = emptyList()
            announcements = emptyList()
            emergencies = emptyList()
            return@DisposableEffect onDispose {}
        }
        rosterError = ""
        val regSub = db.collection("events").document(selectedId).collection("registrations")
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    rosterError = err.localizedMessage ?: "Unable to load participant roster."
                    return@addSnapshotListener
                }
                roster = snap?.documents.orEmpty().map { doc ->
                    val formData = doc.get("formData") as? Map<*, *>
                    val regData = formData?.get("registrationData") as? Map<*, *>
                    val first = (regData?.get("firstName") ?: doc.getString("firstName"))?.toString().orEmpty()
                    val last = (regData?.get("lastName") ?: doc.getString("lastName"))?.toString().orEmpty()
                    val inst = (regData?.get("institute") ?: doc.getString("institute"))?.toString().orEmpty()
                    val fullName = "$first $last".trim().ifEmpty { doc.id }
                    LiveRegistrant(
                        uid = doc.id,
                        name = fullName,
                        institute = inst,
                        status = doc.safeStr("status").ifEmpty { "Pending" },
                        checkedIn = doc.safeBool("checkedIn"),
                    )
                }
            }
        val annSub = db.collection("events").document(selectedId).collection("announcements")
            .addSnapshotListener { snap, _ ->
                announcements = snap?.documents.orEmpty().map { d ->
                    OrganizerAnnouncement(
                        id = d.id,
                        message = d.safeStr("message"),
                        pinned = d.safeBool("pinned"),
                        createdMs = d.getTimestamp("createdAt")?.toDate()?.time ?: 0L,
                    )
                }.sortedWith(compareByDescending<OrganizerAnnouncement> { it.pinned }.thenByDescending { it.createdMs })
            }
        val emSub = db.collection("events").document(selectedId).collection("emergencies")
            .addSnapshotListener { snap, _ ->
                emergencies = snap?.documents.orEmpty()
                    .sortedByDescending { it.getTimestamp("createdAt")?.toDate()?.time ?: 0L }
                    .mapNotNull { it.getString("message") }
            }
        onDispose { regSub.remove(); annSub.remove(); emSub.remove() }
    }

    val scanner = rememberLauncherForActivityResult(ScanContract()) { scanned ->
        val code = scanned.contents
        if (code != null && selectedId.isNotBlank()) {
            busy = true
            scope.launch {
                try {
                    require(code.matches(Regex("orin-pass:[A-Za-z0-9_-]{43}"))) {
                        "Scan a valid ORIN attendance QR pass."
                    }
                    val resp = api.post(
                        "/api/attendance/$selectedId/check-in",
                        JSONObject().put("code", code).put("includeDetails", true),
                    )
                    val pName = resp.optString("participantName").ifBlank { "Approved Attendee" }
                    val pInst = resp.optString("institute")
                    val already = resp.optBoolean("alreadyCheckedIn", false)
                    checkInOutcome = CheckInOutcome(
                        success = true,
                        title = if (already) "Already Checked In" else "Check-In Confirmed",
                        participantName = pName,
                        institute = pInst,
                        detail = if (already) "Pass was already scanned for this event." else "Attendance marked on server.",
                    )
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (error: Exception) {
                    checkInOutcome = CheckInOutcome(
                        success = false,
                        title = "Check-In Failed",
                        participantName = "Pass Rejected",
                        institute = "",
                        detail = error.localizedMessage ?: "Unable to verify this attendance pass.",
                    )
                } finally {
                    busy = false
                }
            }
        }
    }

    val approvedCount = roster.count { it.status == "Approved" }
    val pendingCount = roster.count { it.status == "Pending" }
    val checkedInCount = roster.count { it.checkedIn }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Organizer Operations", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
                    Text("Mobile check-in, schedules, roster & broadcasts", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                OutlinedButton(onClick = { runCatching { uriHandler.openUri(OrinWebRoutes.organizerCreate()) } }) {
                    Text("+ Web Event")
                }
            }
        }

        if (loading) {
            item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        } else if (error != null) {
            item { OrinRetryCard(error, onRetry = onRetry) }
        } else {
            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(listOf("All", "Published", "In Progress", "Draft", "Completed")) { f ->
                        FilterChip(selected = eventFilter == f, onClick = { eventFilter = f }, label = { Text(f) })
                    }
                }
            }

            if (filteredEvents.isEmpty()) {
                item {
                    OrinEmptyCard(
                        if (events.isEmpty()) "No owned events yet" else "No $eventFilter events",
                        "Create, configure, and publish events in the full ORIN Web Studio.",
                        actionLabel = "Open Organizer Web",
                        onAction = { runCatching { uriHandler.openUri(OrinWebRoutes.organizerCreate()) } },
                    )
                }
            } else {
                item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(filteredEvents, key = { it.id }) { ev ->
                            FilterChip(
                                selected = selectedId == ev.id,
                                onClick = { selectedId = ev.id; statusNotice = "" },
                                label = { Text(ev.title, maxLines = 1) },
                            )
                        }
                    }
                }
            }
        }

        if (selectedEvent != null) {
            if (emergencies.isNotEmpty()) {
                item {
                    Card(
                        Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer),
                    ) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Urgent Live Broadcast", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onErrorContainer)
                            Text(emergencies.first(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onErrorContainer)
                        }
                    }
                }
            }

            item {
                Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(selectedEvent.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                                Text(
                                    "${selectedEvent.mode.ifBlank { "Event" }} · ${selectedEvent.activeRound?.name ?: "Round 1"}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            OrinStatusPill(selectedEvent.status)
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Card(Modifier.weight(1f), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))) {
                                Column(Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text("${roster.size}${if (selectedEvent.maxCapacity > 0) "/${selectedEvent.maxCapacity}" else ""}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                                    Text("Registered", style = MaterialTheme.typography.labelSmall)
                                }
                            }
                            Card(Modifier.weight(1f), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))) {
                                Column(Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text("$approvedCount", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                                    Text("Approved", style = MaterialTheme.typography.labelSmall)
                                }
                            }
                            Card(Modifier.weight(1f), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))) {
                                Column(Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text("$checkedInCount", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                                    Text("Checked In", style = MaterialTheme.typography.labelSmall)
                                }
                            }
                            Card(Modifier.weight(1f), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))) {
                                Column(Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text("$pendingCount", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                                    Text("Pending", style = MaterialTheme.typography.labelSmall)
                                }
                            }
                        }
                    }
                }
            }

            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(listOf("Check-In", "Schedule", "Roster", "Updates")) { t ->
                        FilterChip(selected = opsTab == t, onClick = { opsTab = t }, label = { Text(t) })
                    }
                }
            }

            when (opsTab) {
                "Check-In" -> {
                    item {
                        val canScan = !busy && selectedEvent.status in listOf("Active", "Published", "In Progress")
                        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text("Native QR Attendance Scanner", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                Text(
                                    "Scan a participant's dynamic QR pass to verify approval and check them in immediately ($checkedInCount/$approvedCount checked in).",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Button(
                                    enabled = canScan,
                                    onClick = {
                                        scanner.launch(
                                            ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                                                .setPrompt("Align the participant's ORIN attendance QR pass")
                                                .setBeepEnabled(false),
                                        )
                                    },
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                                ) { Text("Scan Attendance Pass") }
                                if (!canScan && selectedEvent.status !in listOf("Active", "Published", "In Progress")) {
                                    Text("Publish or mark event In Progress on ORIN Web to enable scanning.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error)
                                }
                            }
                        }
                    }

                    checkInOutcome?.let { outcome ->
                        item {
                            Card(
                                Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(18.dp),
                                colors = CardDefaults.cardColors(
                                    containerColor = if (outcome.success) MaterialTheme.colorScheme.secondaryContainer
                                    else MaterialTheme.colorScheme.errorContainer,
                                ),
                            ) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text(outcome.title, fontWeight = FontWeight.ExtraBold, style = MaterialTheme.typography.titleMedium)
                                        OrinStatusPill(if (outcome.success) "Verified" else "Rejected")
                                    }
                                    Text(outcome.participantName, fontWeight = FontWeight.Bold)
                                    if (outcome.institute.isNotBlank()) Text(outcome.institute, style = MaterialTheme.typography.bodySmall)
                                    Text(outcome.detail, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }

                "Schedule" -> {
                    item {
                        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Event Schedule", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                Text("Start: ${selectedEvent.date.ifBlank { "TBD" }} ${selectedEvent.startTime}", style = MaterialTheme.typography.bodySmall)
                                if (selectedEvent.endDate.isNotBlank()) {
                                    Text("End: ${selectedEvent.endDate} ${selectedEvent.endTime}", style = MaterialTheme.typography.bodySmall)
                                }
                                if (selectedEvent.registrationDeadline.isNotBlank()) {
                                    Text("Registration closes: ${selectedEvent.registrationDeadline}", style = MaterialTheme.typography.bodySmall)
                                }
                                if (selectedEvent.location.isNotBlank()) {
                                    Text("Venue: ${selectedEvent.location}", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                    if (eventRounds.isEmpty()) {
                        item { OrinEmptyCard("No rounds configured", "Add and sequence rounds from the ORIN Web Event Editor.") }
                    } else {
                        items(eventRounds, key = { it.id.ifBlank { it.name } }) { r ->
                            val isActive = r.order == selectedEvent.currentRoundIndex
                            Card(
                                Modifier.fillMaxWidth(),
                                border = if (isActive) BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary) else null,
                            ) {
                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text("${r.order + 1}. ${r.name}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                        OrinStatusPill(if (isActive) "Active" else r.type)
                                    }
                                    val dates = listOfNotNull(
                                        r.startDate.takeIf { it.isNotBlank() }?.let { "Start $it" },
                                        r.deadline.takeIf { it.isNotBlank() }?.let { "Due $it" },
                                    ).joinToString(" · ")
                                    if (dates.isNotBlank()) Text(dates, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                    if (r.instructions.isNotBlank()) Text(r.instructions, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }

                "Roster" -> {
                    item {
                        OutlinedTextField(
                            value = rosterSearch,
                            onValueChange = { rosterSearch = it },
                            label = { Text("Search name, college, or ID") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(listOf("All", "Approved", "Checked In", "Pending", "Waitlisted")) { st ->
                                FilterChip(selected = rosterStatusFilter == st, onClick = { rosterStatusFilter = st }, label = { Text(st) })
                            }
                        }
                    }
                    if (rosterError.isNotBlank()) {
                        item { OrinRetryCard(rosterError, onRetry = { rosterRetry += 1 }) }
                    } else {
                        val visibleRoster = roster.filter { entry ->
                            val matchSearch = rosterSearch.isBlank() ||
                                entry.name.contains(rosterSearch, true) ||
                                entry.institute.contains(rosterSearch, true) ||
                                entry.uid.contains(rosterSearch, true)
                            val matchStatus = when (rosterStatusFilter) {
                                "All" -> true
                                "Checked In" -> entry.checkedIn
                                else -> entry.status.equals(rosterStatusFilter, true)
                            }
                            matchSearch && matchStatus
                        }
                        if (visibleRoster.isEmpty()) {
                            item { OrinEmptyCard("No matching participants", "Registrations appear here in real time.") }
                        } else {
                            items(visibleRoster, key = { it.uid }) { entry ->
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
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            if (entry.checkedIn) OrinStatusPill("Checked In")
                                            OrinStatusPill(entry.status)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                "Updates" -> {
                    item {
                        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text("Post Participant Announcement", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                OutlinedTextField(announcementText, { announcementText = it }, label = { Text("Announcement message") }, modifier = Modifier.fillMaxWidth())
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(announcementPinned, { announcementPinned = it })
                                    Text("Pin announcement to top", style = MaterialTheme.typography.bodySmall)
                                }
                                Button(
                                    enabled = !busy && announcementText.trim().length in 1..2000,
                                    onClick = {
                                        busy = true
                                        statusNotice = ""
                                        db.collection("events").document(selectedId).collection("announcements")
                                            .add(mapOf("organizerId" to uid, "message" to announcementText.trim(), "pinned" to announcementPinned, "createdAt" to FieldValue.serverTimestamp()))
                                            .addOnCompleteListener {
                                                busy = false
                                                statusNotice = if (it.isSuccessful) "Announcement published." else (it.exception?.localizedMessage ?: "Failed to post announcement.")
                                                if (it.isSuccessful) {
                                                    announcementText = ""
                                                    announcementPinned = false
                                                }
                                            }
                                    },
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                                ) { Text("Publish Announcement") }

                                Text("Urgent Emergency Broadcast", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.error)
                                OutlinedTextField(emergencyText, { emergencyText = it }, label = { Text("Urgent venue or safety alert") }, modifier = Modifier.fillMaxWidth())
                                OutlinedButton(
                                    enabled = !busy && emergencyText.trim().isNotEmpty(),
                                    colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                                    onClick = {
                                        busy = true
                                        db.collection("events").document(selectedId).collection("emergencies")
                                            .add(mapOf("organizerId" to uid, "message" to emergencyText.trim(), "createdAt" to FieldValue.serverTimestamp()))
                                            .addOnCompleteListener {
                                                busy = false
                                                statusNotice = if (it.isSuccessful) "Emergency alert broadcasted." else (it.exception?.localizedMessage ?: "Alert failed.")
                                                if (it.isSuccessful) emergencyText = ""
                                            }
                                    },
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                                ) { Text("Broadcast Emergency Alert") }

                                if (statusNotice.isNotBlank()) Text(statusNotice, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }

                    items(announcements, key = { it.id }) { ann ->
                        Card(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    OrinStatusPill(if (ann.pinned) "Pinned" else "Update")
                                    TextButton(onClick = {
                                        scope.launch {
                                            runCatching {
                                                db.collection("events").document(selectedId).collection("announcements")
                                                    .document(ann.id).update("pinned", !ann.pinned).await()
                                            }
                                        }
                                    }) { Text(if (ann.pinned) "Unpin" else "Pin") }
                                }
                                Text(ann.message.replace("**", ""), style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }

            item {
                val cmdUrl = OrinWebRoutes.organizerEvent(selectedId)
                Card(
                    Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)),
                ) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Web Command Center Actions", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text(
                            "Approving/rejecting registrations (${pendingCount} pending), rubric scoring, publishing results, advancing rounds, editing events, and issuing certificates remain web-only for verified App Check security.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { runCatching { uriHandler.openUri(cmdUrl) } }) {
                                Text("Manage Event on Web")
                            }
                            OutlinedButton(onClick = { runCatching { uriHandler.openUri(OrinWebRoutes.organizerEditEvent(selectedId)) } }) {
                                Text("Edit / Rounds on Web")
                            }
                            TextButton(onClick = {
                                clipboard.setText(AnnotatedString(cmdUrl))
                                statusNotice = "Copied web Command Center link."
                            }) { Text("Copy Web Link") }
                        }
                    }
                }
            }
        }
    }
}
