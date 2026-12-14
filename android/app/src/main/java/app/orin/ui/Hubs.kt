package app.orin.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.height
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.MyRegistration
import app.orin.data.OrinApi
import app.orin.data.countLastWeek
import kotlinx.coroutines.launch

/** The row of inner tabs under a screen header, as in the design sheets (Events / People / Groups). */
@Composable
internal fun InnerTabs(labels: List<String>, selected: Int, onSelect: (Int) -> Unit) {
    ScrollableTabRow(selectedTabIndex = selected.coerceIn(0, labels.lastIndex), edgePadding = 8.dp, containerColor = androidx.compose.ui.graphics.Color.Transparent) {
        labels.forEachIndexed { i, l ->
            Tab(selected = selected == i, onClick = { onSelect(i) }, text = { Text(l, maxLines = 1, softWrap = false) })
        }
    }
}

/** Find: events, people and groups in one place. */
@Composable
internal fun FindHub(api: OrinApi, circlesOn: Boolean, selected: Int, onSelect: (Int) -> Unit, onEvent: (String) -> Unit) {
    var personId by remember { mutableStateOf<String?>(null) }
    androidx.activity.compose.BackHandler(enabled = personId != null) { personId = null }
    val labels = buildList { add("Events"); add("People"); if (circlesOn) add("Groups") }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Find events")
        InnerTabs(labels, selected, onSelect)
        androidx.compose.runtime.CompositionLocalProvider(LocalEmbedded provides true) {
        when (selected) {
            0 -> ExploreTab(api, onEvent)
            1 -> {
                val who = personId
                if (who == null) PeopleTab(api, onOpen = { personId = it }) else PortfolioScreen(api, who, mine = false, onBack = { personId = null })
            }
            else -> CirclesSection(api)
        }
        }
    }
}

/** My events: registered, calendar, saved, teams and projects. */
@Composable
internal fun MyEventsHub(
    api: OrinApi,
    selected: Int,
    onSelect: (Int) -> Unit,
    onEvent: (String) -> Unit,
    onWorkspace: (String, String, String) -> Unit,
    onTicket: (String, String) -> Unit,
    onTeam: (String, String) -> Unit,
    onFind: () -> Unit,
) {
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("My events")
        InnerTabs(listOf("Registered", "Calendar", "Saved", "Teams", "Projects"), selected, onSelect)
        androidx.compose.runtime.CompositionLocalProvider(LocalEmbedded provides true) {
        when (selected) {
            0 -> JourneyTab(api, onEvent, onWorkspace, onTicket, onFind)
            1 -> CalendarTab(api, onEvent)
            2 -> SavedTab(api, onEvent)
            3 -> TeamsTab(api, onTeam)
            else -> ProjectsTab(api)
        }
        }
    }
}

/** The "Your week" card that used to sit on the old Tickets tab. */
@Composable
internal fun WeekCards(api: OrinApi, joinedDates: List<String?>) {
    var certCount by remember { mutableStateOf(0) }
    LaunchedEffect(Unit) {
        runCatching { certCount = countLastWeek(api.certificates().map { it.issuedAt }, java.time.Instant.now()) }
    }
    val joined = countLastWeek(joinedDates, java.time.Instant.now())
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (joined > 0 || certCount > 0) OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp)) {
                Text("Your week", style = MaterialTheme.typography.titleMedium)
                Text("Events joined: $joined · Certificates earned: $certCount", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp))
            }
        }
    }
}

/** Every team you are on, with a way in by join code. */
@Composable
internal fun TeamsTab(api: OrinApi, onTeam: (String, String) -> Unit) {
    var teams by remember { mutableStateOf<List<Triple<String, String, String>>?>(null) } // team id, team name, event title
    var error by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableStateOf(0) }
    var joining by remember { mutableStateOf(false) }
    LaunchedEffect(reload) {
        try {
            val regs: List<MyRegistration> = api.myRegistrations().filter { it.teamId != null }
            val names = api.teamNames(regs.mapNotNull { it.teamId }.distinct())
            teams = regs.distinctBy { it.teamId }.map { Triple(it.teamId!!, names[it.teamId] ?: "Team", it.events?.title ?: "Event") }
        } catch (e: Exception) { error = friendly(e) }
    }
    Column(Modifier.fillMaxSize()) {
        Text("Chat, tasks and files for every team you are on.", style = MaterialTheme.typography.bodyMedium, color = mutedColor(), modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 12.dp))
        val list = teams
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            else -> LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (list.isEmpty()) item { EmptyHint(Icons.Default.Groups, "No teams yet", "Register for a team event, or join one with a code.") }
                items(list, key = { it.first }) { (id, name, event) ->
                    OrinCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(44.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
                                Text(name.take(2).uppercase(), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
                            }
                            Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                                Text(name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                                Text(event, style = MaterialTheme.typography.bodySmall, color = mutedColor())
                            }
                            FilledTonalButton(onClick = { onTeam(id, name) }) { Text("Open") }
                        }
                    }
                }
            }
        }
        OutlinedButton(onClick = { joining = true }, modifier = Modifier.fillMaxWidth().padding(16.dp)) { Text("Join with a code") }
    }
    if (joining) JoinByCode(api, onDismiss = { joining = false }, onJoined = { joining = false; reload++ })
}

@Composable
private fun EmptyHint(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, body: String) {
    Column(Modifier.fillMaxWidth().padding(vertical = 32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        androidx.compose.material3.Icon(icon, null, Modifier.size(32.dp), tint = mutedColor())
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        Text(body, style = MaterialTheme.typography.bodyMedium, color = mutedColor())
    }
}

@Composable
private fun JoinByCode(api: OrinApi, onDismiss: () -> Unit, onJoined: () -> Unit) {
    var code by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Join a team") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Ask the team lead for the join code.", style = MaterialTheme.typography.bodyMedium)
                OutlinedTextField(code, { code = it.uppercase().trim() }, singleLine = true, label = { Text("Join code") }, modifier = Modifier.fillMaxWidth())
                error?.let { Text(it, color = DangerFg, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            Button(enabled = code.length >= 4 && !busy, onClick = {
                busy = true; error = null
                scope.launch {
                    try { api.registerJoinTeam(code); onJoined() } catch (e: Exception) { error = friendly(e) }
                    busy = false
                }
            }) { Text(if (busy) "Joining…" else "Join team") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

/** Profile: who you are, your certificates and awards, your public page, and every setting and role tool. */
@Composable
internal fun ProfileHub(
    api: OrinApi,
    sections: List<MoreSection>,
    selected: Int,
    onSelect: (Int) -> Unit,
    onOpen: (Int) -> Unit,
    onEditProfile: () -> Unit,
    onSignOut: () -> Unit,
) {
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Profile")
        InnerTabs(listOf("About", "Certificates", "Awards", "Portfolio"), selected, onSelect)
        androidx.compose.runtime.CompositionLocalProvider(LocalEmbedded provides true) {
        when (selected) {
            0 -> AboutTab(api, sections, onOpen, onEditProfile, onSelect, onSignOut)
            1 -> WalletTab(api)
            2 -> AchievementsTab(api)
            else -> api.userId?.let { PortfolioScreen(api, it, mine = true, onBack = null) }
        }
        }
    }
}

@Composable
private fun AboutTab(api: OrinApi, sections: List<MoreSection>, onOpen: (Int) -> Unit, onEdit: () -> Unit, onSelect: (Int) -> Unit, onSignOut: () -> Unit) {
    var data by remember { mutableStateOf<app.orin.data.PortfolioData?>(null) }
    LaunchedEffect(Unit) { data = runCatching { api.portfolio(api.userId ?: "") }.getOrNull() }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
        val d = data
        Row(Modifier.padding(horizontal = 20.dp, vertical = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(64.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
                Text((d?.fullName?.trim()?.firstOrNull() ?: api.email.orEmpty().firstOrNull() ?: 'O').uppercase(), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
            }
            Column(Modifier.padding(start = 16.dp)) {
                Text(d?.fullName?.ifBlank { null } ?: api.email.orEmpty(), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                d?.headline?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor()) }
                d?.college?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
            }
        }
        Row(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = onEdit, modifier = Modifier.weight(1f)) { Text("Edit profile") }
            FilledTonalButton(onClick = { onSelect(3) }, modifier = Modifier.weight(1f)) { Text("Portfolio") }
        }
        if (!d?.skills.isNullOrEmpty()) {
            Row(Modifier.padding(start = 20.dp, end = 20.dp, top = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Skills", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                d!!.skills.take(4).forEach { Chip(it, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer) }
            }
        }
        sections.forEach { section ->
            Text(section.title.uppercase(), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold, color = mutedColor(), modifier = Modifier.padding(start = 24.dp, top = 20.dp, bottom = 8.dp))
            OrinCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                section.items.forEachIndexed { i, item ->
                    if (i > 0) Box(Modifier.fillMaxWidth().padding(start = 72.dp).height(1.dp).background(MaterialTheme.colorScheme.outline))
                    MoreRow(item.icon, item.title, item.subtitle) { onOpen(item.tab) }
                }
            }
        }
        OrinCard(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 20.dp)) {
            MoreRow(Icons.AutoMirrored.Filled.Logout, "Sign out", "", danger = true, onClick = onSignOut)
        }
    }
}
