package com.orin.mobile

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FirebaseFirestore

data class Event(val id: String, val title: String, val description: String, val status: String)

@Composable
fun Workspace(db: FirebaseFirestore, uid: String, role: String, theme: String, setTheme: (String) -> Unit, logout: () -> Unit) {
    var tab by remember { mutableStateOf("Events") }
    var events by remember { mutableStateOf(emptyList<Event>()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf("") }
    var selected by remember { mutableStateOf<Event?>(null) }
    var search by remember { mutableStateOf("") }
    DisposableEffect(uid, role) {
        val query = if (role == "organizer") db.collection("events").whereEqualTo("organizerId", uid) else db.collection("events").whereIn("status", listOf("Published", "Active"))
        val listener = query.addSnapshotListener { snap, failure ->
            loading = false
            error = failure?.localizedMessage ?: ""
            events = snap?.documents?.map { Event(it.id, it.getString("title") ?: "Untitled event", it.getString("description") ?: "", it.getString("status") ?: "") } ?: emptyList()
        }
        onDispose { listener.remove() }
    }
    BackHandler(selected != null) { selected = null }
    Scaffold(bottomBar = { NavigationBar { listOf("Events", if (role == "participant") "My journey" else "Operations", "Activity", "Settings").forEach { item -> NavigationBarItem(selected = tab == item, onClick = { tab = item; selected = null }, icon = { Text(item.take(1)) }, label = { Text(item) }) } } }) { padding ->
        Column(Modifier.padding(padding).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(if (role == "organizer") "Organizer workspace" else "Discover opportunities", style = MaterialTheme.typography.headlineMedium)
            when (tab) {
                "Settings" -> {
                    Text("Appearance")
                    Row { listOf("Light", "Dark", "System").forEach { option -> FilterChip(selected = theme == option, onClick = { setTheme(option) }, label = { Text(option) }) } }
                    Button(onClick = logout) { Text("Sign out") }
                }
                "Activity" -> ActivityList(db, uid)
                "My journey" -> Journey(db, uid)
                "Operations" -> OrganizerOperations(db, uid, events)
                else -> {
                    val event = selected
                    if (event != null) {
                        TextButton(onClick = { selected = null }) { Text("Back to events") }
                        Text(event.title, style = MaterialTheme.typography.headlineSmall)
                        Text(event.description, modifier = Modifier.heightIn(max = 120.dp).verticalScroll(rememberScrollState()))
                        Text(event.status)
                        if (role == "participant") { RegistrationStatus(db, uid, event.id); RegistrationForm(db, uid, event.id) }
                        else Text("Approval and evaluation decisions are managed on ORIN Web.")
                    } else {
                        OutlinedTextField(search, { search = it }, label = { Text("Search events") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                        if (loading) CircularProgressIndicator()
                        else if (error.isNotEmpty()) Text("Unable to load events: " + error)
                        else if (events.isEmpty()) Text("No events available yet.")
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            items(events.filter { it.title.contains(search, true) }, key = { it.id }) { e ->
                                Card(onClick = { selected = e }, modifier = Modifier.fillMaxWidth()) { Column(Modifier.padding(18.dp)) { Text(e.title, style = MaterialTheme.typography.titleLarge); Text(e.status); Text(e.description, maxLines = 3) } }
                            }
                        }
                    }
                }
            }
        }
    }
}
