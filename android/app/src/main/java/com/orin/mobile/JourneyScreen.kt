package com.orin.mobile

import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

private data class NoticeItem(
    val id: String,
    val title: String,
    val message: String,
    val eventId: String,
    val read: Boolean,
    val createdMs: Long,
)

private data class JourneyCredential(
    val id: String,
    val certId: String,
    val title: String,
    val issuerName: String,
    val verified: Boolean,
    val revoked: Boolean,
    val manual: Boolean,
)

private data class AchievementItem(
    val id: String,
    val title: String,
    val issuer: String,
    val date: String,
    val type: String,
    val description: String,
    val link: String,
)

private data class MyRoundRow(
    val key: String,
    val event: Event,
    val round: EventRound,
    val regStatus: String,
    val deadlineRaw: String,
    val deadlineMs: Long,
    val isCurrent: Boolean,
    val isPast: Boolean,
)

@Composable
fun ActivityList(
    db: FirebaseFirestore,
    uid: String,
    onOpenEventById: ((String) -> Unit)? = null,
) {
    val scope = rememberCoroutineScope()
    var items by remember { mutableStateOf(emptyList<NoticeItem>()) }
    var filterUnreadOnly by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }

    DisposableEffect(uid) {
        val listener = db.collection("users").document(uid).collection("notifications")
            .addSnapshotListener { snap, err ->
                error = err?.localizedMessage ?: ""
                items = snap?.documents.orEmpty().map { doc ->
                    NoticeItem(
                        id = doc.id,
                        title = doc.safeStr("title", "Notification"),
                        message = doc.safeStr("message"),
                        eventId = doc.safeStr("eventId"),
                        read = doc.safeBool("read"),
                        createdMs = doc.getTimestamp("createdAt")?.toDate()?.time ?: 0L,
                    )
                }.sortedByDescending { it.createdMs }
            }
        onDispose { listener.remove() }
    }

    val visible = if (filterUnreadOnly) items.filter { !it.read } else items
    val unreadCount = items.count { !it.read }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Inbox & Alerts", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
            if (unreadCount > 0) {
                TextButton(onClick = {
                    scope.launch {
                        items.filter { !it.read }.forEach { n ->
                            runCatching {
                                db.collection("users").document(uid).collection("notifications")
                                    .document(n.id).update("read", true).await()
                            }
                        }
                    }
                }) { Text("Mark all read") }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = !filterUnreadOnly, onClick = { filterUnreadOnly = false }, label = { Text("All (${items.size})") })
            FilterChip(selected = filterUnreadOnly, onClick = { filterUnreadOnly = true }, label = { Text("Unread ($unreadCount)") })
        }

        if (error.isNotEmpty()) {
            OrinRetryCard(error, onRetry = { error = "" })
        } else if (visible.isEmpty()) {
            OrinEmptyCard(
                if (filterUnreadOnly) "No unread alerts" else "You're all caught up",
                "Registration approvals, round openings, and issued credentials appear here live.",
            )
        }

        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(visible, key = { it.id }) { item ->
                Card(
                    onClick = {
                        if (!item.read) {
                            scope.launch {
                                runCatching {
                                    db.collection("users").document(uid).collection("notifications")
                                        .document(item.id).update("read", true).await()
                                }
                            }
                        }
                        if (item.eventId.isNotBlank()) onOpenEventById?.invoke(item.eventId)
                    },
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = if (item.read) MaterialTheme.colorScheme.surface
                        else MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f),
                    ),
                ) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(item.title, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                            if (!item.read) OrinStatusPill("New")
                        }
                        if (item.message.isNotBlank()) {
                            Text(item.message, style = MaterialTheme.typography.bodySmall)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (!item.read) {
                                TextButton(onClick = {
                                    scope.launch {
                                        runCatching {
                                            db.collection("users").document(uid).collection("notifications")
                                                .document(item.id).update("read", true).await()
                                        }
                                    }
                                }) { Text("Mark read") }
                            }
                            TextButton(onClick = {
                                scope.launch {
                                    runCatching {
                                        db.collection("users").document(uid).collection("notifications")
                                            .document(item.id).delete().await()
                                    }
                                }
                            }) { Text("Delete") }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun Journey(
    db: FirebaseFirestore,
    uid: String,
    events: List<Event> = emptyList(),
    savedIds: Set<String> = emptySet(),
    username: String = "",
    onOpenEvent: (Event) -> Unit = {},
    onOpenJourney: (Event) -> Unit = onOpenEvent,
) {
    val scope = rememberCoroutineScope()
    val uriHandler = LocalUriHandler.current
    val clipboard = LocalClipboardManager.current

    var subTab by remember { mutableStateOf("Registrations") }
    var regStatusFilter by remember { mutableStateOf("All") }
    var roundFilter by remember { mutableStateOf("All") }

    var regIds by remember { mutableStateOf(emptyList<String>()) }
    var regStatuses by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    var regEventsMap by remember { mutableStateOf<Map<String, Event>>(emptyMap()) }
    var certs by remember { mutableStateOf(emptyList<JourneyCredential>()) }
    var achievements by remember { mutableStateOf(emptyList<AchievementItem>()) }
    var error by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }

    var showAddCert by remember { mutableStateOf(false) }
    var certTitle by remember { mutableStateOf("") }
    var certIssuer by remember { mutableStateOf("") }
    var certCode by remember { mutableStateOf("") }

    var editingAchId by remember { mutableStateOf<String?>(null) }
    var showAddAchievement by remember { mutableStateOf(false) }
    var achTitle by remember { mutableStateOf("") }
    var achIssuer by remember { mutableStateOf("") }
    var achType by remember { mutableStateOf("Hackathon") }
    var achDesc by remember { mutableStateOf("") }
    var achLink by remember { mutableStateOf("") }

    DisposableEffect(uid) {
        val a = db.collection("users").document(uid).addSnapshotListener { snap, err ->
            regIds = (snap?.get("registeredEvents") as? List<*>)?.filterIsInstance<String>() ?: emptyList()
            if (err != null) error = "Unable to load registrations."
        }
        val b = db.collection("certificates").whereEqualTo("userId", uid).addSnapshotListener { snap, err ->
            certs = snap?.documents.orEmpty().map {
                val cid = it.getString("certId") ?: it.id
                JourneyCredential(
                    id = it.id,
                    certId = cid,
                    title = it.getString("eventTitle") ?: cid,
                    issuerName = it.getString("organizerName") ?: "ORIN",
                    verified = it.getString("issuer") == "orin-v1" && it.get("revokedAt") == null,
                    revoked = it.get("revokedAt") != null,
                    manual = it.safeBool("isManual"),
                )
            }
            if (err != null) error = "Unable to load credentials."
        }
        val c = db.collection("achievements").whereEqualTo("userId", uid).addSnapshotListener { snap, _ ->
            achievements = snap?.documents.orEmpty().map {
                AchievementItem(
                    id = it.id,
                    title = it.getString("title").orEmpty(),
                    issuer = it.getString("issuer").orEmpty(),
                    date = it.getString("date").orEmpty(),
                    type = it.getString("type") ?: "Project",
                    description = it.getString("description").orEmpty(),
                    link = it.getString("link").orEmpty(),
                )
            }
        }
        onDispose { a.remove(); b.remove(); c.remove() }
    }

    LaunchedEffect(regIds, events) {
        val statuses = mutableMapOf<String, String>()
        val resolvedEvents = mutableMapOf<String, Event>()
        regIds.forEach { eid ->
            val cached = events.find { it.id == eid }
            if (cached != null) resolvedEvents[eid] = cached
            else {
                runCatching {
                    val doc = db.collection("events").document(eid).get().await()
                    if (doc.exists()) resolvedEvents[eid] = doc.toOrinEvent()
                }
            }
            runCatching {
                val regDoc = db.collection("events").document(eid).collection("registrations").document(uid).get().await()
                if (regDoc.exists()) statuses[eid] = regDoc.getString("status") ?: "Pending"
            }
        }
        regStatuses = statuses
        regEventsMap = resolvedEvents
    }

    val allRoundRows = remember(regIds, regEventsMap, regStatuses) {
        regIds.flatMap { eid ->
            val ev = regEventsMap[eid] ?: return@flatMap emptyList()
            val st = regStatuses[eid] ?: "Pending"
            if (st in listOf("Rejected", "Cancelled")) return@flatMap emptyList()
            ev.rounds.mapIndexed { idx, r ->
                val rawDue = r.deadline.ifBlank { r.startDate }.ifBlank { ev.registrationDeadline }.ifBlank { ev.date }
                val ms = parseDateMillis(rawDue) ?: Long.MAX_VALUE
                MyRoundRow(
                    key = "${ev.id}_${r.id}",
                    event = ev,
                    round = r,
                    regStatus = st,
                    deadlineRaw = rawDue,
                    deadlineMs = ms,
                    isCurrent = idx == ev.currentRoundIndex,
                    isPast = idx < ev.currentRoundIndex,
                )
            }
        }.sortedBy { it.deadlineMs }
    }

    val savedEvents = remember(events, savedIds) { events.filter { it.id in savedIds } }
    val scheduleEvents = remember(events, regEventsMap, savedIds) {
        (regEventsMap.values + events.filter { it.id in savedIds }).distinctBy { it.id }
            .sortedBy { it.date.ifBlank { "9999-12-31" } }
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("My Journey", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        if (notice.isNotBlank()) Text(notice, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall)

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(listOf("Registrations", "Rounds", "Schedule", "Saved", "Credentials", "Portfolio")) { tabName ->
                FilterChip(selected = subTab == tabName, onClick = { subTab = tabName; notice = "" }, label = { Text(tabName) })
            }
        }

        LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            when (subTab) {
                "Rounds" -> {
                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(listOf("All", "Active", "Upcoming")) { rf ->
                                FilterChip(selected = roundFilter == rf, onClick = { roundFilter = rf }, label = { Text(rf) })
                            }
                        }
                    }
                    val visibleRounds = allRoundRows.filter {
                        when (roundFilter) {
                            "Active" -> it.isCurrent
                            "Upcoming" -> !it.isPast
                            else -> true
                        }
                    }
                    if (visibleRounds.isEmpty()) {
                        item {
                            OrinEmptyCard("No rounds due right now", "Register for an active competition to track submission, quiz, and pitch deadlines.")
                        }
                    } else {
                        items(visibleRounds, key = { it.key }) { row ->
                            Card(onClick = { onOpenJourney(row.event) }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp)) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        OrinStatusPill(if (row.isCurrent) "Active Round" else if (row.isPast) "Completed" else "Upcoming")
                                        Text(formatCountdownLabel(row.deadlineRaw), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                                    }
                                    Text(row.round.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                    Text("${row.event.title} · ${row.round.type}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    if (row.deadlineRaw.isNotBlank()) {
                                        Text("Due: ${row.deadlineRaw}", style = MaterialTheme.typography.labelSmall)
                                    }
                                }
                            }
                        }
                    }
                }

                "Saved" -> {
                    if (savedEvents.isEmpty()) {
                        item {
                            OrinEmptyCard("No saved opportunities", "Bookmark competitions or workshops from Explore to track them here.")
                        }
                    } else {
                        items(savedEvents, key = { "saved-${it.id}" }) { ev ->
                            Card(onClick = { onOpenEvent(ev) }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp)) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        if (ev.category.isNotBlank()) OrinStatusPill(ev.category)
                                        if (ev.mode.isNotBlank()) OrinStatusPill(ev.mode)
                                    }
                                    Text(ev.title, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        listOfNotNull(ev.date.takeIf { it.isNotBlank() }, ev.location.takeIf { it.isNotBlank() }).joinToString(" · "),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                    }
                }

                "Schedule" -> {
                    if (scheduleEvents.isEmpty()) {
                        item {
                            OrinEmptyCard("No scheduled dates yet", "Register for or bookmark events to build your academic calendar.")
                        }
                    } else {
                        items(scheduleEvents, key = { "sched-${it.id}" }) { ev ->
                            Card(onClick = { onOpenJourney(ev) }, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp)) {
                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text(ev.date.ifBlank { "Date TBD" }, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                                        OrinStatusPill(if (ev.id in regIds) (regStatuses[ev.id] ?: "Registered") else "Saved")
                                    }
                                    Text(ev.title, fontWeight = FontWeight.Bold)
                                    if (ev.activeRound != null) {
                                        Text("Active round: ${ev.activeRound?.name}", style = MaterialTheme.typography.bodySmall)
                                    }
                                    if (ev.registrationDeadline.isNotBlank()) {
                                        Text("Reg. deadline: ${ev.registrationDeadline}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    TextButton(onClick = {
                                        val startCompact = ev.date.replace("-", "").take(8).ifEmpty { "20261215" }
                                        val gcal = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=${Uri.encode(ev.title)}&dates=${startCompact}/${startCompact}&details=${Uri.encode(ev.description.take(200))}"
                                        runCatching { uriHandler.openUri(gcal) }
                                    }) { Text("Add to Google Calendar") }
                                }
                            }
                        }
                    }
                }

                "Credentials" -> {
                    item {
                        Button(onClick = { showAddCert = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                            Text("+ Add External Certificate")
                        }
                    }
                    if (certs.isEmpty()) {
                        item {
                            OrinEmptyCard("No credentials yet", "Verified ORIN certificates from completed events and external certificates appear here.")
                        }
                    } else {
                        items(certs, key = { "credential-${it.id}" }) { certificate ->
                            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp)) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text(certificate.title, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                        OrinStatusPill(
                                            when {
                                                certificate.revoked -> "Revoked"
                                                certificate.verified -> "Verified"
                                                certificate.manual -> "Self-Added"
                                                else -> "Issued"
                                            },
                                        )
                                    }
                                    Text("Issuer: ${certificate.issuerName} · ID: ${certificate.certId}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        TextButton(onClick = {
                                            val verifyUrl = OrinWebRoutes.verifyCertificate(certificate.certId)
                                            clipboard.setText(AnnotatedString(verifyUrl))
                                            notice = "Verification link copied: $verifyUrl"
                                        }) { Text("Copy Verify URL") }
                                        if (certificate.verified) {
                                            TextButton(onClick = {
                                                runCatching { uriHandler.openUri(OrinWebRoutes.verifyCertificate(certificate.certId)) }
                                                    .onFailure { error = "Unable to open verification page." }
                                            }) { Text("Verify / PDF") }
                                        }
                                        if (certificate.manual) {
                                            TextButton(onClick = {
                                                scope.launch { runCatching { db.collection("certificates").document(certificate.id).delete().await() } }
                                            }) { Text("Remove") }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                "Portfolio" -> {
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            Button(
                                onClick = {
                                    editingAchId = null; achTitle = ""; achIssuer = ""; achType = "Hackathon"; achDesc = ""; achLink = ""
                                    showAddAchievement = true
                                },
                                modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                            ) { Text("+ Add Achievement") }
                            if (username.isNotBlank()) {
                                OutlinedButton(
                                    onClick = {
                                        val shareUrl = OrinWebRoutes.publicPortfolio(username)
                                        clipboard.setText(AnnotatedString(shareUrl))
                                        notice = "Copied portfolio URL: $shareUrl"
                                    },
                                    modifier = Modifier.heightIn(min = 48.dp),
                                ) { Text("Share") }
                            }
                        }
                    }
                    if (achievements.isEmpty()) {
                        item {
                            OrinEmptyCard("Your Portfolio is Empty", "Add hackathon wins, coding projects, or academic honors to sync with your ORIN Web portfolio.")
                        }
                    } else {
                        items(achievements, key = { it.id }) { ach ->
                            Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp)) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                        Text(ach.title, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                        OrinStatusPill(ach.type)
                                    }
                                    if (ach.issuer.isNotBlank() || ach.date.isNotBlank()) {
                                        Text(listOf(ach.issuer, ach.date).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    if (ach.description.isNotBlank()) Text(ach.description, style = MaterialTheme.typography.bodySmall)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        if (ach.link.startsWith("https://")) {
                                            TextButton(onClick = { runCatching { uriHandler.openUri(ach.link) } }) { Text("Open Link") }
                                        }
                                        TextButton(onClick = {
                                            editingAchId = ach.id
                                            achTitle = ach.title; achIssuer = ach.issuer; achType = ach.type; achDesc = ach.description; achLink = ach.link
                                            showAddAchievement = true
                                        }) { Text("Edit") }
                                        TextButton(onClick = {
                                            scope.launch { runCatching { db.collection("achievements").document(ach.id).delete().await() } }
                                        }) { Text("Delete") }
                                    }
                                }
                            }
                        }
                    }
                }

                else -> {
                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(listOf("All", "Approved", "Pending", "Waitlisted", "Cancelled")) { sf ->
                                FilterChip(selected = regStatusFilter == sf, onClick = { regStatusFilter = sf }, label = { Text(sf) })
                            }
                        }
                    }
                    val visibleRegIds = regIds.filter { id ->
                        regStatusFilter == "All" || (regStatuses[id] ?: "Pending").equals(regStatusFilter, ignoreCase = true)
                    }
                    if (visibleRegIds.isEmpty()) {
                        item {
                            OrinEmptyCard(
                                if (regIds.isEmpty()) "No registrations yet" else "No $regStatusFilter registrations",
                                "Explore competitions and workshops to register directly from mobile.",
                            )
                        }
                    } else {
                        items(visibleRegIds, key = { it }) { id ->
                            val cachedEvent = regEventsMap[id] ?: events.find { it.id == id }
                            var result by remember(id) { mutableStateOf("") }
                            DisposableEffect(id) {
                                val resultSub = db.collection("events").document(id).collection("results").document(uid)
                                    .addSnapshotListener { snapshot, _ ->
                                        result = if (snapshot?.exists() == true) "Rank #${snapshot.safeLong("rank")} · Score ${snapshot.safeLong("score")}/60" else ""
                                    }
                                onDispose { resultSub.remove() }
                            }
                            Card(
                                onClick = { cachedEvent?.let(onOpenJourney) },
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(16.dp),
                            ) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text(cachedEvent?.title ?: "Loading event…", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                                    if (cachedEvent?.activeRound != null) {
                                        Text("Active round: ${cachedEvent.activeRound?.name}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                                    }
                                    RegistrationStatus(db, uid, id, eventMode = cachedEvent?.mode.orEmpty())
                                    if (result.isNotBlank()) Text(result, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                    if (cachedEvent != null) {
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            OutlinedButton(onClick = { onOpenEvent(cachedEvent) }) { Text("Event Details") }
                                            Button(onClick = { onOpenJourney(cachedEvent) }) { Text("Open Journey") }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddCert) {
        AlertDialog(
            onDismissRequest = { showAddCert = false },
            title = { Text("Add External Certificate") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(certTitle, { certTitle = it }, label = { Text("Certificate title") }, singleLine = true)
                    OutlinedTextField(certIssuer, { certIssuer = it }, label = { Text("Issuing organization") }, singleLine = true)
                    OutlinedTextField(certCode, { certCode = it }, label = { Text("Credential ID") }, singleLine = true)
                }
            },
            confirmButton = {
                TextButton(
                    enabled = certTitle.isNotBlank() && certIssuer.isNotBlank() && certCode.isNotBlank(),
                    onClick = {
                        scope.launch {
                            runCatching {
                                db.collection("certificates").add(
                                    mapOf(
                                        "userId" to uid,
                                        "eventTitle" to certTitle.trim(),
                                        "organizerName" to certIssuer.trim(),
                                        "certId" to certCode.trim(),
                                        "isManual" to true,
                                        "issuedAt" to FieldValue.serverTimestamp(),
                                    ),
                                ).await()
                            }.onSuccess {
                                certTitle = ""; certIssuer = ""; certCode = ""
                                showAddCert = false
                                notice = "Certificate added."
                            }.onFailure { error = it.localizedMessage ?: "Failed to add certificate." }
                        }
                    },
                ) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showAddCert = false }) { Text("Cancel") } },
        )
    }

    if (showAddAchievement) {
        AlertDialog(
            onDismissRequest = { showAddAchievement = false },
            title = { Text(if (editingAchId == null) "Add Portfolio Achievement" else "Edit Achievement") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(achTitle, { achTitle = it }, label = { Text("Title *") }, singleLine = true)
                    OutlinedTextField(achIssuer, { achIssuer = it }, label = { Text("Issuer / Event") }, singleLine = true)
                    OutlinedTextField(achType, { achType = it }, label = { Text("Category (Hackathon, Project, Award)") }, singleLine = true)
                    OutlinedTextField(achLink, { achLink = it }, label = { Text("Project URL (https://...)") }, singleLine = true)
                    OutlinedTextField(achDesc, { achDesc = it }, label = { Text("Summary") })
                }
            },
            confirmButton = {
                TextButton(
                    enabled = achTitle.isNotBlank(),
                    onClick = {
                        scope.launch {
                            runCatching {
                                val payload = mapOf(
                                    "userId" to uid,
                                    "title" to achTitle.trim(),
                                    "issuer" to achIssuer.trim(),
                                    "type" to achType.trim().ifEmpty { "Project" },
                                    "date" to java.time.LocalDate.now().toString(),
                                    "link" to achLink.trim(),
                                    "description" to achDesc.trim(),
                                )
                                val targetId = editingAchId
                                if (targetId != null) {
                                    db.collection("achievements").document(targetId).update(payload).await()
                                } else {
                                    db.collection("achievements").add(payload).await()
                                }
                            }.onSuccess {
                                editingAchId = null; achTitle = ""; achIssuer = ""; achDesc = ""; achLink = ""
                                showAddAchievement = false
                                notice = "Achievement saved to portfolio."
                            }.onFailure { error = it.localizedMessage ?: "Failed to save achievement." }
                        }
                    },
                ) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { showAddAchievement = false }) { Text("Cancel") } },
        )
    }
}
