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
    Text("Notifications", style = MaterialTheme.typography.titleLarge)
    if (error.isNotEmpty()) Text(error) else if (messages.isEmpty()) Text("No notifications yet.")
    LazyColumn { items(messages) { Text(it, Modifier.padding(vertical = 12.dp)) } }
}

@Composable
fun Journey(db: FirebaseFirestore, uid: String) {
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
        items(ids, key = { it }) { id ->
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
