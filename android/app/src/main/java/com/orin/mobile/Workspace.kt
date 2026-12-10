package com.orin.mobile

import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

private data class NavTab(val label: String, val icon: ImageVector)

private sealed interface NavRoute {
    data class Detail(val event: Event) : NavRoute
    data class EventJourney(val event: Event) : NavRoute
    data class Compare(val initialIds: List<String>) : NavRoute
    data object Inbox : NavRoute
    data object Support : NavRoute
    data object PrivacyLegal : NavRoute
}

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
    val scope = rememberCoroutineScope()

    var savedIds by remember(uid) { mutableStateOf(emptySet<String>()) }
    var registeredIds by remember(uid) { mutableStateOf(emptyList<String>()) }
    var recentEventIds by remember(uid) { mutableStateOf(emptyList<String>()) }
    var skills by remember(uid) { mutableStateOf(emptyList<String>()) }
    var displayName by remember(uid) {
        mutableStateOf(
            when (role) {
                "organizer" -> "ORIN Organizer"
                "evaluator" -> "ORIN Evaluator"
                else -> "ORIN Student"
            },
        )
    }
    var username by remember(uid) { mutableStateOf("") }
    var institution by remember(uid) { mutableStateOf("") }
    var department by remember(uid) { mutableStateOf("") }
    var degreeProgram by remember(uid) { mutableStateOf("") }
    var academicYear by remember(uid) { mutableStateOf("") }
    var bio by remember(uid) { mutableStateOf("") }
    var publicPortfolio by remember(uid) { mutableStateOf(false) }
    var emailAlerts by remember(uid) { mutableStateOf(true) }
    var activityUpdates by remember(uid) { mutableStateOf(true) }
    var loginStreak by remember(uid) { mutableLongStateOf(1L) }
    var organizerInterest by remember(uid) { mutableStateOf(false) }
    var unreadInboxCount by remember(uid) { mutableStateOf(0) }
    var certCount by remember(uid) { mutableStateOf(0) }

    DisposableEffect(uid) {
        val userSub = db.collection("users").document(uid).addSnapshotListener { snap, _ ->
            if (snap != null && snap.exists()) {
                savedIds = ((snap.get("savedEvents") as? List<*>)?.filterIsInstance<String>()).orEmpty().toSet()
                registeredIds = ((snap.get("registeredEvents") as? List<*>)?.filterIsInstance<String>()).orEmpty()
                recentEventIds = (snap.get("recentlyViewed") as? List<*>)?.mapNotNull {
                    (it as? Map<*, *>)?.get("eventId")?.toString()
                }.orEmpty()
                val rawTech = (snap.get("techStack") as? List<*>)?.filterIsInstance<String>().orEmpty()
                val rawSkills = (snap.get("skills") as? List<*>)?.filterIsInstance<String>().orEmpty()
                skills = (rawTech + rawSkills).distinct()
                snap.getString("displayName")?.takeIf { it.isNotBlank() }?.let { displayName = it }
                username = snap.safeStr("username")
                institution = snap.safeStr("institution")
                department = snap.safeStr("department")
                degreeProgram = snap.safeStr("degreeProgram").ifEmpty { snap.safeStr("degree") }
                academicYear = snap.safeStr("graduationYear").ifEmpty { snap.safeStr("academicYear") }
                bio = snap.safeStr("bio")
                publicPortfolio = snap.safeBool("publicPortfolio")
                val notifMap = snap.get("notificationSettings") as? Map<*, *>
                emailAlerts = (notifMap?.get("emailAlerts") as? Boolean) ?: true
                activityUpdates = (notifMap?.get("activityUpdates") as? Boolean) ?: true
                loginStreak = snap.safeLong("loginStreak", 1L) ?: 1L
                organizerInterest = snap.safeBool("organizerInterest")
            }
        }
        val notifSub = db.collection("users").document(uid).collection("notifications")
            .addSnapshotListener { snap, _ ->
                unreadInboxCount = snap?.documents.orEmpty().count { !it.safeBool("read") }
            }
        val certSub = db.collection("certificates").whereEqualTo("userId", uid)
            .addSnapshotListener { snap, _ ->
                certCount = snap?.size() ?: 0
            }
        onDispose { userSub.remove(); notifSub.remove(); certSub.remove() }
    }

    var tab by remember(role) {
        mutableStateOf(
            when (role) {
                "organizer" -> "Ops"
                "evaluator" -> "Reviews"
                else -> "Home"
            },
        )
    }
    val backStack = remember { mutableStateListOf<NavRoute>() }
    var compareIds by remember { mutableStateOf<List<String>>(emptyList()) }

    val navTabs = remember(role) {
        when (role) {
            "organizer" -> listOf(
                NavTab("Events", Icons.Filled.Search),
                NavTab("Ops", Icons.Filled.CheckCircle),
                NavTab("Inbox", Icons.Filled.Notifications),
                NavTab("Profile", Icons.Filled.Settings),
            )
            "evaluator" -> listOf(
                NavTab("Reviews", Icons.Filled.Star),
                NavTab("Events", Icons.Filled.Search),
                NavTab("Inbox", Icons.Filled.Notifications),
                NavTab("Profile", Icons.Filled.Settings),
            )
            else -> listOf(
                NavTab("Home", Icons.Filled.Home),
                NavTab("Explore", Icons.Filled.Search),
                NavTab("Journey", Icons.Filled.DateRange),
                NavTab("Team", Icons.Filled.Person),
                NavTab("Profile", Icons.Filled.Settings),
            )
        }
    }

    fun toggleBookmark(eventId: String) {
        val wasSaved = eventId in savedIds
        savedIds = if (wasSaved) (savedIds - eventId) else (savedIds + eventId)
        val op = if (wasSaved) FieldValue.arrayRemove(eventId) else FieldValue.arrayUnion(eventId)
        scope.launch {
            runCatching { db.collection("users").document(uid).update("savedEvents", op).await() }
        }
    }

    fun pushRoute(route: NavRoute) {
        backStack.add(route)
    }

    fun popRoute() {
        if (backStack.isNotEmpty()) backStack.removeAt(backStack.lastIndex)
    }

    BackHandler(enabled = backStack.isNotEmpty()) { popRoute() }

    val topRoute = backStack.lastOrNull()
    val registeredTeamEvents = remember(state.events, registeredIds) {
        state.events.filter { it.id in registeredIds && it.isTeamEvent }
    }

    Scaffold(
        bottomBar = {
            if (topRoute == null) {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                    navTabs.forEach { item ->
                        NavigationBarItem(
                            selected = tab == item.label,
                            onClick = { tab = item.label },
                            icon = {
                                if (item.label == "Inbox" && unreadInboxCount > 0) {
                                    BadgedBox(badge = { Badge { Text("$unreadInboxCount") } }) {
                                        Icon(item.icon, contentDescription = item.label)
                                    }
                                } else {
                                    Icon(item.icon, contentDescription = item.label)
                                }
                            },
                            label = { Text(item.label, maxLines = 1) },
                        )
                    }
                }
            }
        },
    ) { padding ->
        Column(
            Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            when (topRoute) {
                is NavRoute.Detail -> {
                    val liveEvent = state.events.find { it.id == topRoute.event.id } ?: topRoute.event
                    EventDetailScreen(
                        db = db,
                        uid = uid,
                        role = role,
                        initialEvent = liveEvent,
                        isSaved = liveEvent.id in savedIds,
                        onToggleSave = { toggleBookmark(liveEvent.id) },
                        onBack = { popRoute() },
                        onOpenJourney = { pushRoute(NavRoute.EventJourney(it)) },
                    )
                }

                is NavRoute.EventJourney -> {
                    val liveEvent = state.events.find { it.id == topRoute.event.id } ?: topRoute.event
                    EventJourneyScreen(
                        db = db,
                        uid = uid,
                        initialEvent = liveEvent,
                        onBack = { popRoute() },
                        onOpenTeamTab = {
                            backStack.clear()
                            tab = "Team"
                        },
                    )
                }

                is NavRoute.Compare -> CompareEventsScreen(
                    events = state.events,
                    initialChoices = topRoute.initialIds,
                    onBack = { popRoute() },
                    onOpenEvent = { pushRoute(NavRoute.Detail(it)) },
                )

                NavRoute.Inbox -> Column(Modifier.fillMaxSize()) {
                    TextButton(onClick = { popRoute() }, contentPadding = PaddingValues(horizontal = 4.dp)) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Back")
                    }
                    ActivityList(
                        db = db,
                        uid = uid,
                        onOpenEventById = { eventId ->
                            state.events.find { it.id == eventId }?.let { pushRoute(NavRoute.EventJourney(it)) }
                        },
                    )
                }

                NavRoute.Support -> SupportScreen(db = db, uid = uid, displayName = displayName, onBack = { popRoute() })

                NavRoute.PrivacyLegal -> PrivacyLegalScreen(
                    db = db,
                    uid = uid,
                    initialPublicPortfolio = publicPortfolio,
                    initialEmailAlerts = emailAlerts,
                    initialActivityUpdates = activityUpdates,
                    onBack = { popRoute() },
                )

                null -> when (tab) {
                    "Home" -> HomeTab(
                        displayName = displayName,
                        institution = institution,
                        events = state.events,
                        loading = state.loading,
                        error = state.error,
                        registeredIds = registeredIds,
                        recentEventIds = recentEventIds,
                        savedIds = savedIds,
                        certCount = certCount,
                        streak = loginStreak,
                        skills = skills,
                        unreadInboxCount = unreadInboxCount,
                        onRetry = workspace::retry,
                        onOpenEvent = { pushRoute(NavRoute.Detail(it)) },
                        onOpenJourney = { pushRoute(NavRoute.EventJourney(it)) },
                        onToggleSave = ::toggleBookmark,
                        onOpenExplore = { tab = "Explore" },
                        onOpenMyJourney = { tab = "Journey" },
                        onOpenCompare = { pushRoute(NavRoute.Compare(compareIds)) },
                        onOpenSupport = { pushRoute(NavRoute.Support) },
                        onOpenInbox = { pushRoute(NavRoute.Inbox) },
                    )

                    "Explore", "Events" -> ExploreTab(
                        role = role,
                        events = state.events,
                        loading = state.loading,
                        error = state.error,
                        savedIds = savedIds,
                        compareIds = compareIds,
                        onRetry = workspace::retry,
                        onToggleCompareId = { id ->
                            compareIds = if (id in compareIds) compareIds - id else (compareIds + id).takeLast(2)
                        },
                        onOpenCompare = { pushRoute(NavRoute.Compare(compareIds)) },
                        onToggleSave = ::toggleBookmark,
                        onOpenEvent = { pushRoute(NavRoute.Detail(it)) },
                    )

                    "Journey" -> Journey(
                        db = db,
                        uid = uid,
                        events = state.events,
                        savedIds = savedIds,
                        username = username,
                        onOpenEvent = { pushRoute(NavRoute.Detail(it)) },
                        onOpenJourney = { pushRoute(NavRoute.EventJourney(it)) },
                    )

                    "Team" -> TeamScreen(
                        db = db,
                        uid = uid,
                        displayName = displayName,
                        registeredTeamEvents = registeredTeamEvents,
                    )

                    "Ops" -> OrganizerOperations(
                        db = db,
                        uid = uid,
                        events = state.events,
                        loading = state.loading,
                        error = state.error,
                        onRetry = workspace::retry,
                    )

                    "Reviews" -> LiveEvaluatorScreen()

                    "Inbox" -> ActivityList(
                        db = db,
                        uid = uid,
                        onOpenEventById = { eventId ->
                            state.events.find { it.id == eventId }?.let { pushRoute(NavRoute.Detail(it)) }
                        },
                    )

                    "Profile" -> ProfileSettingsTab(
                        db = db,
                        uid = uid,
                        role = role,
                        displayName = displayName,
                        username = username,
                        institution = institution,
                        department = department,
                        bio = bio,
                        degreeProgram = degreeProgram,
                        academicYear = academicYear,
                        skills = skills,
                        organizerInterest = organizerInterest,
                        unreadInboxCount = unreadInboxCount,
                        theme = theme,
                        setTheme = setTheme,
                        onOpenInbox = { pushRoute(NavRoute.Inbox) },
                        onOpenSupport = { pushRoute(NavRoute.Support) },
                        onOpenPrivacyLegal = { pushRoute(NavRoute.PrivacyLegal) },
                        logout = logout,
                    )
                }
            }
        }
    }
}

@Composable
private fun HomeTab(
    displayName: String,
    institution: String,
    events: List<Event>,
    loading: Boolean,
    error: String?,
    registeredIds: List<String>,
    recentEventIds: List<String>,
    savedIds: Set<String>,
    certCount: Int,
    streak: Long,
    skills: List<String>,
    unreadInboxCount: Int,
    onRetry: () -> Unit,
    onOpenEvent: (Event) -> Unit,
    onOpenJourney: (Event) -> Unit,
    onToggleSave: (String) -> Unit,
    onOpenExplore: () -> Unit,
    onOpenMyJourney: () -> Unit,
    onOpenCompare: () -> Unit,
    onOpenSupport: () -> Unit,
    onOpenInbox: () -> Unit,
) {
    val recommended = remember(events, skills) {
        if (skills.isEmpty()) events.take(4)
        else events.map { ev ->
            val hay = (listOf(ev.title, ev.category, ev.description) + ev.tags).joinToString(" ").lowercase()
            val hits = skills.count { hay.contains(it.lowercase()) }
            ev to hits
        }.sortedByDescending { it.second }.take(4).map { it.first }
    }
    val upcomingJoined = remember(events, registeredIds) {
        events.filter { it.id in registeredIds }.take(4)
    }
    val recentlyViewed = remember(events, recentEventIds) {
        recentEventIds.mapNotNull { id -> events.find { it.id == id } }.take(4)
    }

    LazyColumn(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        "Welcome back, ${displayName.substringBefore(' ')}",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold,
                    )
                    Text(
                        institution.ifBlank { "Student Workspace" },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                IconButton(onClick = onOpenInbox) {
                    if (unreadInboxCount > 0) {
                        BadgedBox(badge = { Badge { Text("$unreadInboxCount") } }) {
                            Icon(Icons.Filled.Notifications, contentDescription = "Notifications")
                        }
                    } else {
                        Icon(Icons.Filled.Notifications, contentDescription = "Notifications")
                    }
                }
            }
        }

        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                MetricTile(Modifier.weight(1f), "${registeredIds.size}", "Joined")
                MetricTile(Modifier.weight(1f), "${savedIds.size}", "Saved")
                MetricTile(Modifier.weight(1f), "$certCount", "Certs")
                MetricTile(Modifier.weight(1f), "${streak}d", "Streak")
            }
        }

        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item { FilledTonalButton(onClick = onOpenMyJourney) { Text("My Journey") } }
                item { FilledTonalButton(onClick = onOpenCompare) { Text("Compare") } }
                item { FilledTonalButton(onClick = onOpenSupport) { Text("Support") } }
                item { OutlinedButton(onClick = onOpenExplore) { Text("Explore (${events.size})") } }
            }
        }

        if (upcomingJoined.isNotEmpty()) {
            item {
                Text("Active Competition Journeys", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            }
            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(upcomingJoined, key = { "up-${it.id}" }) { ev ->
                        Card(
                            onClick = { onOpenJourney(ev) },
                            modifier = Modifier.width(230.dp),
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        ) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                OrinStatusPill(ev.activeRound?.name ?: ev.status)
                                Text(ev.title, fontWeight = FontWeight.Bold, maxLines = 1)
                                Text(formatCountdownLabel(ev.activeRound?.deadline?.ifBlank { ev.date } ?: ev.date), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }
                }
            }
        }

        if (recentlyViewed.isNotEmpty()) {
            item {
                Text("Recently Viewed", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            }
            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(recentlyViewed, key = { "rv-${it.id}" }) { ev ->
                        OutlinedButton(onClick = { onOpenEvent(ev) }) { Text(ev.title, maxLines = 1) }
                    }
                }
            }
        }

        item {
            Text(
                if (skills.isEmpty()) "Featured Opportunities" else "Recommended For Your Skills",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
        }

        if (loading) {
            item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        } else if (error != null) {
            item { OrinRetryCard("Unable to load events: $error", onRetry = onRetry) }
        } else if (recommended.isEmpty()) {
            item { OrinEmptyCard("No published events yet", "New competitions and workshops appear here automatically once published.") }
        } else {
            items(recommended, key = { "home-${it.id}" }) { event ->
                EventCard(
                    event = event,
                    isSaved = event.id in savedIds,
                    isCompareSelected = false,
                    onToggleCompare = null,
                    onToggleSave = { onToggleSave(event.id) },
                    onClick = { onOpenEvent(event) },
                )
            }
        }
    }
}

@Composable
private fun MetricTile(modifier: Modifier, value: String, label: String) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column(
            Modifier.padding(vertical = 12.dp, horizontal = 6.dp).fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.primary)
            Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun ExploreTab(
    role: String,
    events: List<Event>,
    loading: Boolean,
    error: String?,
    savedIds: Set<String>,
    compareIds: List<String>,
    onRetry: () -> Unit,
    onToggleCompareId: (String) -> Unit,
    onOpenCompare: () -> Unit,
    onToggleSave: (String) -> Unit,
    onOpenEvent: (Event) -> Unit,
) {
    var search by remember { mutableStateOf("") }
    var sortTab by remember { mutableStateOf("For You") }
    var categoryFilter by remember { mutableStateOf("All") }
    var modeFilter by remember { mutableStateOf("All") }
    var difficultyFilter by remember { mutableStateOf("All") }
    var feeFilter by remember { mutableStateOf("All") }
    var showFilterSheet by remember { mutableStateOf(false) }

    val categories = remember(events) { listOf("All") + events.map { it.category }.filter { it.isNotBlank() }.distinct() }
    val hasActiveFilter = categoryFilter != "All" || modeFilter != "All" || difficultyFilter != "All" || feeFilter != "All"

    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(
            if (role == "organizer") "Hosted Events" else "Explore Opportunities",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.ExtraBold,
        )
        if (events.size >= 2) {
            TextButton(onClick = onOpenCompare) {
                Text(if (compareIds.size == 2) "Compare (2)" else "Compare")
            }
        }
    }

    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(
            value = search,
            onValueChange = { search = it },
            label = { Text("Search events...") },
            leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
            modifier = Modifier.weight(1f),
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
        )
        FilledTonalButton(
            onClick = { showFilterSheet = true },
            modifier = Modifier.heightIn(min = 52.dp),
        ) {
            Icon(Icons.Filled.Menu, contentDescription = "Open filters", modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(4.dp))
            Text(if (hasActiveFilter) "Filters*" else "Filter")
        }
    }

    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items(listOf("For You", "Trending", "New", "Closing Soon", "Saved")) { chip ->
            FilterChip(
                selected = sortTab == chip,
                onClick = { sortTab = chip },
                label = { Text(chip) },
            )
        }
    }

    if (loading) {
        LinearProgressIndicator(Modifier.fillMaxWidth())
    } else if (error != null) {
        OrinRetryCard("Unable to load events: $error", onRetry = onRetry)
    } else {
        val nowMs = System.currentTimeMillis()
        val sorted = when (sortTab) {
            "Trending" -> events.sortedByDescending { it.registeredCount }
            "New" -> events.sortedByDescending { it.createdAtMs }
            "Closing Soon" -> events
                .filter { (parseDateMillis(it.registrationDeadline.ifBlank { it.date }) ?: 0L) > nowMs }
                .sortedBy { parseDateMillis(it.registrationDeadline.ifBlank { it.date }) ?: Long.MAX_VALUE }
            "Saved" -> events.filter { it.id in savedIds }
            else -> events
        }
        val filtered = sorted.filter { ev ->
            val matchesSearch = search.isBlank() ||
                ev.title.contains(search, true) ||
                ev.category.contains(search, true) ||
                ev.description.contains(search, true) ||
                ev.tags.any { it.contains(search, true) }
            val matchesCategory = categoryFilter == "All" || ev.category.equals(categoryFilter, true)
            val matchesMode = modeFilter == "All" || ev.mode.contains(modeFilter, true)
            val matchesDiff = difficultyFilter == "All" || ev.difficulty.equals(difficultyFilter, true)
            val matchesFee = when (feeFilter) {
                "Free" -> ev.feeLabel.equals("Free", true)
                "Paid" -> !ev.feeLabel.equals("Free", true)
                else -> true
            }
            matchesSearch && matchesCategory && matchesMode && matchesDiff && matchesFee
        }

        if (compareIds.isNotEmpty()) {
            Card(
                Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f)),
            ) {
                Row(Modifier.padding(12.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Selected ${compareIds.size}/2 for comparison", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (compareIds.size == 2) Button(onClick = onOpenCompare) { Text("Compare Now") }
                    }
                }
            }
        }

        if (filtered.isEmpty()) {
            OrinEmptyCard(
                "No matching events",
                "Try clearing your search or resetting filter chips.",
                actionLabel = if (hasActiveFilter || search.isNotBlank()) "Reset Filters" else null,
                onAction = if (hasActiveFilter || search.isNotBlank()) {
                    {
                        search = ""; categoryFilter = "All"; modeFilter = "All"; difficultyFilter = "All"; feeFilter = "All"
                    }
                } else null,
            )
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                items(filtered, key = { it.id }) { item ->
                    EventCard(
                        event = item,
                        isSaved = item.id in savedIds,
                        isCompareSelected = item.id in compareIds,
                        onToggleCompare = if (events.size >= 2) { { onToggleCompareId(item.id) } } else null,
                        onToggleSave = { onToggleSave(item.id) },
                        onClick = { onOpenEvent(item) },
                    )
                }
            }
        }
    }

    if (showFilterSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(onDismissRequest = { showFilterSheet = false }, sheetState = sheetState) {
            Column(
                Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Filter Opportunities", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                    TextButton(onClick = {
                        categoryFilter = "All"; modeFilter = "All"; difficultyFilter = "All"; feeFilter = "All"
                    }) { Text("Reset") }
                }

                Text("Category", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    categories.forEach { cat ->
                        FilterChip(selected = categoryFilter == cat, onClick = { categoryFilter = cat }, label = { Text(cat) })
                    }
                }

                Text("Format", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("All", "Online", "Offline", "Hybrid").forEach { m ->
                        FilterChip(selected = modeFilter == m, onClick = { modeFilter = m }, label = { Text(m) })
                    }
                }

                Text("Difficulty", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("All", "Beginner", "Intermediate", "Advanced").forEach { d ->
                        FilterChip(selected = difficultyFilter == d, onClick = { difficultyFilter = d }, label = { Text(d) })
                    }
                }

                Text("Entry Fee", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("All", "Free", "Paid").forEach { f ->
                        FilterChip(selected = feeFilter == f, onClick = { feeFilter = f }, label = { Text(f) })
                    }
                }

                Button(
                    onClick = { showFilterSheet = false },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("Apply Filters") }
            }
        }
    }
}

@Composable
private fun EventCard(
    event: Event,
    isSaved: Boolean,
    isCompareSelected: Boolean,
    onToggleCompare: (() -> Unit)?,
    onToggleSave: () -> Unit,
    onClick: () -> Unit,
) {
    val displayStatus = deriveDisplayStatus(event)
    Card(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    ) {
        Column {
            Box(
                Modifier
                    .fillMaxWidth()
                    .background(Brush.linearGradient(listOf(Color(0xFF312E81), Color(0xFF6D28D9))))
                    .padding(horizontal = 16.dp, vertical = 12.dp),
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
                        if (event.category.isNotBlank()) {
                            OrinStatusPill(event.category, containerColor = Color.White.copy(alpha = 0.2f), contentColor = Color.White)
                        }
                        if (event.mode.isNotBlank()) {
                            OrinStatusPill(event.mode, containerColor = Color.White.copy(alpha = 0.14f), contentColor = Color.White)
                        }
                    }
                    IconButton(onClick = onToggleSave, modifier = Modifier.size(32.dp)) {
                        Icon(
                            Icons.Filled.Star,
                            contentDescription = if (isSaved) "Remove bookmark" else "Save event",
                            tint = if (isSaved) Color(0xFFFDE047) else Color.White.copy(alpha = 0.65f),
                        )
                    }
                }
            }

            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(event.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold, modifier = Modifier.weight(1f))
                    OrinStatusPill(displayStatus)
                }

                if (event.description.isNotBlank()) {
                    Text(
                        event.description.replace("**", ""),
                        maxLines = 2,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }

                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        listOfNotNull(
                            event.date.takeIf { it.isNotBlank() },
                            event.location.takeIf { it.isNotBlank() },
                            event.feeLabel.takeIf { it.isNotBlank() },
                        ).joinToString(" · ").ifEmpty { "Open Opportunity" },
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                    if (event.maxCapacity > 0) {
                        Text(
                            "${event.registeredCount}/${event.maxCapacity}",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }

                if (onToggleCompare != null) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = onToggleCompare, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)) {
                            Text(if (isCompareSelected) "Compare Selected ✓" else "+ Compare", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
    }
}
