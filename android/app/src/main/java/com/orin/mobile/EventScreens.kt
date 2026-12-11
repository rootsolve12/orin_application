package com.orin.mobile

import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

private data class EmergencyAlert(val id: String, val message: String, val createdMs: Long)
private data class AnnouncementEntry(val id: String, val message: String, val pinned: Boolean, val createdMs: Long)

private val eventViewSessionId = java.util.UUID.randomUUID().toString()

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EventDetailScreen(
    db: FirebaseFirestore,
    uid: String,
    role: String,
    initialEvent: Event,
    isSaved: Boolean,
    onToggleSave: () -> Unit,
    onBack: () -> Unit,
    onOpenJourney: (Event) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    val repository = remember(db) { EventsRepository(db) }
    val uriHandler = LocalUriHandler.current

    var detailedEvent by remember(initialEvent.id) { mutableStateOf(initialEvent) }
    var regStatus by remember(initialEvent.id) { mutableStateOf<String?>(null) }
    var detailTab by remember { mutableStateOf("Overview") }
    var showFlagDialog by remember { mutableStateOf(false) }
    var flagReason by remember { mutableStateOf("") }
    var feedbackBanner by remember { mutableStateOf("") }

    LaunchedEffect(initialEvent.id, uid) {
        val subRounds = repository.fetchEventRounds(initialEvent.id)
        runCatching {
            val snap = db.collection("events").document(initialEvent.id).get().await()
            if (snap.exists()) detailedEvent = snap.toOrinEvent(subRounds)
        }
        // Best-effort recentlyViewed + view telemetry mirroring Web EventDetails.
        runCatching { api.post("/api/event-publication/${initialEvent.id}/view", JSONObject().put("sessionId", eventViewSessionId)) }
        runCatching {
            val userRef = db.collection("users").document(uid)
            val snap = userRef.get().await()
            val existing = (snap.get("recentlyViewed") as? List<*>)?.mapNotNull { it as? Map<*, *> }
                ?.filter { it["eventId"]?.toString() != initialEvent.id }.orEmpty()
            val next = listOf(mapOf("eventId" to initialEvent.id, "viewedAt" to java.time.Instant.now().toString())) + existing
            userRef.update(mapOf("recentlyViewed" to next.take(10), "updatedAt" to FieldValue.serverTimestamp())).await()
        }
    }

    val ev = detailedEvent
    val displayStatus = deriveDisplayStatus(ev)

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            TextButton(onClick = onBack, contentPadding = PaddingValues(horizontal = 4.dp)) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Back")
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = {
                    val share = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, ev.title)
                        putExtra(Intent.EXTRA_TEXT, "${ev.title} on ORIN: ${OrinWebRoutes.eventDetails(ev.id)}")
                    }
                    context.startActivity(Intent.createChooser(share, "Share opportunity"))
                }) {
                    Icon(Icons.Filled.Share, contentDescription = "Share event")
                }
                IconButton(onClick = onToggleSave) {
                    Icon(
                        Icons.Filled.Star,
                        contentDescription = if (isSaved) "Remove bookmark" else "Save event",
                        tint = if (isSaved) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        if (feedbackBanner.isNotBlank()) {
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
                Text(feedbackBanner, Modifier.padding(12.dp), style = MaterialTheme.typography.bodySmall)
            }
        }

        Box(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(20.dp))
                .background(Brush.linearGradient(listOf(Color(0xFF231750), Color(0xFF5B21B6), Color(0xFF0F766E))))
                .padding(20.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    OrinStatusPill(displayStatus, containerColor = Color.White.copy(alpha = 0.22f), contentColor = Color.White)
                    if (ev.category.isNotBlank()) OrinStatusPill(ev.category, containerColor = Color.White.copy(alpha = 0.16f), contentColor = Color.White)
                    OrinStatusPill(
                        if (ev.isTeamEvent) "Team ${ev.minTeamSize}–${ev.maxTeamSize}" else "Individual",
                        containerColor = Color.White.copy(alpha = 0.16f),
                        contentColor = Color.White,
                    )
                }
                Text(ev.title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold, color = Color.White)
                if (ev.organizerName.isNotBlank() || ev.hostingCollege.isNotBlank()) {
                    Text(
                        listOf(ev.organizerName, ev.hostingCollege).filter { it.isNotBlank() }.joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFFE2E8F0),
                    )
                }
                val due = ev.registrationDeadline.ifBlank { ev.date }
                if (due.isNotBlank()) {
                    Text("Registration: ${formatCountdownLabel(due)}", style = MaterialTheme.typography.labelMedium, color = Color(0xFF99F6E4), fontWeight = FontWeight.Bold)
                }
            }
        }

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(listOf("Overview", "Rounds (${ev.rounds.size})", "Rules & Tracks", "Host & Contact")) { tabLabel ->
                val key = tabLabel.substringBefore(" (")
                FilterChip(selected = detailTab == key, onClick = { detailTab = key }, label = { Text(tabLabel) })
            }
        }

        when (detailTab) {
            "Rounds" -> {
                if (ev.rounds.isEmpty()) {
                    OrinEmptyCard("No rounds listed yet", "Organizers will publish stage deadlines here.")
                } else {
                    ev.rounds.forEachIndexed { idx, round ->
                        val isCurrent = idx == ev.currentRoundIndex
                        Card(
                            Modifier.fillMaxWidth(),
                            border = if (isCurrent) BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary) else null,
                        ) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("${idx + 1}. ${round.name}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                    OrinStatusPill(if (isCurrent) "Active" else round.type)
                                }
                                val dates = listOfNotNull(
                                    round.startDate.takeIf { it.isNotBlank() }?.let { "Starts $it" },
                                    round.deadline.takeIf { it.isNotBlank() }?.let { "Due $it (${formatCountdownLabel(it)})" },
                                ).joinToString(" · ")
                                if (dates.isNotBlank()) Text(dates, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                if (round.instructions.isNotBlank()) Text(round.instructions, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }

            "Rules & Tracks" -> {
                if (ev.tracks.isNotEmpty()) {
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Themes & Tracks", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            ev.tracks.forEach { t ->
                                Text("• ${t.title}", fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodySmall)
                                if (t.description.isNotBlank()) Text(t.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
                if (ev.detailsText.isNotBlank() || ev.assessmentGuidelines.isNotBlank()) {
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Rules & Guidelines", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            if (ev.detailsText.isNotBlank()) Text(ev.detailsText.replace("**", ""), style = MaterialTheme.typography.bodySmall)
                            if (ev.assessmentGuidelines.isNotBlank()) Text(ev.assessmentGuidelines.replace("**", ""), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                if (ev.resources.isNotEmpty()) {
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Resources", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            ev.resources.forEach { r ->
                                TextButton(onClick = { runCatching { uriHandler.openUri(r.url) } }) { Text(r.title) }
                            }
                        }
                    }
                }
                if (ev.tracks.isEmpty() && ev.detailsText.isBlank() && ev.assessmentGuidelines.isBlank() && ev.resources.isEmpty()) {
                    OrinEmptyCard("Standard ORIN Guidelines Apply", "Check round instructions once registered inside Competition Journey.")
                }
            }

            "Host & Contact" -> {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Host Info", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        if (ev.hostingCollege.isNotBlank()) Text("Institution: ${ev.hostingCollege}", style = MaterialTheme.typography.bodySmall)
                        if (ev.hostDepartment.isNotBlank()) Text("Department: ${ev.hostDepartment}", style = MaterialTheme.typography.bodySmall)
                        if (ev.aboutHost.isNotBlank()) Text(ev.aboutHost, style = MaterialTheme.typography.bodySmall)
                        ev.contacts.forEach { c ->
                            HorizontalDivider(Modifier.padding(vertical = 4.dp))
                            Text(listOf(c.name, c.role).filter { it.isNotBlank() }.joinToString(" · "), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                            if (c.email.isNotBlank()) Text("Email: ${c.email}", style = MaterialTheme.typography.bodySmall)
                            if (c.phone.isNotBlank()) Text("Phone: ${c.phone}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                if (ev.faqs.isNotEmpty()) {
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("FAQs", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            ev.faqs.forEach { f ->
                                Text(f.question, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                                Text(f.answer, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }

            else -> {
                if (ev.description.isNotBlank()) {
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("About This Event", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            Text(ev.description.replace("**", ""), style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
                val infoRows = listOfNotNull(
                    ev.date.takeIf { it.isNotBlank() }?.let { "Event Date" to "$it ${ev.startTime}".trim() },
                    ev.endDate.takeIf { it.isNotBlank() }?.let { "End Date" to "$it ${ev.endTime}".trim() },
                    ev.registrationDeadline.takeIf { it.isNotBlank() }?.let { "Reg. Deadline" to it },
                    "Format" to ev.mode.ifBlank { "Online" },
                    ev.location.takeIf { it.isNotBlank() }?.let { "Venue" to listOf(it, ev.hallDetails).filter { s -> s.isNotBlank() }.joinToString(" · ") },
                    ev.eligibility.takeIf { it.isNotBlank() }?.let { "Eligibility" to it },
                    ev.difficulty.takeIf { it.isNotBlank() }?.let { "Difficulty" to it },
                    "Entry Fee" to ev.feeLabel,
                    if (ev.maxCapacity > 0) "Capacity" to "${ev.registeredCount}/${ev.maxCapacity}" else null,
                    ev.rewardsSummary.takeIf { it.isNotBlank() }?.let { "Rewards" to it },
                )
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Key Details", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        infoRows.forEach { (k, v) ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(k, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(0.9f))
                                Text(v, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1.1f))
                            }
                        }
                    }
                }
            }
        }

        if (role == "participant") {
            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Participation & Registration", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    RegistrationStatus(
                        db = db,
                        uid = uid,
                        eventId = ev.id,
                        eventMode = ev.mode,
                        isRegistrationOpen = ev.isRegistrationOpen(),
                        onStatusChanged = { regStatus = it },
                    )
                    RegistrationForm(
                        db = db,
                        uid = uid,
                        eventId = ev.id,
                        event = ev,
                        onRegistered = { onOpenJourney(ev) },
                    )
                    if (regStatus != null && regStatus != "Not registered") {
                        Button(
                            onClick = { onOpenJourney(ev) },
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        ) { Text("Open Competition Journey") }
                    }
                }
            }
        } else if (role == "organizer") {
            OutlinedButton(
                onClick = { runCatching { uriHandler.openUri(OrinWebRoutes.organizerEvent(ev.id)) } },
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
            ) { Text("Manage Approvals & Judging on Web") }
        }

        TextButton(onClick = { showFlagDialog = true }) {
            Text("Report an issue with this event", style = MaterialTheme.typography.labelSmall)
        }
    }

    if (showFlagDialog) {
        AlertDialog(
            onDismissRequest = { showFlagDialog = false },
            title = { Text("Flag Event for Moderation") },
            text = {
                OutlinedTextField(
                    value = flagReason,
                    onValueChange = { flagReason = it },
                    label = { Text("Reason (1–500 chars)") },
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                TextButton(
                    enabled = flagReason.trim().isNotEmpty(),
                    onClick = {
                        val reasonText = flagReason.trim()
                        showFlagDialog = false
                        flagReason = ""
                        scope.launch {
                            runCatching {
                                api.post("/api/governance/events/${ev.id}/flag", JSONObject().put("reason", reasonText))
                            }.onSuccess {
                                feedbackBanner = "Flag submitted for ORIN governance review."
                            }.onFailure {
                                feedbackBanner = it.localizedMessage ?: "Unable to flag event."
                            }
                        }
                    },
                ) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { showFlagDialog = false }) { Text("Cancel") } },
        )
    }
}

@Composable
fun EventJourneyScreen(
    db: FirebaseFirestore,
    uid: String,
    initialEvent: Event,
    onBack: () -> Unit,
    onOpenTeamTab: () -> Unit,
) {
    val repository = remember(db) { EventsRepository(db) }
    val uriHandler = LocalUriHandler.current
    var ev by remember(initialEvent.id) { mutableStateOf(initialEvent) }
    var regStatus by remember(initialEvent.id) { mutableStateOf<String?>(null) }
    var announcements by remember(initialEvent.id) { mutableStateOf<List<AnnouncementEntry>>(emptyList()) }
    var emergencies by remember(initialEvent.id) { mutableStateOf<List<EmergencyAlert>>(emptyList()) }
    var publishedRankScore by remember(initialEvent.id) { mutableStateOf("") }
    var certId by remember(initialEvent.id) { mutableStateOf("") }
    var selectedSubmissionRoundId by remember(initialEvent.id) { mutableStateOf<String?>(null) }

    LaunchedEffect(initialEvent.id) {
        val subRounds = repository.fetchEventRounds(initialEvent.id)
        runCatching {
            val snap = db.collection("events").document(initialEvent.id).get().await()
            if (snap.exists()) ev = snap.toOrinEvent(subRounds)
        }
    }

    DisposableEffect(initialEvent.id, uid) {
        val evRef = db.collection("events").document(initialEvent.id)
        val evListener = evRef.addSnapshotListener { snap, err ->
            if (err == null && snap?.exists() == true) {
                ev = snap.toOrinEvent()
            }
        }
        val annSub = evRef.collection("announcements").addSnapshotListener { snap, _ ->
            announcements = snap?.documents.orEmpty().map { d ->
                AnnouncementEntry(
                    id = d.id,
                    message = d.safeStr("message"),
                    pinned = d.safeBool("pinned"),
                    createdMs = d.getTimestamp("createdAt")?.toDate()?.time ?: 0L,
                )
            }.sortedWith(compareByDescending<AnnouncementEntry> { it.pinned }.thenByDescending { it.createdMs })
        }
        val emSub = evRef.collection("emergencies").addSnapshotListener { snap, _ ->
            emergencies = snap?.documents.orEmpty().map { d ->
                EmergencyAlert(
                    id = d.id,
                    message = d.getString("message").orEmpty(),
                    createdMs = d.getTimestamp("createdAt")?.toDate()?.time ?: 0L,
                )
            }.sortedByDescending { it.createdMs }
        }
        val resSub = evRef.collection("results").document(uid).addSnapshotListener { snap, _ ->
            publishedRankScore = if (snap?.exists() == true) {
                "Rank #${snap.safeLong("rank")} · Score ${snap.safeLong("score")}/60"
            } else ""
        }
        val certSub = db.collection("certificates")
            .whereEqualTo("eventId", initialEvent.id)
            .whereEqualTo("userId", uid)
            .addSnapshotListener { snap, _ ->
                certId = snap?.documents?.firstOrNull()?.let { it.getString("certId") ?: it.id }.orEmpty()
            }
        onDispose {
            evListener.remove()
            annSub.remove()
            emSub.remove()
            resSub.remove()
            certSub.remove()
        }
    }

    val activeRound = ev.activeRound

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        TextButton(onClick = onBack, contentPadding = PaddingValues(horizontal = 4.dp)) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("Back")
        }

        if (emergencies.isNotEmpty()) {
            Card(
                Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer),
            ) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Urgent Organizer Broadcast", fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onErrorContainer)
                    Text(emergencies.first().message, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onErrorContainer)
                }
            }
        }

        Box(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(20.dp))
                .background(Brush.linearGradient(listOf(Color(0xFF312E81), Color(0xFF6D28D9))))
                .padding(18.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                OrinStatusPill("Competition Journey", containerColor = Color.White.copy(alpha = 0.2f), contentColor = Color.White)
                Text(ev.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold, color = Color.White)
                if (activeRound != null) {
                    Text(
                        "Active Round: ${activeRound.name} (${activeRound.type})",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFFE2E8F0),
                    )
                }
            }
        }

        RegistrationStatus(
            db = db,
            uid = uid,
            eventId = ev.id,
            eventMode = ev.mode,
            isRegistrationOpen = ev.isRegistrationOpen(),
            onStatusChanged = { regStatus = it },
        )

        if (regStatus == "Approved" && (ev.rounds.any { it.isSubmissionRound } || ev.isSubmissionOpen || activeRound != null)) {
            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    val hasAnySubmissionRound = ev.rounds.any { it.isSubmissionRound } || ev.isSubmissionOpen
                    when {
                        hasAnySubmissionRound && (activeRound?.type in listOf("Submission", "Review", "Results", "Certification") || selectedSubmissionRoundId != null || activeRound == null) -> {
                            ProjectScreen(db = db, uid = uid, eventId = ev.id, event = ev, selectedRoundId = selectedSubmissionRoundId)
                        }
                        activeRound?.type == "Quiz" -> {
                            Text("Assessment: ${activeRound.name}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            if (activeRound.instructions.isNotBlank()) Text(activeRound.instructions, style = MaterialTheme.typography.bodySmall)
                            if (activeRound.quizUrl.startsWith("https://")) {
                                Button(onClick = { runCatching { uriHandler.openUri(activeRound.quizUrl) } }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                                    Text("Open Assessment Link")
                                }
                            } else {
                                Text("Watch organizer announcements for assessment link & timing.", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                        activeRound?.type == "Interview" -> {
                            Text("Interview / Pitch: ${activeRound.name}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            if (activeRound.instructions.isNotBlank()) Text(activeRound.instructions, style = MaterialTheme.typography.bodySmall)
                            if (activeRound.meetingUrl.startsWith("https://")) {
                                Button(onClick = { runCatching { uriHandler.openUri(activeRound.meetingUrl) } }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                                    Text("Join Interview Room")
                                }
                            }
                        }
                        hasAnySubmissionRound -> {
                            ProjectScreen(db = db, uid = uid, eventId = ev.id, event = ev, selectedRoundId = selectedSubmissionRoundId)
                        }
                        else -> {
                            Text("Active Stage: ${activeRound?.name ?: "In Progress"}", fontWeight = FontWeight.Bold)
                            if (!activeRound?.instructions.isNullOrBlank()) {
                                Text(activeRound!!.instructions, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }

        if (publishedRankScore.isNotBlank()) {
            Card(
                Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Published Final Result", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Text(publishedRankScore, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                }
            }
        }

        if (certId.isNotBlank()) {
            Card(
                Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary),
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Verified Credential Issued", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Text("Credential ID: $certId", style = MaterialTheme.typography.bodySmall)
                    Button(
                        onClick = { runCatching { uriHandler.openUri(OrinWebRoutes.verifyCertificate(certId)) } },
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) { Text("Verify & Download Certificate") }
                }
            }
        }

        if (ev.isTeamEvent) {
            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Team Collaboration", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Text("Team size: ${ev.minTeamSize}–${ev.maxTeamSize} members. Coordinate chat, tasks, links, and vault files.", style = MaterialTheme.typography.bodySmall)
                    OutlinedButton(onClick = onOpenTeamTab, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                        Text("Open Team Workspace")
                    }
                }
            }
        }

        if (ev.rounds.isNotEmpty()) {
            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Competition Schedule & Rounds", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    ev.rounds.forEachIndexed { idx, r ->
                        val isCurrent = idx == ev.currentRoundIndex
                        val isPast = idx < ev.currentRoundIndex
                        Card(
                            onClick = { if (r.isSubmissionRound && idx <= ev.currentRoundIndex) selectedSubmissionRoundId = r.id },
                            colors = CardDefaults.cardColors(
                                containerColor = if (isCurrent) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f)
                                else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f),
                            ),
                        ) {
                            Column(Modifier.padding(12.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("${idx + 1}. ${r.name}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                    OrinStatusPill(if (isCurrent) "Active" else if (isPast) "Completed" else "Upcoming")
                                }
                                if (r.deadline.isNotBlank()) Text("Deadline: ${r.deadline} (${formatCountdownLabel(r.deadline)})", style = MaterialTheme.typography.labelSmall)
                                if (r.instructions.isNotBlank()) Text(r.instructions, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }

        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Organizer Announcements", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                if (announcements.isEmpty()) {
                    Text("No announcements posted yet.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    announcements.forEach { a ->
                        Card(
                            Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(
                                containerColor = if (a.pinned) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f)
                                else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f),
                            ),
                        ) {
                            Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                if (a.pinned) Text("PINNED", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                                Text(a.message.replace("**", ""), style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun CompareEventsScreen(
    events: List<Event>,
    initialChoices: List<String>,
    onBack: () -> Unit,
    onOpenEvent: (Event) -> Unit,
) {
    var firstId by remember(events, initialChoices) { mutableStateOf(initialChoices.getOrNull(0) ?: events.getOrNull(0)?.id.orEmpty()) }
    var secondId by remember(events, initialChoices) { mutableStateOf(initialChoices.getOrNull(1) ?: events.getOrNull(1)?.id ?: events.getOrNull(0)?.id.orEmpty()) }
    val first = events.find { it.id == firstId }
    val second = events.find { it.id == secondId }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        TextButton(onClick = onBack, contentPadding = PaddingValues(horizontal = 4.dp)) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("Back")
        }
        Text("Compare Opportunities", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)

        if (events.size < 2) {
            OrinEmptyCard("Need 2 events to compare", "Wait for more published events or return to Explore.")
            return
        }

        Text("Event A", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(events, key = { "cmp-a-${it.id}" }) { ev ->
                FilterChip(selected = ev.id == firstId, onClick = { firstId = ev.id }, label = { Text(ev.title, maxLines = 1) })
            }
        }
        Text("Event B", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(events, key = { "cmp-b-${it.id}" }) { ev ->
                FilterChip(selected = ev.id == secondId, onClick = { secondId = ev.id }, label = { Text(ev.title, maxLines = 1) })
            }
        }

        if (first != null && second != null) {
            val rows = listOf(
                Triple("Category", first.category.ifBlank { "-" }, second.category.ifBlank { "-" }),
                Triple("Format", first.mode.ifBlank { "-" }, second.mode.ifBlank { "-" }),
                Triple("Location", first.location.ifBlank { "Online" }, second.location.ifBlank { "Online" }),
                Triple("Event Date", first.date.ifBlank { "TBD" }, second.date.ifBlank { "TBD" }),
                Triple("Reg. Deadline", first.registrationDeadline.ifBlank { "Open" }, second.registrationDeadline.ifBlank { "Open" }),
                Triple("Eligibility", first.eligibility.ifBlank { "Open to All" }, second.eligibility.ifBlank { "Open to All" }),
                Triple("Fee", first.feeLabel, second.feeLabel),
                Triple("Teams", if (first.isTeamEvent) "${first.minTeamSize}–${first.maxTeamSize}" else "Solo", if (second.isTeamEvent) "${second.minTeamSize}–${second.maxTeamSize}" else "Solo"),
                Triple("Rounds", "${first.rounds.size}", "${second.rounds.size}"),
                Triple("Rewards", first.rewardsSummary.ifBlank { "-" }, second.rewardsSummary.ifBlank { "-" }),
            )
            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(Modifier.fillMaxWidth()) {
                        Text("Metric", Modifier.weight(0.9f), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.ExtraBold)
                        Text(first.title, Modifier.weight(1f), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                        Text(second.title, Modifier.weight(1f), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.secondary)
                    }
                    HorizontalDivider()
                    rows.forEach { (label, aVal, bVal) ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(label, Modifier.weight(0.9f), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(aVal, Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                            Text(bVal, Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(onClick = { onOpenEvent(first) }, modifier = Modifier.weight(1f).heightIn(min = 48.dp)) { Text("Open Event A") }
                OutlinedButton(onClick = { onOpenEvent(second) }, modifier = Modifier.weight(1f).heightIn(min = 48.dp)) { Text("Open Event B") }
            }
        }
    }
}
