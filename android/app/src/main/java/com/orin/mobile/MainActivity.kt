package com.orin.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FieldValue

data class Event(val id: String, val title: String, val description: String, val status: String)
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val configured = FirebaseApp.initializeApp(this) != null
        val prefs = getSharedPreferences("appearance", MODE_PRIVATE)
        setContent {
            var theme by remember { mutableStateOf(prefs.getString("theme", "System") ?: "System") }
            val dark = theme == "Dark" || (theme == "System" && isSystemInDarkTheme())
            MaterialTheme(colorScheme = if (dark) darkColorScheme(primary = Color(0xFFC9B6FF)) else lightColorScheme(primary = Color(0xFF5635C5))) {
                Surface(Modifier.fillMaxSize()) {
                    if (!configured) Box(Modifier.safeDrawingPadding().padding(24.dp)) { Text("ORIN requires its Firebase Android configuration before connecting.") }
                    else OrinApp(theme) { theme = it; prefs.edit().putString("theme", it).apply() }
                }
            }
        }
    }
}
@Composable
fun OrinApp(theme: String, setTheme: (String) -> Unit) {
    val auth = remember { FirebaseAuth.getInstance() }
    val db = remember { FirebaseFirestore.getInstance() }
    var uid by remember { mutableStateOf(auth.currentUser?.uid) }
    DisposableEffect(auth) {
        val listener = FirebaseAuth.AuthStateListener { uid = it.currentUser?.uid }
        auth.addAuthStateListener(listener)
        onDispose { auth.removeAuthStateListener(listener) }
    }
    val user = uid
    if (user == null) { Login(auth); return }
    var role by remember(user) { mutableStateOf("") }
    var error by remember(user) { mutableStateOf("") }
    DisposableEffect(user) {
        val listener = db.collection("users").document(user).addSnapshotListener { snap, failure ->
            role = if (failure == null) snap?.getString("role") ?: "unknown" else ""
            error = failure?.localizedMessage ?: ""
        }
        onDispose { listener.remove() }
    }
    if (role != "participant" && role != "organizer") {
        Column(Modifier.safeDrawingPadding().padding(24.dp)) {
            Text(if (error.isNotEmpty()) error else if (role.isEmpty()) "Loading your workspace…" else "This account must use ORIN Web.")
            TextButton(onClick = { auth.signOut() }) { Text("Sign out") }
        }
        return
    }
    key(user, role) { Workspace(db, user, role, theme, setTheme) { auth.signOut() } }
}
@Composable
fun Login(auth: FirebaseAuth) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    Column(Modifier.safeDrawingPadding().imePadding().padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Spacer(Modifier.height(32.dp))
        Text("ORIN", style = MaterialTheme.typography.displayMedium)
        Text("Your academic journey, connected.", style = MaterialTheme.typography.titleLarge)
        OutlinedTextField(email, { email = it }, label = { Text("Email") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth())
        OutlinedTextField(password, { password = it }, label = { Text("Password") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
        Button(enabled = !busy && email.isNotBlank() && password.isNotBlank(), modifier = Modifier.fillMaxWidth(), onClick = {
            busy = true; error = ""
            auth.signInWithEmailAndPassword(email.trim(), password).addOnCompleteListener { busy = false; if (!it.isSuccessful) error = "Sign-in failed. Check your credentials and connection." }
        }) { Text(if (busy) "Signing in…" else "Sign in") }
        TextButton(enabled = email.isNotBlank() && !busy, onClick = { auth.sendPasswordResetEmail(email.trim()).addOnCompleteListener { error = if (it.isSuccessful) "If your account exists, check your email." else "Unable to request reset." } }) { Text("Reset password") }
        if (error.isNotEmpty()) Text(error)
    }
}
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
    Scaffold(bottomBar = { NavigationBar { listOf("Events", if (role == "participant") "My journey" else "Operations", "Activity", "Settings").forEach { item -> NavigationBarItem(selected = tab == item, onClick = { tab = item; selected = null }, icon = { Text(item.take(1)) }, label = { Text(item) }) } } }) { padding ->
        Column(Modifier.padding(padding).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(if (role == "organizer") "Organizer workspace" else "Discover opportunities", style = MaterialTheme.typography.headlineMedium)
            when (tab) {
                "Settings" -> {
                    Text("Appearance")
                    Row { listOf("Light", "Dark", "System").forEach { option -> FilterChip(selected = theme == option, onClick = { setTheme(option) }, label = { Text(option) }) } }
                    Button(onClick = logout) { Text("Sign out") }
                }
                "Activity" -> ActivityList(db, uid, role)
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
@Composable
fun RegistrationStatus(db: FirebaseFirestore, uid: String, eventId: String) {
    var status by remember(eventId) { mutableStateOf("Loading registration…") }
    DisposableEffect(uid, eventId) {
        val listener = db.collection("events").document(eventId).collection("registrations").document(uid).addSnapshotListener { snap, err ->
            status = if (err != null) "Unable to load registration" else if (snap?.exists() == true) snap.getString("status") ?: "Registered" else "Not registered"
        }
        onDispose { listener.remove() }
    }
    Text(status)
}
@Composable
fun ActivityList(db: FirebaseFirestore, uid: String, role: String) {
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
    var certs by remember { mutableStateOf(emptyList<String>()) }
    var error by remember { mutableStateOf("") }
    DisposableEffect(uid) {
        val a = db.collection("users").document(uid).addSnapshotListener { snap, err ->
            ids = (snap?.get("registeredEvents") as? List<*>)?.filterIsInstance<String>() ?: emptyList()
            if (err != null) error = "Unable to load registrations."
        }
        val b = db.collection("certificates").whereEqualTo("userId", uid).addSnapshotListener { snap, err ->
            certs = snap?.documents?.map { it.getString("eventTitle") ?: it.getString("title") ?: it.id } ?: emptyList()
            if (err != null) error = "Unable to load credentials."
        }
        onDispose { a.remove(); b.remove() }
    }
    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("My registrations", style = MaterialTheme.typography.titleLarge); if (error.isNotBlank()) Text(error); if (ids.isEmpty()) Text("No registrations yet.") }
        items(ids, key = { it }) { id ->
            var title by remember(id) { mutableStateOf("Loading event…") }
            DisposableEffect(id) {
                val l = db.collection("events").document(id).addSnapshotListener { s, e -> title = if (e != null) "Event unavailable" else s?.getString("title") ?: "Event unavailable" }
                onDispose { l.remove() }
            }
            Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(16.dp)) { Text(title); RegistrationStatus(db, uid, id) } }
        }
        item { Text("Credentials", style = MaterialTheme.typography.titleLarge); if (certs.isEmpty()) Text("No credentials issued yet.") }
        items(certs) { Text(it) }
    }
}
@Composable
fun OrganizerOperations(db: FirebaseFirestore, uid: String, events: List<Event>) {
    var selected by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var result by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    Text("Event communications", style = MaterialTheme.typography.titleLarge)
    LazyColumn(Modifier.weightForList(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items(events, key = { it.id }) { e -> FilterChip(selected = selected == e.id, onClick = { selected = e.id }, label = { Text(e.title) }) }
    }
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

@Composable
fun RegistrationForm(db: FirebaseFirestore, uid: String, eventId: String) {
    var registered by remember(eventId) { mutableStateOf<Boolean?>(null) }
    var open by remember(eventId) { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var institution by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var agreed by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    DisposableEffect(uid, eventId) {
        val l = db.collection("events").document(eventId).collection("registrations").document(uid).addSnapshotListener { s, e ->
            registered = if (e == null) s?.exists() else null
        }
        onDispose { l.remove() }
    }
    if (registered == false) Button(onClick = { open = true }) { Text("Request registration") }
    if (open) AlertDialog(
        onDismissRequest = { if (!busy) open = false },
        title = { Text("Event registration") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(name, { name = it }, label = { Text("Full name") })
                OutlinedTextField(institution, { institution = it }, label = { Text("Institution") })
                OutlinedTextField(mobile, { mobile = it }, label = { Text("Mobile number") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone))
                Row { Checkbox(agreed, { agreed = it }); Text("I agree to submit these details to the event organizer.") }
                if (error.isNotBlank()) Text(error)
            }
        },
        confirmButton = {
            TextButton(enabled = !busy && agreed && name.isNotBlank() && institution.isNotBlank() && mobile.isNotBlank(), onClick = {
                busy = true; error = ""
                val event = db.collection("events").document(eventId)
                val reg = event.collection("registrations").document(uid)
                val user = db.collection("users").document(uid)
                val details = mapOf("firstName" to name.trim().substringBefore(" "), "lastName" to name.trim().substringAfter(" ", ""), "institute" to institution.trim(), "mobile" to mobile.trim())
                db.runTransaction { tx ->
                    val e = tx.get(event)
                    val existing = tx.get(reg)
                    val profile = tx.get(user)
                    require(e.exists() && profile.exists()) { "Event or profile unavailable" }
                    require(!existing.exists()) { "Already registered" }
                    require(e.getString("status") in listOf("Active", "Published")) { "Registration closed" }
                    val deadline = when (val raw = e.get("registrationDeadline")) {
                        is com.google.firebase.Timestamp -> raw.toDate().time
                        is String -> runCatching { java.time.Instant.parse(raw).toEpochMilli() }.getOrElse { java.time.LocalDate.parse(raw).plusDays(1).atStartOfDay(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli() }
                        else -> throw IllegalStateException("Registration deadline unavailable")
                    }
                    require(deadline > System.currentTimeMillis()) { "Registration deadline passed" }
                    val cap = e.get("maxCapacity")?.toString()?.toDoubleOrNull() ?: 0.0
                    require(cap <= 0 || (e.getLong("registeredCount") ?: 0) < cap) { "Event full" }
                    if (e.getString("eligibility") == "In-Campus (Restricted to Hosting College)") {
                        require(!e.getString("hostingCollege").isNullOrBlank() && profile.getString("institution")?.trim()?.equals(e.getString("hostingCollege")?.trim(), true) == true) { "Campus eligibility not met" }
                    }
                    tx.set(reg, mapOf("userId" to uid, "eventId" to eventId, "status" to "Pending", "formData" to mapOf("registrationData" to details), "registeredAt" to FieldValue.serverTimestamp()))
                    tx.update(event, "registeredCount", FieldValue.increment(1))
                    tx.update(user, "registeredEvents", FieldValue.arrayUnion(eventId))
                }.addOnCompleteListener { task ->
                    busy = false
                    if (task.isSuccessful) open = false else error = task.exception?.localizedMessage ?: "Registration failed."
                }
            }) { Text(if (busy) "Submitting…" else "Submit request") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = { open = false }) { Text("Cancel") } }
    )
}
