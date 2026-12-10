package com.orin.mobile

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FirebaseFirestore

@Composable
fun ActivityList(db: FirebaseFirestore, uid: String) {
    var messages by remember { mutableStateOf(emptyList<String>()) }
    var error by remember { mutableStateOf("") }
    DisposableEffect(uid) {
        val listener = db.collection("users").document(uid).collection("notifications").addSnapshotListener { snap, err ->
            error = err?.localizedMessage ?: ""
            messages = snap?.documents?.mapNotNull { it.getString("message") ?: it.getString("title") } ?: emptyList()
        }
        onDispose { listener.remove() }
    }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Notifications", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        if (error.isNotEmpty()) Text(error, color = MaterialTheme.colorScheme.error)
        else if (messages.isEmpty()) Text("No notifications yet.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(messages) { item ->
                Card(Modifier.fillMaxWidth()) {
                    Text(item, Modifier.padding(14.dp), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

@Composable
fun DemoActivityList(demo: DemoState) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Notifications", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        if (demo.notifications.isEmpty()) {
            Text("You're all caught up.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(demo.notifications) { item ->
                    Card(Modifier.fillMaxWidth()) {
                        Text(item, Modifier.padding(14.dp), style = MaterialTheme.typography.bodyMedium)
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
) {
    var ids by remember { mutableStateOf(emptyList<String>()) }
    val uriHandler = LocalUriHandler.current
    val clipboard = LocalClipboardManager.current
    var certs by remember { mutableStateOf(emptyList<JourneyCredential>()) }
    var error by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }

    DisposableEffect(uid) {
        val a = db.collection("users").document(uid).addSnapshotListener { snap, err ->
            ids = (snap?.get("registeredEvents") as? List<*>)?.filterIsInstance<String>() ?: emptyList()
            if (err != null) error = "Unable to load registrations."
        }
        val b = db.collection("certificates").whereEqualTo("userId", uid).addSnapshotListener { snap, err ->
            certs = snap?.documents?.map {
                JourneyCredential(
                    it.id,
                    it.getString("eventTitle") ?: it.id,
                    it.getString("issuer") == "orin-v1" && it.get("revokedAt") == null,
                    it.get("revokedAt") != null,
                )
            } ?: emptyList()
            if (err != null) error = "Unable to load credentials."
        }
        onDispose { a.remove(); b.remove() }
    }

    val savedEvents = remember(events, savedIds) { events.filter { it.id in savedIds } }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("My Journey", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
            if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error)
            if (notice.isNotBlank()) Text(notice, color = MaterialTheme.colorScheme.primary)
        }

        item { Text("My Registrations", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        if (ids.isEmpty()) {
            item { Text("No registrations yet.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            items(ids, key = { it }) { id ->
                var title by remember(id) { mutableStateOf("Loading event…") }
                var result by remember(id) { mutableStateOf("") }
                DisposableEffect(id) {
                    val event = db.collection("events").document(id)
                    val titleSubscription = event.addSnapshotListener { snapshot, err ->
                        title = if (err != null) "Event unavailable" else snapshot?.getString("title") ?: "Event unavailable"
                    }
                    val resultSubscription = event.collection("results").document(uid).addSnapshotListener { snapshot, _ ->
                        result = if (snapshot?.exists() == true) "Rank ${snapshot.getLong("rank")} · Score ${snapshot.getLong("score")}/60" else ""
                    }
                    onDispose { titleSubscription.remove(); resultSubscription.remove() }
                }
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(title, fontWeight = FontWeight.Bold)
                        RegistrationStatus(db, uid, id)
                        if (result.isNotBlank()) Text(result, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }

        item { Text("Saved Opportunities", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        if (savedEvents.isEmpty()) {
            item { Text("Star events on the Discover tab to track them here.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            items(savedEvents, key = { "saved-${it.id}" }) { ev ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(ev.title, fontWeight = FontWeight.Bold)
                        Text(
                            listOfNotNull(ev.category.takeIf { it.isNotBlank() }, ev.date.takeIf { it.isNotBlank() }).joinToString(" · "),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }

        item { Text("Verified Credentials", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        if (certs.isEmpty()) {
            item { Text("No credentials issued yet.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            items(certs, key = { "credential-${it.id}" }) { certificate ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(certificate.title, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                            OrinStatusPill(when {
                                certificate.revoked -> "Revoked"
                                certificate.verified -> "Verified"
                                else -> "Unverified"
                            })
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            TextButton(onClick = {
                                val base = BuildConfig.ORIN_API_URL.ifBlank { "https://orin.app" }.trimEnd('/')
                                clipboard.setText(AnnotatedString("$base/verify/${certificate.id}"))
                                notice = "Verification link copied."
                            }) { Text("Copy verify URL") }
                            if (certificate.verified && BuildConfig.ORIN_API_URL.isNotBlank()) {
                                TextButton(onClick = {
                                    val url = BuildConfig.ORIN_API_URL.trimEnd('/') + "/api/credentials/${certificate.id}/pdf"
                                    runCatching { uriHandler.openUri(url) }
                                        .onFailure { error = "Unable to open the credential PDF." }
                                }) { Text("Download PDF") }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun DemoJourney(demo: DemoState) {
    val clipboard = LocalClipboardManager.current
    var copiedId by remember { mutableStateOf("") }
    val myRegs = demo.registrations.filter { it.uid == "demo-student-1" }
    val savedEvents = demo.events.filter { it.id in demo.savedEventIds }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("My Journey", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
            if (copiedId.isNotBlank()) {
                Text("Copied verification link for $copiedId.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
            }
        }

        item { Text("My Registrations", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        if (myRegs.isEmpty()) {
            item { Text("No active registrations yet.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            items(myRegs, key = { "${it.eventId}-${it.uid}" }) { reg ->
                val ev = demo.events.find { it.id == reg.eventId }
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(ev?.title ?: reg.eventId, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                            OrinStatusPill(reg.status)
                        }
                        if (ev?.activeRound != null) {
                            Text("Current Round: ${ev.activeRound?.name}", style = MaterialTheme.typography.bodySmall)
                        }
                        if (reg.scoreText.isNotBlank()) {
                            Text(reg.scoreText, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
        }

        item { Text("Saved Opportunities", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        if (savedEvents.isEmpty()) {
            item { Text("No saved opportunities.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
        } else {
            items(savedEvents, key = { "demo-saved-${it.id}" }) { ev ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(ev.title, fontWeight = FontWeight.Bold)
                        Text("${ev.category} · ${ev.mode} · ${ev.date}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }

        item { Text("Verified Credentials", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
        items(demo.credentials, key = { it.id }) { cert ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(cert.eventTitle, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        OrinStatusPill("Verified")
                    }
                    Text("Credential ID: ${cert.id}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    TextButton(onClick = {
                        clipboard.setText(AnnotatedString("/verify/${cert.id}"))
                        copiedId = cert.id
                    }) { Text("Copy Verify Link") }
                }
            }
        }
    }
}

private data class JourneyCredential(val id: String, val title: String, val verified: Boolean, val revoked: Boolean)
