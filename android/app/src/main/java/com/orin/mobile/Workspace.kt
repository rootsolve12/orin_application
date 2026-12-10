package com.orin.mobile

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.google.firebase.firestore.FirebaseFirestore

private data class NavTab(val label: String, val icon: ImageVector)

@Composable
fun Workspace(
    db: FirebaseFirestore,
    uid: String,
    role: String,
    theme: String,
    setTheme: (String) -> Unit,
    logout: () -> Unit,
) {
    val repository = remember(db) { EventsRepository(db) }
    val workspace: WorkspaceViewModel = viewModel(
        key = "workspace-$uid-$role",
        factory = WorkspaceViewModel.factory(repository, uid, role == "organizer"),
    )
    val state by workspace.state.collectAsStateWithLifecycle()
    var savedIds by remember(uid) { mutableStateOf(emptySet<String>()) }
    var displayName by remember(uid) {
        mutableStateOf(
            when (role) {
                "organizer" -> "ORIN Organizer"
                "evaluator" -> "ORIN Evaluator"
                else -> "ORIN Student"
            },
        )
    }
    var institution by remember(uid) { mutableStateOf("") }
    var department by remember(uid) { mutableStateOf("") }

    DisposableEffect(uid) {
        val listener = db.collection("users").document(uid).addSnapshotListener { snap, _ ->
            if (snap != null && snap.exists()) {
                savedIds = ((snap.get("savedEvents") as? List<*>)?.filterIsInstance<String>()).orEmpty().toSet()
                snap.getString("displayName")?.takeIf { it.isNotBlank() }?.let { displayName = it }
                institution = snap.getString("institution").orEmpty()
                department = snap.getString("department").orEmpty()
            }
        }
        onDispose { listener.remove() }
    }

    WorkspaceScaffold(
        role = role,
        isDemo = false,
        displayName = displayName,
        institution = institution,
        department = department,
        events = state.events,
        loading = state.loading,
        error = state.error,
        savedIds = savedIds,
        onToggleSave = { eventId ->
            val next = if (eventId in savedIds) (savedIds - eventId) else (savedIds + eventId)
            savedIds = next
            db.collection("users").document(uid).update("savedEvents", next.toList())
        },
        theme = theme,
        setTheme = setTheme,
        logout = logout,
        eventActionSlot = { event ->
            if (role == "participant") {
                RegistrationStatus(db, uid, event.id)
                RegistrationForm(db, uid, event.id)
                if (event.isSubmissionOpen) ProjectScreen(db, uid, event.id)
            } else {
                Text(
                    "Full round builder and evaluator assignments are managed in ORIN Web; use Operations below for attendee QR check-in and announcements.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        journeySlot = { Journey(db, uid, state.events, savedIds) },
        teamSlot = { TeamScreen(db, uid) },
        activitySlot = { ActivityList(db, uid) },
        operationsSlot = { OrganizerOperations(db, uid, state.events) },
        evaluationsSlot = { LiveEvaluatorScreen() },
        extraSettingsSlot = {
            PushNotificationSettings(uid)
            AccountDeletionSettings()
        },
    )
}

@Composable
fun DemoWorkspace(
    role: String,
    theme: String,
    setTheme: (String) -> Unit,
    logout: () -> Unit,
) {
    val demo by AndroidDemoStore.state.collectAsStateWithLifecycle()
    val name = when (role) {
        "organizer" -> demo.organizerName
        "evaluator" -> demo.evaluatorName
        else -> demo.studentName
    }
    val institution = when (role) {
        "organizer" -> demo.organizerInstitution
        "evaluator" -> demo.evaluatorInstitution
        else -> demo.studentInstitution
    }
    val dept = when (role) {
        "organizer" -> "Event Operations"
        "evaluator" -> "Judging Panel"
        else -> demo.studentDepartment
    }

    WorkspaceScaffold(
        role = role,
        isDemo = true,
        displayName = name,
        institution = institution,
        department = dept,
        events = demo.events,
        loading = false,
        error = null,
        savedIds = demo.savedEventIds,
        onToggleSave = { AndroidDemoStore.toggleBookmark(it) },
        theme = theme,
        setTheme = setTheme,
        logout = logout,
        eventActionSlot = { event ->
            val announcements = demo.announcementsByEvent[event.id].orEmpty()
            if (announcements.isNotEmpty()) {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Organizer Announcements", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        announcements.forEach { note ->
                            Text("• $note", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
            if (role == "participant") {
                DemoEventActions(event = event, demo = demo)
            } else {
                Text(
                    "Use the Operations tab to review applicants, simulate QR check-in, and broadcast announcements.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        journeySlot = { DemoJourney(demo) },
        teamSlot = { DemoTeamScreen(demo) },
        activitySlot = { DemoActivityList(demo) },
        operationsSlot = { DemoOrganizerOperations(demo) },
        evaluationsSlot = { DemoEvaluatorScreen(demo) },
        extraSettingsSlot = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Demo Role Switcher", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("participant" to "Student", "organizer" to "Organizer", "evaluator" to "Evaluator").forEach { (id, lbl) ->
                        FilterChip(
                            selected = role == id,
                            onClick = { AndroidDemoStore.start(id) },
                            label = { Text(lbl) },
                        )
                    }
                }
                TextButton(onClick = { AndroidDemoStore.reset() }) {
                    Text("Reset Demo Data")
                }
            }
        },
    )
}

@Composable
private fun WorkspaceScaffold(
    role: String,
    isDemo: Boolean,
    displayName: String,
    institution: String,
    department: String,
    events: List<Event>,
    loading: Boolean,
    error: String?,
    savedIds: Set<String>,
    onToggleSave: (String) -> Unit,
    theme: String,
    setTheme: (String) -> Unit,
    logout: () -> Unit,
    eventActionSlot: @Composable ColumnScope.(Event) -> Unit,
    journeySlot: @Composable () -> Unit,
    teamSlot: @Composable () -> Unit,
    activitySlot: @Composable () -> Unit,
    operationsSlot: @Composable () -> Unit,
    evaluationsSlot: @Composable () -> Unit,
    extraSettingsSlot: @Composable () -> Unit,
) {
    var tab by remember { mutableStateOf(if (role == "evaluator") "Evaluations" else "Events") }
    var selected by remember { mutableStateOf<Event?>(null) }
    var search by remember { mutableStateOf("") }
    var categoryFilter by remember { mutableStateOf("All") }

    val navTabs = remember(role) {
        when (role) {
            "organizer" -> listOf(
                NavTab("Events", Icons.Filled.Search),
                NavTab("Operations", Icons.Filled.CheckCircle),
                NavTab("Activity", Icons.Filled.Notifications),
                NavTab("Settings", Icons.Filled.Settings),
            )
            "evaluator" -> listOf(
                NavTab("Evaluations", Icons.Filled.Star),
                NavTab("Events", Icons.Filled.Search),
                NavTab("Activity", Icons.Filled.Notifications),
                NavTab("Settings", Icons.Filled.Settings),
            )
            else -> listOf(
                NavTab("Events", Icons.Filled.Search),
                NavTab("My journey", Icons.Filled.DateRange),
                NavTab("Team", Icons.Filled.Person),
                NavTab("Activity", Icons.Filled.Notifications),
                NavTab("Settings", Icons.Filled.Settings),
            )
        }
    }

    BackHandler(selected != null) { selected = null }

    Scaffold(
        bottomBar = {
            NavigationBar {
                navTabs.forEach { item ->
                    NavigationBarItem(
                        selected = tab == item.label,
                        onClick = { tab = item.label; selected = null },
                        icon = { Icon(item.icon, contentDescription = item.label) },
                        label = { Text(item.label, maxLines = 1) },
                    )
                }
            }
        },
    ) { padding ->
        Column(
            Modifier
                .padding(padding)
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (isDemo) {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        val roleTitle = when (role) {
                            "organizer" -> "Organizer"
                            "evaluator" -> "Evaluator"
                            else -> "Student"
                        }
                        Text(
                            "DEMO MODE · $roleTitle",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            TextButton(
                                onClick = {
                                    val next = when (role) {
                                        "participant" -> "organizer"
                                        "organizer" -> "evaluator"
                                        else -> "participant"
                                    }
                                    AndroidDemoStore.start(next)
                                },
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                            ) {
                                Text("Next Role", style = MaterialTheme.typography.labelMedium)
                            }
                            TextButton(
                                onClick = logout,
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                            ) {
                                Text("Exit", style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }
            }

            when (tab) {
                "Settings" -> {
                    SettingsTab(
                        role = role,
                        isDemo = isDemo,
                        displayName = displayName,
                        institution = institution,
                        department = department,
                        theme = theme,
                        setTheme = setTheme,
                        logout = logout,
                        extraSettingsSlot = extraSettingsSlot,
                    )
                }
                "Activity" -> activitySlot()
                "My journey" -> journeySlot()
                "Team" -> teamSlot()
                "Operations" -> operationsSlot()
                "Evaluations" -> evaluationsSlot()
                else -> {
                    val event = events.find { it.id == selected?.id } ?: selected
                    if (event != null) {
                        EventDetailView(
                            event = event,
                            isSaved = event.id in savedIds,
                            onToggleSave = { onToggleSave(event.id) },
                            onBack = { selected = null },
                            actionContent = { eventActionSlot(event) },
                        )
                    } else {
                        Text(
                            if (role == "organizer") "Organizer Workspace" else "Discover Opportunities",
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.ExtraBold,
                        )
                        OutlinedTextField(
                            value = search,
                            onValueChange = { search = it },
                            label = { Text("Search events, categories, tags") },
                            leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                        )
                        val filters = listOf("All", "Hackathons", "Workshops", "Competitions", "Saved")
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(filters) { chip ->
                                FilterChip(
                                    selected = categoryFilter == chip,
                                    onClick = { categoryFilter = chip },
                                    label = { Text(chip) },
                                )
                            }
                        }

                        if (loading) {
                            Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator()
                            }
                        } else if (error != null) {
                            Text("Unable to load events: $error", color = MaterialTheme.colorScheme.error)
                        } else {
                            val filtered = events.filter { ev ->
                                val matchesSearch = search.isBlank() ||
                                    ev.title.contains(search, true) ||
                                    ev.category.contains(search, true) ||
                                    ev.tags.any { it.contains(search, true) }
                                val matchesFilter = when (categoryFilter) {
                                    "All" -> true
                                    "Saved" -> ev.id in savedIds
                                    else -> ev.category.equals(categoryFilter, ignoreCase = true)
                                }
                                matchesSearch && matchesFilter
                            }
                            if (filtered.isEmpty()) {
                                Text("No matching events found.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                items(filtered, key = { it.id }) { item ->
                                    EventCard(
                                        event = item,
                                        isSaved = item.id in savedIds,
                                        onToggleSave = { onToggleSave(item.id) },
                                        onClick = { selected = item },
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EventCard(
    event: Event,
    isSaved: Boolean,
    onToggleSave: () -> Unit,
    onClick: () -> Unit,
) {
    Card(onClick = onClick, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (event.category.isNotBlank()) OrinStatusPill(event.category)
                    if (event.mode.isNotBlank()) {
                        OrinStatusPill(
                            event.mode,
                            containerColor = MaterialTheme.colorScheme.surfaceVariant,
                            contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    if (event.isSubmissionOpen) {
                        OrinStatusPill(
                            "Submission Open",
                            containerColor = MaterialTheme.colorScheme.primaryContainer,
                            contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                    }
                }
                IconButton(onClick = onToggleSave, modifier = Modifier.size(32.dp)) {
                    Icon(
                        Icons.Filled.Star,
                        contentDescription = if (isSaved) "Remove bookmark" else "Save event",
                        tint = if (isSaved) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.45f),
                    )
                }
            }
            Text(event.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            if (event.description.isNotBlank()) {
                Text(
                    event.description,
                    maxLines = 2,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    listOfNotNull(
                        event.date.takeIf { it.isNotBlank() },
                        event.location.takeIf { it.isNotBlank() },
                    ).joinToString(" · ").ifEmpty { event.status },
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (event.maxCapacity > 0) {
                    Text(
                        "${event.registeredCount}/${event.maxCapacity} joined",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
            }
        }
    }
}

@Composable
private fun EventDetailView(
    event: Event,
    isSaved: Boolean,
    onToggleSave: () -> Unit,
    onBack: () -> Unit,
    actionContent: @Composable ColumnScope.() -> Unit,
) {
    Column(
        Modifier.verticalScroll(rememberScrollState()),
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
                Text("Back to events")
            }
            IconButton(onClick = onToggleSave) {
                Icon(
                    Icons.Filled.Star,
                    contentDescription = if (isSaved) "Saved" else "Save event",
                    tint = if (isSaved) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (event.status.isNotBlank()) OrinStatusPill(event.status)
            if (event.category.isNotBlank()) OrinStatusPill(event.category)
            if (event.isTeamEvent) OrinStatusPill("Team Event")
        }

        Text(event.title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        if (event.description.isNotBlank()) {
            Text(event.description, style = MaterialTheme.typography.bodyMedium)
        }

        val metaLines = listOfNotNull(
            event.date.takeIf { it.isNotBlank() }?.let { "Date: $it" },
            event.location.takeIf { it.isNotBlank() }?.let { "Venue: $it (${event.mode.ifEmpty { "Event" }})" },
            event.registrationDeadline.takeIf { it.isNotBlank() }?.let { "Registration closes: $it" },
        )
        if (metaLines.isNotEmpty()) {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    metaLines.forEach { line ->
                        Text(line, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }

        if (event.rounds.isNotEmpty()) {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Event Rounds Timeline", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    event.rounds.forEachIndexed { idx, round ->
                        val isCurrent = idx == event.currentRoundIndex
                        Row(
                            Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    "${idx + 1}. ${round.name}",
                                    fontWeight = if (isCurrent) FontWeight.ExtraBold else FontWeight.Medium,
                                    color = if (isCurrent) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                                val subtitle = listOfNotNull(
                                    round.type.takeIf { it.isNotBlank() },
                                    round.deadline.takeIf { it.isNotBlank() }?.let { "Due $it" },
                                ).joinToString(" · ")
                                if (subtitle.isNotBlank()) {
                                    Text(subtitle, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            if (isCurrent) {
                                OrinStatusPill(
                                    if (round.submissionRequired) "Submission Open" else "Active",
                                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                                )
                            }
                        }
                    }
                }
            }
        }

        actionContent()
    }
}

@Composable
private fun DemoEventActions(event: Event, demo: DemoState) {
    val existing = demo.registrations.find { it.eventId == event.id && it.uid == "demo-student-1" }
    var openRegDialog by remember(event.id) { mutableStateOf(false) }
    var nameInput by remember { mutableStateOf(demo.studentName) }
    var instInput by remember { mutableStateOf(demo.studentInstitution) }
    var showDemoQr by remember(event.id) { mutableStateOf(false) }
    var draftUrl by remember(event.id, demo.draftProjectUrls[event.id]) {
        mutableStateOf(demo.draftProjectUrls[event.id].orEmpty())
    }
    val locked = event.id in demo.lockedSubmissions
    var feedback by remember(event.id) { mutableStateOf("") }

    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Registration Status", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                OrinStatusPill(existing?.status ?: "Not registered")
            }
            if (existing == null) {
                Button(onClick = { openRegDialog = true }, modifier = Modifier.fillMaxWidth()) {
                    Text("Request registration")
                }
            } else {
                if (existing.scoreText.isNotBlank()) {
                    Text(existing.scoreText, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (existing.status == "Approved") {
                        OutlinedButton(onClick = { showDemoQr = !showDemoQr }) {
                            Text(if (showDemoQr) "Hide QR Pass" else "Show QR Pass")
                        }
                    }
                    TextButton(onClick = { AndroidDemoStore.cancelRegistration(event.id) }) {
                        Text("Cancel registration")
                    }
                }
                if (showDemoQr) {
                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        shape = MaterialTheme.shapes.medium,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("ORIN ATTENDANCE PASS", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold)
                            Text("Token: orin-pass:${event.id}-demo-student-1", style = MaterialTheme.typography.bodySmall)
                            Text("Present to the event organizer scanner at check-in.", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
    }

    if (existing?.status == "Approved" && event.isSubmissionOpen) {
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Project Submission", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                if (locked) {
                    Text("Final submission locked: ${draftUrl.ifBlank { "Submitted" }}", color = MaterialTheme.colorScheme.primary)
                } else {
                    OutlinedTextField(
                        value = draftUrl,
                        onValueChange = { draftUrl = it },
                        label = { Text("GitHub / Demo URL") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            enabled = draftUrl.isNotBlank(),
                            onClick = {
                                AndroidDemoStore.saveSubmission(event.id, draftUrl.trim(), lock = false)
                                feedback = "Draft saved."
                            },
                        ) { Text("Save draft") }
                        Button(
                            enabled = draftUrl.isNotBlank(),
                            onClick = {
                                AndroidDemoStore.saveSubmission(event.id, draftUrl.trim(), lock = true)
                                feedback = "Final submission locked."
                            },
                        ) { Text("Final lock") }
                    }
                }
                if (feedback.isNotBlank()) Text(feedback, style = MaterialTheme.typography.bodySmall)
            }
        }
    }

    if (openRegDialog) {
        AlertDialog(
            onDismissRequest = { openRegDialog = false },
            title = { Text("Register for ${event.title}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(nameInput, { nameInput = it }, label = { Text("Full name") }, singleLine = true)
                    OutlinedTextField(instInput, { instInput = it }, label = { Text("Institution") }, singleLine = true)
                }
            },
            confirmButton = {
                TextButton(
                    enabled = nameInput.isNotBlank() && instInput.isNotBlank(),
                    onClick = {
                        AndroidDemoStore.registerStudent(event.id, nameInput.trim(), instInput.trim())
                        openRegDialog = false
                    },
                ) { Text("Submit") }
            },
            dismissButton = {
                TextButton(onClick = { openRegDialog = false }) { Text("Cancel") }
            },
        )
    }
}

@Composable
private fun SettingsTab(
    role: String,
    isDemo: Boolean,
    displayName: String,
    institution: String,
    department: String,
    theme: String,
    setTheme: (String) -> Unit,
    logout: () -> Unit,
    extraSettingsSlot: @Composable () -> Unit,
) {
    Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("Profile & Settings", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(displayName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    OrinStatusPill(
                        when (role) {
                            "organizer" -> "Organizer"
                            "evaluator" -> "Evaluator"
                            else -> "Student"
                        },
                    )
                }
                if (institution.isNotBlank()) {
                    Text(
                        listOfNotNull(institution, department.takeIf { it.isNotBlank() }).joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (isDemo) {
                    Text(
                        "Running in offline/local Demo Mode.",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
            }
        }

        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Appearance", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Light", "Dark", "System").forEach { option ->
                        FilterChip(
                            selected = theme == option,
                            onClick = { setTheme(option) },
                            label = { Text(option) },
                        )
                    }
                }
            }
        }

        extraSettingsSlot()

        Button(
            onClick = logout,
            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(if (isDemo) "Exit Demo Mode" else "Sign out")
        }
    }
}
