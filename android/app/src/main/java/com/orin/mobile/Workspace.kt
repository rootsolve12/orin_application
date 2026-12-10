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
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.google.firebase.firestore.FirebaseFirestore

@Composable
fun Workspace(db: FirebaseFirestore, uid: String, role: String, theme: String, setTheme: (String) -> Unit, logout: () -> Unit) {
    var tab by remember { mutableStateOf("Events") }
    val repository = remember(db) { EventsRepository(db) }
    val workspace: WorkspaceViewModel = viewModel(
        key = "workspace-$uid-$role",
        factory = WorkspaceViewModel.factory(repository, uid, role == "organizer"),
    )
    val state by workspace.state.collectAsStateWithLifecycle()
    val events = state.events
    var selected by remember { mutableStateOf<Event?>(null) }
    var journeyFocus by remember { mutableStateOf<String?>(null) }
    var search by remember { mutableStateOf("") }
    BackHandler(selected != null) { selected = null }
    Scaffold(bottomBar = { NavigationBar { (if (role == "participant") listOf("Events", "My journey", "Team", "Activity", "Settings") else listOf("Events", "Operations", "Activity", "Settings")).forEach { item -> NavigationBarItem(selected = tab == item, onClick = { tab = item; selected = null }, icon = { Text(item.take(1)) }, label = { Text(item) }) } } }) { padding ->
        Column(Modifier.padding(padding).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(if (role == "organizer") "Organizer workspace" else "Discover opportunities", style = MaterialTheme.typography.headlineMedium)
            when (tab) {
                "Settings" -> {
                    Text("Appearance")
                    Row { listOf("Light", "Dark", "System").forEach { option -> FilterChip(selected = theme == option, onClick = { setTheme(option) }, label = { Text(option) }) } }
                    PushNotificationSettings(uid)
                    AccountDeletionSettings()
                    Button(onClick = logout) { Text("Sign out") }
                }
                "Activity" -> ActivityList(db, uid) { eventId ->
                    selected = events.find { it.id == eventId }
                    journeyFocus = eventId
                    tab = if (selected != null || role != "participant") "Events" else "My journey"
                }
                "My journey" -> Journey(db, uid, journeyFocus)
                "Team" -> TeamScreen(db, uid)
                "Operations" -> OrganizerOperations(db, uid, events)
                else -> {
                    val event = events.find { it.id == selected?.id } ?: selected
                    if (event != null) {
                        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            TextButton(onClick = { selected = null }) { Text("Back to events") }
                            Text(event.title, style = MaterialTheme.typography.headlineSmall)
                            Text(event.description)
                            Text(event.status)
                            if (role == "participant") {
                                RegistrationStatus(db, uid, event.id)
                                RegistrationForm(db, uid, event.id)
                                if (event.authoredRounds || event.phase == "Submission") ProjectScreen(db, uid, event.id)
                            } else {
                                Text("Approval and evaluation decisions are managed on ORIN Web.")
                            }
                        }
                    } else {
                        OutlinedTextField(search, { search = it }, label = { Text("Search events") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                        if (state.loading) CircularProgressIndicator()
                        else if (state.error != null) Text("Unable to load events: ${state.error}")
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
