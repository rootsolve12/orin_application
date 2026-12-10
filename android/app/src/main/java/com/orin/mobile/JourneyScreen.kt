package com.orin.mobile

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FirebaseFirestore
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

private data class ActivityNotice(val id: String, val message: String, val eventId: String?, val read: Boolean)

@Composable
fun ActivityList(db: FirebaseFirestore, uid: String, onOpenEvent: (String) -> Unit) {
    var messages by remember { mutableStateOf<List<ActivityNotice>?>(null) }
    var error by remember { mutableStateOf("") }
    val notices = remember(db, uid) { db.collection("users").document(uid).collection("notifications") }
    DisposableEffect(notices) {
        val listener = notices.orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING).limit(50)
            .addSnapshotListener { snapshot, failure ->
                error = failure?.localizedMessage.orEmpty()
                messages = snapshot?.documents?.mapNotNull { doc ->
                    val text = doc.getString("message") ?: doc.getString("title") ?: return@mapNotNull null
                    ActivityNotice(doc.id, text, doc.getString("eventId"), doc.getBoolean("read") == true)
                }
            }
        onDispose { listener.remove() }
    }
    Text("Notifications", style = MaterialTheme.typography.titleLarge)
    when {
        error.isNotEmpty() -> Text(error)
        messages == null -> CircularProgressIndicator()
        messages.isNullOrEmpty() -> Text("No notifications yet.")
    }
    fun read(notice: ActivityNotice) {
        if (!notice.read) notices.document(notice.id).update("read", true)
            .addOnFailureListener { error = "Could not mark the notice as read." }
    }
    LazyColumn { items(messages.orEmpty(), key = { it.id }) { notice ->
        Text(notice.message, Modifier.padding(vertical = 8.dp))
        if (notice.eventId != null) TextButton(onClick = {
            read(notice)
            onOpenEvent(notice.eventId)
        }) { Text("Open event") }
        if (!notice.read) TextButton(onClick = { read(notice) }) { Text("Mark as read") }
    } }
}

@Composable
fun Journey(db: FirebaseFirestore, uid: String, focusEventId: String? = null) {
    var ids by remember { mutableStateOf(emptyList<String>()) }
    val uriHandler = LocalUriHandler.current
    var certs by remember { mutableStateOf(emptyList<JourneyCredential>()) }
    var error by remember { mutableStateOf("") }
    DisposableEffect(uid) {
        val a = db.collection("users").document(uid).addSnapshotListener { snap, err ->
            ids = (snap?.get("registeredEvents") as? List<*>)?.filterIsInstance<String>() ?: emptyList()
            if (err != null) error = "Unable to load registrations."
        }
        val b = db.collection("certificates").whereEqualTo("userId", uid).addSnapshotListener { snap, err ->
            certs = snap?.documents?.map {
                JourneyCredential(it.id, it.getString("eventTitle") ?: it.id,
                    it.getString("issuer") == "orin-v1" && it.get("revokedAt") == null,
                    it.get("revokedAt") != null)
            } ?: emptyList()
            if (err != null) error = "Unable to load credentials."
        }
        onDispose { a.remove(); b.remove() }
    }
    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("My registrations", style = MaterialTheme.typography.titleLarge); if (error.isNotBlank()) Text(error); if (ids.isEmpty()) Text("No registrations yet.") }
        items(ids.sortedBy { it != focusEventId }, key = { it }) { id ->
            var title by remember(id) { mutableStateOf("Loading event…") }
            var result by remember(id) { mutableStateOf("") }
            DisposableEffect(id) {
                val event = db.collection("events").document(id)
                val titleSubscription = event.addSnapshotListener { snapshot, error ->
                    title = if (error != null) "Event unavailable" else snapshot?.getString("title") ?: "Event unavailable"
                }
                val resultSubscription = event.collection("results").document(uid).addSnapshotListener { snapshot, _ ->
                    result = if (snapshot?.exists() == true) "Rank ${snapshot.getLong("rank")} · Score ${snapshot.getLong("score")}/60" else ""
                }
                onDispose { titleSubscription.remove(); resultSubscription.remove() }
            }
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text(title)
                    RegistrationStatus(db, uid, id)
                    EventRounds(db, id)
                    if (result.isNotBlank()) Text(result)
                }
            }
        }
        item { Text("Credentials", style = MaterialTheme.typography.titleLarge); if (certs.isEmpty()) Text("No credentials issued yet.") }
        items(certs, key = { "credential-${it.id}" }) { certificate ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text(certificate.title)
                    Text(when {
                        certificate.revoked -> "Revoked"
                        certificate.verified -> "Verified"
                        else -> "Unverified"
                    })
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

private data class JourneyCredential(val id: String, val title: String, val verified: Boolean, val revoked: Boolean)

private data class JourneyRound(val name: String, val type: String, val endsAt: String?)

@Composable
private fun EventRounds(db: FirebaseFirestore, eventId: String) {
    var authored by remember(eventId) { mutableStateOf(false) }
    var active by remember(eventId) { mutableIntStateOf(0) }
    var legacy by remember(eventId) { mutableStateOf(emptyList<String>()) }
    var rounds by remember(eventId) { mutableStateOf<List<JourneyRound>?>(null) }
    var failure by remember(eventId) { mutableStateOf(false) }
    val format = remember {
        DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT).withZone(ZoneId.systemDefault())
    }
    DisposableEffect(db, eventId) {
        val event = db.collection("events").document(eventId)
        val current = event.addSnapshotListener { snapshot, _ ->
            authored = snapshot?.getLong("roundSchemaVersion") == 1L
            active = snapshot?.getLong("currentRoundIndex")?.toInt() ?: 0
            legacy = (snapshot?.get("rounds") as? List<*>)?.filterIsInstance<String>().orEmpty()
        }
        onDispose { current.remove() }
    }
    if (authored) {
        DisposableEffect(db, eventId) {
            val schedule = db.collection("events").document(eventId).collection("rounds").orderBy("position")
                .addSnapshotListener { snapshot, error ->
                    failure = error != null
                    rounds = snapshot?.documents?.mapNotNull { doc ->
                        val name = doc.getString("name") ?: return@mapNotNull null
                        JourneyRound(name, doc.getString("type").orEmpty(), doc.getString("endsAt"))
                    }
                }
            onDispose { schedule.remove() }
        }
        when {
            failure -> Text("Unable to load the round schedule.")
            rounds == null -> Text("Loading round schedule…")
            rounds.orEmpty().isEmpty() -> Text("No rounds are scheduled.")
            else -> rounds.orEmpty().forEachIndexed { index, round ->
                Text(if (index == active) "${round.name} · Current round" else round.name)
                val deadline = runCatching { round.endsAt?.let { format.format(Instant.parse(it)) } }.getOrNull()
                if (deadline != null) Text("${round.type} · Due $deadline", style = MaterialTheme.typography.bodySmall)
            }
        }
    } else if (legacy.isNotEmpty()) {
        legacy.getOrNull(active)?.let { Text("Current round · $it") }
    }
}
