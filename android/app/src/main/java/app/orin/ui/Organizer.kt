package app.orin.ui

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.orin.data.EventSummary
import app.orin.data.impactReport
import app.orin.data.impactText
import app.orin.data.OrinApi
import app.orin.data.OrgCert
import app.orin.data.OrgReg
import app.orin.data.RoundEntry
import app.orin.data.RoundSummary
import app.orin.data.StaffApi

private sealed interface OScreen {
    data object Home : OScreen
    data class Manage(val eventId: String) : OScreen
    data class Wizard(val eventId: String?) : OScreen
    data object Scan : OScreen
    data class Round(val eventId: String, val round: RoundSummary) : OScreen
    data class Quiz(val round: RoundSummary) : OScreen
    data class Impact(val eventId: String) : OScreen
}

/** The organizer side of the app: my events, one event's control room, the create-event wizard. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OrganizerApp(api: OrinApi, onExit: () -> Unit, onOpenEvent: (String) -> Unit) {
    val staff = remember { StaffApi(api) }
    var stack by remember { mutableStateOf<List<OScreen>>(listOf(OScreen.Home)) }
    fun push(s: OScreen) { stack = stack + s }
    fun pop() { if (stack.size > 1) stack = stack.dropLast(1) else onExit() }
    BackHandler { pop() }
    StaffTheme {
        when (val s = stack.last()) {
            OScreen.Home -> OrganizerHome(api, staff, onBack = onExit, onManage = { push(OScreen.Manage(it)) }, onNew = { push(OScreen.Wizard(null)) }, onScan = { push(OScreen.Scan) })
            is OScreen.Manage -> ManageEvent(api, staff, s.eventId, onBack = { pop() }, onEdit = { push(OScreen.Wizard(s.eventId)) }, onScan = { push(OScreen.Scan) }, onRound = { r -> push(OScreen.Round(s.eventId, r)) }, onQuiz = { r -> push(OScreen.Quiz(r)) }, onPublic = onOpenEvent, onOpenOther = { stack = listOf(OScreen.Home, OScreen.Manage(it)) }, onImpact = { push(OScreen.Impact(s.eventId)) })
            is OScreen.Wizard -> EventWizard(staff, s.eventId, onBack = { pop() }, onSaved = { id -> stack = listOf(OScreen.Home, OScreen.Manage(id)) })
            OScreen.Scan -> Scaffold(topBar = { TopAppBar(title = { Text("Check-in") }, navigationIcon = { IconButton(onClick = { pop() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad -> Box(Modifier.padding(pad)) { ScanTab(api) } }
            is OScreen.Round -> RoundScreen(staff, s.round, onBack = { pop() }, onQuiz = { push(OScreen.Quiz(s.round)) })
            is OScreen.Quiz -> QuizEditor(staff, s.round, onBack = { pop() })
            is OScreen.Impact -> ImpactScreen(api, staff, s.eventId, onBack = { pop() })
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun OrganizerHome(api: OrinApi, staff: StaffApi, onBack: () -> Unit, onManage: (String) -> Unit, onNew: () -> Unit, onScan: () -> Unit) {
    val events = load(Unit) { staff.organized() }
    val list = events.value
    val counts = load(list?.map { it.id }) { staff.regCounts(list.orEmpty().map { it.id }) }
    Scaffold(
        topBar = { TopAppBar(title = { Text("Organizer") }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }, actions = { IconButton(onClick = onScan) { Icon(Icons.Default.QrCodeScanner, "Scan check-in") } }) },
    ) { pad ->
        when {
            list == null && events.error == null -> Box(Modifier.padding(pad).fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            list == null -> Box(Modifier.padding(pad).fillMaxSize()) { Message(events.error ?: "Couldn’t load your events.") }
            else -> Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val c = counts.value.orEmpty()
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Stat("${list.size}", "Events", Modifier.weight(1f))
                    Stat("${list.count { it.status == "published" || it.status == "in_progress" }}", "Live", Modifier.weight(1f))
                    Stat("${c.values.sumOf { it.values.sum() }}", "Sign-ups", Modifier.weight(1f))
                    Stat("${c.values.sumOf { it["pending"] ?: 0 }}", "To review", Modifier.weight(1f))
                }
                Button(onClick = onNew, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.Add, null, Modifier.width(18.dp)); Text("Create an event", Modifier.padding(start = 8.dp)) }
                if (list.isEmpty()) EmptyState(Icons.Default.Event, "No events yet", "Create your first event. It stays a draft until your college admin approves it.")
                list.forEach { e ->
                    val reg = c[e.id].orEmpty()
                    OrinCard(Modifier.fillMaxWidth().clickable { onManage(e.id) }) {
                        Banner(e.bannerUrl, Modifier.fillMaxWidth().height(96.dp))
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { StatusChip(e.status); e.category?.let { Chip(it, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer) } }
                            Text(e.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(shortWhen(e.startsAt), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                            Text("${reg["approved"] ?: 0} approved · ${reg["pending"] ?: 0} pending · ${reg["waitlisted"] ?: 0} waitlisted", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                        }
                    }
                }
            }
        }
    }
}

private val TABS = listOf("Readiness", "Sign-ups", "Attendance", "Rounds", "Judges", "Results", "News", "Stats", "Certificates", "Team")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ManageEvent(
    api: OrinApi, staff: StaffApi, eventId: String, onBack: () -> Unit, onEdit: () -> Unit, onScan: () -> Unit,
    onRound: (RoundSummary) -> Unit, onQuiz: (RoundSummary) -> Unit, onPublic: (String) -> Unit, onOpenOther: (String) -> Unit, onImpact: () -> Unit,
) {
    val ev = load(eventId) { staff.organizedEvent(eventId) }
    val rounds = load(eventId) { api.rounds(eventId) }
    var tab by remember { mutableStateOf(0) }
    val e = ev.value
    Scaffold(
        topBar = { TopAppBar(title = { Text(e?.title ?: "Event", maxLines = 1, overflow = TextOverflow.Ellipsis) }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }, actions = { e?.let { StatusChip(it.status) }; Box(Modifier.width(12.dp)) }) },
    ) { pad ->
        if (e == null) { Box(Modifier.padding(pad).fillMaxSize(), contentAlignment = Alignment.Center) { if (ev.error != null) Message(ev.error) else SkeletonList(2, 84.dp) }; return@Scaffold }
        Column(Modifier.padding(pad).fillMaxSize()) {
            ScrollableTabRow(selectedTabIndex = tab, edgePadding = 8.dp, containerColor = MaterialTheme.colorScheme.background) {
                TABS.forEachIndexed { i, t -> Tab(selected = tab == i, onClick = { tab = i }, text = { Text(t, maxLines = 1, softWrap = false) }) }
            }
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val rs = rounds.value.orEmpty()
                when (tab) {
                    0 -> ReadinessTab(staff, e, rs, onEdit, onPublic, reload = { ev.reload(); rounds.reload() }, onDuplicated = onOpenOther, onImpact = onImpact)
                    1 -> SignupsTab(staff, e)
                    2 -> AttendanceTab(api, staff, e, onScan)
                    3 -> RoundsTab(staff, rs, onRound, onQuiz)
                    4 -> JudgesTab(staff, e)
                    5 -> ResultsTab(api, e)
                    6 -> NewsTab(api, staff, e)
                    7 -> StatsTab(staff, e, rs)
                    8 -> CertificatesTab(api, staff, e)
                    else -> TeamTab(staff, e)
                }
            }
        }
    }
}

@Composable
private fun ReadinessTab(staff: StaffApi, e: EventSummary, rounds: List<RoundSummary>, onEdit: () -> Unit, onPublic: (String) -> Unit, reload: () -> Unit, onDuplicated: (String) -> Unit, onImpact: () -> Unit) {
    val checks = listOf(
        "One-line summary" to !e.summary.isNullOrBlank(),
        "Full description" to ((e.about?.trim()?.length ?: 0) >= 80),
        "Banner image" to !e.bannerUrl.isNullOrBlank(),
        "Start and end dates" to (e.startsAt != null && e.endsAt != null),
        "Registration window" to (e.registrationClosesAt != null),
        "Venue" to (e.mode == "online" || !e.venue.isNullOrBlank()),
        "Capacity" to (e.capacity != null),
        "Skills it builds" to e.skills.isNotEmpty(),
        "At least one round" to rounds.isNotEmpty(),
    )
    val done = checks.count { it.second }
    val run = rememberRunner()
    var confirm by remember { mutableStateOf<Triple<String, String, String>?>(null) }
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("$done of ${checks.size} ready", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            LinearProgressIndicator(progress = { done / checks.size.toFloat() }, Modifier.fillMaxWidth())
            checks.forEach { (label, ok) ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(if (ok) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked, null, Modifier.width(20.dp), tint = if (ok) MaterialTheme.colorScheme.primary else mutedColor())
                    Text(label, style = MaterialTheme.typography.bodyMedium, color = if (ok) MaterialTheme.colorScheme.onSurface else mutedColor())
                }
            }
            Row(Modifier.fillMaxWidth().clickable(onClick = onImpact).padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Impact report", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                    Text("After the event", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                }
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = mutedColor())
            }
            OutlinedButton(onClick = onEdit, modifier = Modifier.fillMaxWidth()) { Text("Edit event details") }
        }
    }
    Heading("Next step")
    val actions: List<Triple<String, String, String>> = when (e.status) {
        "draft" -> listOf(Triple("pending_approval", "Submit for approval", "Your college admin will review it before it goes live."))
        "pending_approval" -> listOf(Triple("draft", "Withdraw submission", "The event goes back to draft so you can keep editing."))
        "published" -> listOf(Triple("registration_closed", "Close registration", "No one else will be able to register."), Triple("in_progress", "Start event", "Registration closes and the event is marked in progress."))
        "registration_closed" -> listOf(Triple("published", "Reopen registration", "People will be able to register again."), Triple("in_progress", "Start event", "The event is marked in progress."))
        "in_progress" -> listOf(Triple("completed", "Mark completed", "The event moves to completed. You can then issue certificates."))
        "completed" -> listOf(Triple("archived", "Archive", "Archived events stay visible but can no longer be edited."))
        else -> emptyList()
    }
    if (actions.isEmpty()) Text("Nothing more to do for an archived event.", color = mutedColor())
    actions.forEachIndexed { i, a ->
        if (i == 0) Button(enabled = !run.busy, onClick = { confirm = a }, modifier = Modifier.fillMaxWidth()) { Text(a.second) }
        else OutlinedButton(enabled = !run.busy, onClick = { confirm = a }, modifier = Modifier.fillMaxWidth()) { Text(a.second) }
    }
    RunnerMessages(run)
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        OutlinedButton(onClick = { onPublic(e.id) }, modifier = Modifier.weight(1f)) { Text("View public page", maxLines = 1) }
        OutlinedButton(enabled = !run.busy, onClick = { run.run("Copied into a new draft.") { onDuplicated(staff.duplicate(e.id)) } }, modifier = Modifier.weight(1f)) { Text("Duplicate", maxLines = 1) }
    }
    confirm?.let { (to, label, body) -> Confirm(label, body, label, { confirm = null }) { run.run("Done.", after = reload) { staff.transition(e.id, to) } } }
}

private fun String.csv() = "\"" + replace("\"", "\"\"") + "\""

@Composable
private fun SignupsTab(staff: StaffApi, e: EventSummary) {
    val regs = load(e.id) { staff.registrations(e.id) }
    val run = rememberRunner()
    var filter by remember { mutableStateOf("all") }
    var query by remember { mutableStateOf("") }
    val context = LocalContext.current
    val all = regs.value
    if (all == null) { if (regs.error != null) Text(regs.error, color = MaterialTheme.colorScheme.error) else SkeletonList(2, 84.dp); return }
    val counts = all.groupingBy { it.status }.eachCount()
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("all", "pending", "approved", "waitlisted", "rejected").forEach { f ->
            FilterChip(selected = filter == f, onClick = { filter = f }, label = { Text("${f.replaceFirstChar { it.uppercase() }} ${if (f == "all") all.size else counts[f] ?: 0}") })
        }
    }
    Field("Search by name or team", query, { query = it })
    val shown = all.filter { (filter == "all" || it.status == filter) && (query.isBlank() || it.name.contains(query, true) || (it.team ?: "").contains(query, true)) }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        val pending = all.filter { it.status == "pending" }.map { it.id }
        Button(enabled = pending.isNotEmpty() && !run.busy, onClick = { run.run("Approved ${pending.size}.", after = regs.reload) { staff.setRegStatus(pending, "approved") } }, modifier = Modifier.weight(1f)) { Text("Approve all pending", maxLines = 1) }
        OutlinedButton(enabled = all.isNotEmpty(), onClick = {
            val text = buildString {
                appendLine("Name,Team,Status,Checked in,Registered")
                all.forEach { appendLine(listOf(it.name, it.team.orEmpty(), it.status, if (it.checkedInAt != null) "yes" else "no", it.createdAt.orEmpty()).joinToString(",") { c -> c.csv() }) }
            }
            val send = Intent(Intent.ACTION_SEND).setType("text/csv").putExtra(Intent.EXTRA_SUBJECT, "${e.title} registrations").putExtra(Intent.EXTRA_TEXT, text)
            runCatching { context.startActivity(Intent.createChooser(send, "Export CSV").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
        }, modifier = Modifier.weight(1f)) { Text("Export CSV", maxLines = 1) }
    }
    RunnerMessages(run)
    if (shown.isEmpty()) Text("No sign-ups here yet.", color = mutedColor())
    shown.forEach { r ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(r.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                        Text(listOfNotNull(r.team?.let { "Team $it" }, r.headline).joinToString(" · ").ifBlank { "Solo" }, style = MaterialTheme.typography.bodySmall, color = mutedColor(), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    StatusChip(r.status)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (r.status != "approved") TextButton(enabled = !run.busy, onClick = { run.run(after = regs.reload) { staff.setRegStatus(listOf(r.id), "approved") } }) { Text("Approve") }
                    if (r.status != "waitlisted") TextButton(enabled = !run.busy, onClick = { run.run(after = regs.reload) { staff.setRegStatus(listOf(r.id), "waitlisted") } }) { Text("Waitlist") }
                    if (r.status != "rejected") TextButton(enabled = !run.busy, onClick = { run.run(after = regs.reload) { staff.setRegStatus(listOf(r.id), "rejected") } }) { Text("Decline", color = MaterialTheme.colorScheme.error) }
                }
            }
        }
    }
}

@Composable
private fun AttendanceTab(api: OrinApi, staff: StaffApi, e: EventSummary, onScan: () -> Unit) {
    val regs = load(e.id) { staff.registrations(e.id) }
    val run = rememberRunner()
    val approved = regs.value?.filter { it.status == "approved" }
    if (approved == null) { if (regs.error != null) Text(regs.error, color = MaterialTheme.colorScheme.error) else SkeletonList(2, 84.dp); return }
    val inCount = approved.count { it.checkedInAt != null }
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("$inCount of ${approved.size} checked in", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            LinearProgressIndicator(progress = { if (approved.isEmpty()) 0f else inCount / approved.size.toFloat() }, Modifier.fillMaxWidth())
            Button(onClick = onScan, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.QrCodeScanner, null, Modifier.width(18.dp)); Text("Scan QR codes", Modifier.padding(start = 8.dp)) }
        }
    }
    RunnerMessages(run)
    approved.forEach { r ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(r.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Text(r.team?.let { "Team $it" } ?: "Solo", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                }
                if (r.checkedInAt != null) Chip("Checked in", SuccessBg, SuccessFg)
                else OutlinedButton(enabled = !run.busy, onClick = { run.run("${r.name} checked in.", after = regs.reload) { api.checkIn(r.id) } }) { Text("Check in") }
            }
        }
    }
}

@Composable
private fun RoundsTab(staff: StaffApi, rounds: List<RoundSummary>, onRound: (RoundSummary) -> Unit, onQuiz: (RoundSummary) -> Unit) {
    val counts = load(rounds.map { it.id }) { staff.submissionCounts(rounds.map { it.id }) }
    if (rounds.isEmpty()) { Text("No rounds yet. Add them from Edit event details.", color = mutedColor()); return }
    rounds.forEachIndexed { i, r ->
        OrinCard(Modifier.fillMaxWidth().clickable { onRound(r) }) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Round ${i + 1} · ${r.name}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text("${label(r.type)} · ${counts.value?.get(r.id) ?: 0} submissions", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                Text("${shortWhen(r.startsAt)} → ${shortWhen(r.endsAt)}", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                if (r.type == "quiz") TextButton(onClick = { onQuiz(r) }) { Text("Quiz questions") }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RoundScreen(staff: StaffApi, round: RoundSummary, onBack: () -> Unit, onQuiz: () -> Unit) {
    val entries = load(round.id) { staff.roundEntries(round.id) }
    val run = rememberRunner()
    val marks = remember { mutableStateOf(mapOf<String, String>()) }
    val list = entries.value
    LaunchedEffectSeed(list) { marks.value = list.orEmpty().associate { it.registrationId to it.outcome } }
    Scaffold(topBar = { TopAppBar(title = { Text(round.name, maxLines = 1) }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (round.type == "quiz") OutlinedButton(onClick = onQuiz, modifier = Modifier.fillMaxWidth()) { Text("Quiz questions") }
            when {
                list == null -> if (entries.error != null) Text(entries.error, color = MaterialTheme.colorScheme.error) else SkeletonList(2, 84.dp)
                list.isEmpty() -> Text("No submissions in this round yet.", color = mutedColor())
                else -> {
                    var topN by remember { mutableStateOf("3") }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Field("Advance the top", topN, { topN = it.filter(Char::isDigit).take(3) }, Modifier.weight(1f), number = true)
                        OutlinedButton(onClick = {
                            val n = topN.toIntOrNull() ?: 0
                            marks.value = list.mapIndexed { i, r -> r.registrationId to if (i < n) "advanced" else "eliminated" }.toMap()
                        }) { Text("Apply") }
                    }
                    list.forEach { r ->
                        val mark = marks.value[r.registrationId] ?: "pending"
                        OrinCard(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(r.name, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                    Text(r.score?.let { "%.1f".format(it) } ?: "Not scored", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                                }
                                r.content?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor(), maxLines = 2, overflow = TextOverflow.Ellipsis) }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    FilterChip(selected = mark == "advanced", onClick = { marks.value = marks.value + (r.registrationId to "advanced") }, label = { Text("Advance") })
                                    FilterChip(selected = mark == "eliminated", onClick = { marks.value = marks.value + (r.registrationId to "eliminated") }, label = { Text("Out") })
                                }
                            }
                        }
                    }
                    Button(enabled = !run.busy, onClick = {
                        val adv = marks.value.filterValues { it == "advanced" }.keys.toList()
                        val out = marks.value.filterValues { it == "eliminated" }.keys.toList()
                        run.run("Results published. Participants have been notified.", after = entries.reload) { staff.setOutcomes(round.id, adv, out) }
                    }, modifier = Modifier.fillMaxWidth()) { Text("Publish round results") }
                    RunnerMessages(run)
                }
            }
        }
    }
}

/** Runs [seed] once each time the loaded list first appears. */
@Composable
private fun <T> LaunchedEffectSeed(value: T?, seed: () -> Unit) {
    androidx.compose.runtime.LaunchedEffect(value) { if (value != null) seed() }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QuizEditor(staff: StaffApi, round: RoundSummary, onBack: () -> Unit) {
    val qs = load(round.id) { staff.quizQuestions(round.id) }
    val run = rememberRunner()
    var prompt by remember { mutableStateOf("") }
    var opts by remember { mutableStateOf(listOf("", "", "", "")) }
    var correct by remember { mutableStateOf(0) }
    var marks by remember { mutableStateOf("1") }
    Scaffold(topBar = { TopAppBar(title = { Text("Quiz questions") }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(round.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            qs.value?.forEachIndexed { i, q ->
                OrinCard(Modifier.fillMaxWidth()) {
                    Row(Modifier.padding(12.dp), verticalAlignment = Alignment.Top) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text("${i + 1}. ${q.prompt}", style = MaterialTheme.typography.titleSmall)
                            q.options.forEachIndexed { oi, o -> Text("${if (oi == q.correctIndex) "✓" else "•"} $o", style = MaterialTheme.typography.bodySmall, color = if (oi == q.correctIndex) MaterialTheme.colorScheme.primary else mutedColor()) }
                        }
                        IconButton(enabled = !run.busy, onClick = { run.run(after = qs.reload) { staff.deleteQuizQuestion(q.id) } }) { Icon(Icons.Default.Delete, "Delete question") }
                    }
                }
            }
            if (qs.value?.isEmpty() == true) Text("No questions yet. Participants can’t start an empty quiz.", color = mutedColor())
            Heading("Add a question")
            Field("Question", prompt, { prompt = it }, lines = 2)
            opts.forEachIndexed { i, o ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    androidx.compose.material3.RadioButton(selected = correct == i, onClick = { correct = i })
                    Field("Option ${i + 1}", o, { v -> opts = opts.toMutableList().also { it[i] = v } })
                }
            }
            Field("Marks", marks, { marks = it.filter(Char::isDigit).take(2) }, number = true)
            Button(enabled = !run.busy && prompt.isNotBlank() && opts.count { it.isNotBlank() } >= 2 && opts[correct].isNotBlank(), onClick = {
                val clean = opts.filter { it.isNotBlank() }
                val idx = clean.indexOf(opts[correct])
                run.run("Question added.", after = { prompt = ""; opts = listOf("", "", "", ""); correct = 0; qs.reload() }) {
                    staff.addQuizQuestion(round.id, (qs.value?.size ?: 0) + 1, prompt, clean, idx.coerceAtLeast(0), marks.toIntOrNull() ?: 1)
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("Add question") }
            RunnerMessages(run)
        }
    }
}

@Composable
private fun JudgesTab(staff: StaffApi, e: EventSummary) {
    val judges = load(e.id) { staff.judges(e.id) }
    val run = rememberRunner()
    var email by remember { mutableStateOf("") }
    Text("Evaluators score submissions without seeing who made them. Invite someone by the email on their Orin account.", style = MaterialTheme.typography.bodyMedium, color = mutedColor())
    Field("Evaluator email", email, { email = it })
    Button(enabled = email.contains("@") && !run.busy, onClick = { run.run("Invitation sent.", after = { email = ""; judges.reload() }) { staff.inviteJudge(e.id, email) } }, modifier = Modifier.fillMaxWidth()) { Text("Invite evaluator") }
    RunnerMessages(run)
    judges.value?.forEach { j ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { Text(j.name, style = MaterialTheme.typography.titleSmall); j.note?.let { StatusChip(it.lowercase()) } }
                TextButton(enabled = !run.busy, onClick = { run.run(after = judges.reload) { staff.removeJudge(e.id, j.userId) } }) { Text("Remove", color = MaterialTheme.colorScheme.error) }
            }
        }
    }
    if (judges.value?.isEmpty() == true) Text("No evaluators yet.", color = mutedColor())
}

@Composable
private fun ResultsTab(api: OrinApi, e: EventSummary) {
    val board = load(e.id) { api.leaderboard(e.id) }
    val rows = board.value
    if (rows == null) { if (board.error != null) Text(board.error, color = MaterialTheme.colorScheme.error) else SkeletonList(2, 84.dp); return }
    if (rows.isEmpty()) { Text("No scores yet. The leaderboard fills in as evaluators score submissions.", color = mutedColor()); return }
    rows.forEachIndexed { i, r ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("#${r.rank}", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                Text(r.label, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                Text("%.1f".format(r.total), style = MaterialTheme.typography.titleSmall)
            }
        }
    }
}

@Composable
private fun NewsTab(api: OrinApi, staff: StaffApi, e: EventSummary) {
    val news = load(e.id) { api.announcements(e.id) }
    val run = rememberRunner()
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    var urgent by remember { mutableStateOf(false) }
    Field("Headline", title, { title = it.take(160) })
    Field("Message", body, { body = it }, lines = 4)
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) { Text("Urgent broadcast", style = MaterialTheme.typography.titleSmall); Text("Also sends a push-style alert to every participant.", style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
        Switch(checked = urgent, onCheckedChange = { urgent = it })
    }
    Button(enabled = title.isNotBlank() && !run.busy, onClick = {
        run.run(after = { title = ""; body = ""; urgent = false; news.reload() }) { val n = staff.announce(e.id, title, body, urgent); run.note = "Posted and sent to $n ${if (n == 1) "participant" else "participants"}." }
    }, modifier = Modifier.fillMaxWidth()) { Text("Post announcement") }
    RunnerMessages(run)
    news.value?.forEach { n ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.Top) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(n.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    if (n.body.isNotBlank()) Text(n.body, style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    Text(shortWhen(n.createdAt), style = MaterialTheme.typography.labelSmall, color = mutedColor())
                }
                IconButton(enabled = !run.busy, onClick = { run.run(after = news.reload) { staff.deleteAnnouncement(n.id) } }) { Icon(Icons.Default.Delete, "Delete") }
            }
        }
    }
}

@Composable
private fun StatsTab(staff: StaffApi, e: EventSummary, rounds: List<RoundSummary>) {
    val regs = load(e.id) { staff.registrations(e.id) }
    val subs = load(rounds.map { it.id }) { staff.submissionCounts(rounds.map { it.id }) }
    val all = regs.value
    if (all == null) { if (regs.error != null) Text(regs.error, color = MaterialTheme.colorScheme.error) else SkeletonList(2, 84.dp); return }
    val by = all.groupingBy { it.status }.eachCount()
    val approved = by["approved"] ?: 0
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Stat("${all.size}", "Sign-ups", Modifier.weight(1f))
        Stat("$approved", "Approved", Modifier.weight(1f))
        Stat("${all.count { it.checkedInAt != null }}", "Checked in", Modifier.weight(1f))
    }
    e.capacity?.let { cap -> Text("Seats: $approved of $cap taken", style = MaterialTheme.typography.bodyMedium); LinearProgressIndicator(progress = { (approved / cap.toFloat()).coerceIn(0f, 1f) }, Modifier.fillMaxWidth()) }
    Heading("Sign-up funnel")
    listOf("pending", "approved", "waitlisted", "rejected").forEach { s ->
        val n = by[s] ?: 0
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(s.replaceFirstChar { it.uppercase() }, Modifier.width(96.dp), style = MaterialTheme.typography.bodyMedium)
            LinearProgressIndicator(progress = { if (all.isEmpty()) 0f else n / all.size.toFloat() }, Modifier.weight(1f))
            Text("$n", style = MaterialTheme.typography.labelLarge)
        }
    }
    if (rounds.isNotEmpty()) {
        Heading("Submissions per round")
        rounds.forEach { r ->
            val n = subs.value?.get(r.id) ?: 0
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(r.name, Modifier.width(120.dp), style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                LinearProgressIndicator(progress = { if (approved == 0) 0f else (n / approved.toFloat()).coerceIn(0f, 1f) }, Modifier.weight(1f))
                Text("$n", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
    ImpactSection(staff, e, rounds, all.size, approved, all.count { it.checkedInAt != null }, subs.value)
}

/** The after-event numbers in one place, with a button that shares them as text. */
@Composable
private fun ImpactSection(staff: StaffApi, e: EventSummary, rounds: List<RoundSummary>, signUps: Int, approved: Int, checkedIn: Int, subs: Map<String, Int>?) {
    val certs = load(e.id) { staff.rows("certificates", "select" to "id", "event_id" to "eq.${e.id}") }
    val paid = load(e.id) { staff.rows("registrations", "select" to "id", "event_id" to "eq.${e.id}", "payment_status" to "eq.paid") }
    val context = LocalContext.current
    Heading("Impact report")
    val certCount = certs.value?.size
    val paidCount = paid.value?.size
    if (certCount == null || paidCount == null || subs == null) {
        val err = certs.error ?: paid.error
        if (err != null) Text(err, color = MaterialTheme.colorScheme.error) else SkeletonList(2, 84.dp)
        return
    }
    val last = rounds.lastOrNull()?.let { subs[it.id] }
    val lines = impactReport(signUps, approved, checkedIn, last, certCount, paidCount, e.feeAmount)
    lines.forEach { l ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(l.label, style = MaterialTheme.typography.bodyMedium)
            Text(l.value, style = MaterialTheme.typography.labelLarge)
        }
    }
    OutlinedButton(
        onClick = {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, impactText(e.title, lines))
            context.startActivity(Intent.createChooser(send, "Share impact report"))
        },
        modifier = Modifier.fillMaxWidth(),
    ) { Text("Share this report") }
}

@Composable
private fun CertificatesTab(api: OrinApi, staff: StaffApi, e: EventSummary) {
    val certs = load(e.id) { staff.certificates(e.id) }
    val regs = load(e.id) { staff.registrations(e.id) }
    val board = load(e.id) { runCatching { api.leaderboard(e.id) }.getOrDefault(emptyList()) }
    val run = rememberRunner()
    var revoking by remember { mutableStateOf<OrgCert?>(null) }
    var reason by remember { mutableStateOf("") }
    val approved = regs.value?.filter { it.status == "approved" }.orEmpty()
    val issued = certs.value.orEmpty()
    val already = issued.filter { it.cert.kind == "participation" }.map { it.cert.userId }.toSet()
    val todo = approved.filter { it.userId !in already }
    val completed = e.status == "completed" || e.status == "archived"
    if (!completed) Text("Certificates open once the event is marked completed.", color = mutedColor(), style = MaterialTheme.typography.bodyMedium)
    Button(enabled = completed && todo.isNotEmpty() && !run.busy, onClick = {
        run.run("Issued ${todo.size}.", after = certs.reload) { staff.issue(e.id, todo.map { Triple(it.userId, "participation", "Participation · ${e.title}") }) }
    }, modifier = Modifier.fillMaxWidth()) { Text("Issue to ${todo.size} approved participants") }
    val top = board.value.orEmpty().take(3)
    if (top.isNotEmpty()) {
        Heading("Winner awards")
        val names = listOf("Winner", "Runner-up", "Second runner-up")
        top.forEachIndexed { i, r ->
            // The leaderboard entrant is a team id for teams and a registration id for solo entries.
            val members = approved.filter { it.teamId == r.entrant || it.id == r.entrant }
            OutlinedButton(enabled = completed && members.isNotEmpty() && !run.busy, onClick = {
                run.run("Award issued.", after = certs.reload) { staff.issue(e.id, members.map { Triple(it.userId, "winner", "${names[i]} · ${e.title}") }) }
            }, modifier = Modifier.fillMaxWidth()) { Text("${names[i]}: ${r.label}") }
        }
    }
    RunnerMessages(run)
    Heading("Issued (${issued.size})")
    issued.forEach { c ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(c.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Text("${label(c.cert.kind)} · ${c.cert.code}", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                }
                TextButton(onClick = { revoking = c }) { Text("Revoke", color = MaterialTheme.colorScheme.error) }
            }
        }
    }
    revoking?.let { c ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { revoking = null },
            title = { Text("Revoke this certificate?") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { Text("${c.name} will be told. Anyone verifying the code will see it was revoked."); Field("Reason", reason, { reason = it }) } },
            confirmButton = { Button(enabled = reason.trim().length >= 3, onClick = { val id = c.cert.id; val why = reason; revoking = null; reason = ""; run.run("Revoked.", after = certs.reload) { staff.revoke(id, why) } }) { Text("Revoke") } },
            dismissButton = { TextButton(onClick = { revoking = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun TeamTab(staff: StaffApi, e: EventSummary) {
    val team = load(e.id) { staff.coOrganizers(e.id) }
    val run = rememberRunner()
    var email by remember { mutableStateOf("") }
    Text("Co-organizers can edit the event, review sign-ups and post news. Add someone by the email on their Orin account.", style = MaterialTheme.typography.bodyMedium, color = mutedColor())
    Field("Co-organizer email", email, { email = it })
    Button(enabled = email.contains("@") && !run.busy, onClick = { run.run("Added.", after = { email = ""; team.reload() }) { staff.addCoOrganizer(e.id, email) } }, modifier = Modifier.fillMaxWidth()) { Text("Add co-organizer") }
    RunnerMessages(run)
    team.value?.forEach { p ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { Text(p.name, style = MaterialTheme.typography.titleSmall); Text(p.note.orEmpty(), style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                if (p.note != "Owner") TextButton(enabled = !run.busy, onClick = { run.run(after = team.reload) { staff.removeCoOrganizer(e.id, p.userId) } }) { Text("Remove", color = MaterialTheme.colorScheme.error) }
            }
        }
    }
}
