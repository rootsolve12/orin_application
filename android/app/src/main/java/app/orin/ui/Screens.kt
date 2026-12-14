package app.orin.ui

import android.graphics.Bitmap
import android.graphics.Color as AColor
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.filled.Check
import app.orin.data.cleanLink
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Inbox
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.filled.CompareArrows
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Route
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.PersonSearch
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.Sensors
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Gavel
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.NotificationsNone
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.material.icons.filled.WorkspacePremium
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.orin.data.countLastWeek
import app.orin.data.AccountRow
import app.orin.data.ApiException
import app.orin.data.PlatformStatus
import androidx.activity.compose.rememberLauncherForActivityResult
import app.orin.data.AnnouncementRow
import app.orin.data.AppNotification
import app.orin.data.CheckInResult
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import app.orin.data.CertificateRow
import app.orin.data.PassportSkill
import app.orin.data.EventSummary
import app.orin.data.RoundSummary
import app.orin.data.SubmissionRow
import app.orin.data.MyRegistration
import app.orin.data.OrinApi
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import kotlinx.coroutines.launch
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

internal fun friendly(e: Throwable) = (e as? ApiException)?.message ?: "Something went wrong. Try again."

internal fun feeText(e: EventSummary): String {
    val fee = e.feeAmount ?: 0.0
    if (fee <= 0.0) return "Free"
    val symbol = if ((e.feeCurrency ?: "INR") == "INR") "₹" else (e.feeCurrency ?: "") + " "
    val shown = if (fee % 1.0 == 0.0) fee.toLong().toString() else String.format(java.util.Locale.US, "%.2f", fee)
    return symbol + shown
}

internal fun whenText(iso: String?): String = iso?.let {
    runCatching {
        OffsetDateTime.parse(it).atZoneSameInstant(java.time.ZoneId.systemDefault())
            .format(DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT).withLocale(Locale.getDefault()))
    }.getOrDefault(it)
} ?: "Date to be announced"

internal fun label(s: String) = s.replace('_', ' ').replaceFirstChar { it.uppercase() }

private data class Dest(val id: Int, val label: String, val icon: ImageVector)

@Composable
fun HomeScreen(api: OrinApi, onEvent: (String) -> Unit, onTicket: (String, String) -> Unit, onWorkspace: (String, String, String) -> Unit, onTeam: (String, String) -> Unit, onJudge: (String, String) -> Unit, onProfile: () -> Unit, onStaff: (String) -> Unit, onSignOut: () -> Unit) {
    // Saved across navigation, so coming back from an event, team or admin screen lands where you left.
    var tab by rememberSaveable { mutableIntStateOf(TAB_HOME) }
    var organizer by remember { mutableStateOf(false) }
    var judge by remember { mutableStateOf(false) }
    var collegeAdmin by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf(PlatformStatus()) }
    var account by remember { mutableStateOf<AccountRow?>(null) }
    var recheck by remember { mutableIntStateOf(0) }
    LaunchedEffect(recheck) {
        status = runCatching { api.platformStatus() }.getOrDefault(PlatformStatus())
        account = runCatching { api.account() }.getOrNull()
        organizer = runCatching { api.isOrganizer() }.getOrDefault(false)
        collegeAdmin = runCatching { api.isCollegeAdmin() }.getOrDefault(false)
        judge = runCatching { api.judging().isNotEmpty() }.getOrDefault(false)
    }
    // Bottom bar, as in the design sheets: Home, Find, My events, Profile, Inbox. Each of the middle three
    // holds inner tabs, so almost everything is two taps away.
    val primary = listOf(
        Dest(TAB_HOME, "Home", Icons.Default.Home),
        Dest(TAB_EXPLORE, "Find", Icons.Default.Explore),
        Dest(TAB_TICKETS, "My events", Icons.Default.CalendarMonth),
        Dest(TAB_MORE, "Profile", Icons.Default.Person),
        Dest(TAB_ALERTS, "Inbox", Icons.Default.Inbox),
    )
    var findInner by rememberSaveable { mutableIntStateOf(0) }
    var eventsInner by rememberSaveable { mutableIntStateOf(0) }
    var profileInner by rememberSaveable { mutableIntStateOf(0) }
    // Where you came from, so Back retraces your steps (Inbox, then Settings, then Back returns to Inbox).
    var trail by rememberSaveable { mutableStateOf("") }
    var lastTab by rememberSaveable { mutableIntStateOf(tab) }
    var popping by remember { mutableStateOf(false) }
    LaunchedEffect(tab) {
        if (popping) popping = false
        else if (tab != lastTab) {
            val steps = trail.split(',').filter { it.isNotBlank() }.map { it.toInt() }
            // Going back to a tab already on the trail drops everything after it instead of looping.
            val cut = steps.lastIndexOf(tab)
            val next = if (cut >= 0) steps.take(cut) else (steps + lastTab).takeLast(12)
            trail = next.joinToString(",")
        }
        lastTab = tab
    }
    // Older entry points (Home shortcuts) name a screen; this sends them to the tab and inner tab that now hold it.
    fun go(id: Int) {
        when (id) {
            TAB_JOURNEY -> { eventsInner = 0; tab = TAB_TICKETS }
            TAB_CALENDAR -> { eventsInner = 1; tab = TAB_TICKETS }
            TAB_SAVED -> { eventsInner = 2; tab = TAB_TICKETS }
            TAB_WALLET -> { profileInner = 1; tab = TAB_MORE }
            TAB_ACHIEVEMENTS -> { profileInner = 2; tab = TAB_MORE }
            TAB_PORTFOLIO -> { profileInner = 3; tab = TAB_MORE }
            TAB_PEOPLE -> { findInner = 1; tab = TAB_EXPLORE }
            TAB_CONNECT -> { findInner = 2; tab = TAB_EXPLORE }
            TAB_STAFF_ORG -> onStaff("organizer")
            TAB_STAFF_COLLEGE -> onStaff("college")
            TAB_STAFF_ADMIN -> onStaff("admin")
            else -> tab = id
        }
    }
    val profileList = buildList {
        val role = buildList {
            if (organizer) add(MoreItem(TAB_STAFF_ORG, Icons.Default.Business, "Organizer tools", "Create events and run them"))
            if (account?.role == "college_admin" || account?.role == "super_admin") add(MoreItem(TAB_STAFF_COLLEGE, Icons.Default.School, "College admin", "Approvals, organizers and students"))
            if (account?.role == "super_admin") add(MoreItem(TAB_STAFF_ADMIN, Icons.Default.VerifiedUser, "Platform admin", "Colleges, reports and controls"))
            if (organizer) add(MoreItem(TAB_SCAN, Icons.Default.QrCodeScanner, "Scan check-in", "Check people in at your event"))
            if (judge) add(MoreItem(TAB_JUDGE, Icons.Default.Gavel, "Evaluator desk", "Events you are judging"))
            if (collegeAdmin) add(MoreItem(TAB_APPROVE, Icons.Default.VerifiedUser, "College approvals", "Events and organizers waiting for you"))
        }
        if (role.isNotEmpty()) add(MoreSection("Your role", role))
        val grow = buildList {
            if (account?.role == "student") add(MoreItem(TAB_ORGANIZER, Icons.Default.Business, "Become an organizer", "Host events for your club"))
            if (account?.role == "student" || account?.role == "organizer") add(MoreItem(TAB_COLLEGE, Icons.Default.School, "Represent your college", "Ask to manage your college"))
        }
        add(MoreSection("Tools", listOf(
            MoreItem(TAB_LIVE, Icons.Default.Sensors, "Live now", "Events happening this minute"),
            MoreItem(TAB_COMPARE, Icons.Default.CompareArrows, "Compare events", "Put saved events side by side"),
            MoreItem(TAB_SETTINGS, Icons.Default.Settings, "Settings", "Appearance, notifications, privacy and data"),
            MoreItem(TAB_HELP, Icons.AutoMirrored.Filled.HelpOutline, "Help & support", "Ask a question or report a problem"),
        )))
        if (grow.isNotEmpty()) add(MoreSection("Grow", grow))
    }
    // Back goes up one level: a screen opened from Profile returns to Profile, anything else returns Home.
    val fromProfile = setOf(TAB_LIVE, TAB_SCAN, TAB_JUDGE, TAB_APPROVE, TAB_SETTINGS, TAB_COMPARE, TAB_ORGANIZER, TAB_COLLEGE, TAB_HELP)
    androidx.activity.compose.BackHandler(enabled = tab != TAB_HOME) {
        val steps = trail.split(',').filter { it.isNotBlank() }.map { it.toInt() }
        popping = true
        if (steps.isNotEmpty()) { tab = steps.last(); trail = steps.dropLast(1).joinToString(",") }
        else tab = if (tab in fromProfile) TAB_MORE else TAB_HOME
    }
    val suspendedReason = account?.takeIf { it.suspendedAt != null }
    if (suspendedReason != null) {
        Blocked(Icons.Default.Person, "Your account is suspended", "You can’t use Orin right now." + (suspendedReason.suspendedReason?.let { " Reason given: $it" } ?: "") + " If you think this is a mistake, contact your college admin.", null, onSignOut)
        return
    }
    if (status.maintenance && account?.role != "super_admin") {
        Blocked(Icons.Default.Schedule, "Orin is down for maintenance", status.message?.takeIf { it.isNotBlank() } ?: "We’ll be back soon. Your data is safe.", "Check again" to { recheck++ }, onSignOut)
        return
    }
    // The bar steps aside while the keyboard is up, so typing never squeezes the screen.
    val keyboardUp = rememberKeyboardUp()
    Scaffold(
        bottomBar = {
            if (!keyboardUp) NavigationBar {
                primary.forEach { d ->
                    NavigationBarItem(
                        selected = tab == d.id || (d.id == TAB_MORE && tab in fromProfile),
                        onClick = { tab = d.id },
                        icon = { Icon(d.icon, null) },
                        label = { Text(d.label, maxLines = 1, softWrap = false, fontSize = 11.sp) },
                    )
                }
            }
        },
    ) { pad ->
        Column(Modifier.padding(pad).fillMaxSize()) {
            when (tab) {
                TAB_HOME -> HomeTab(api, onEvent, onWorkspace, onTab = { go(it) }, onProfile = onProfile, onTicket = onTicket)
                TAB_EXPLORE -> FindHub(api, status.flags.circles, findInner, { findInner = it }, onEvent)
                TAB_TICKETS -> MyEventsHub(api, eventsInner, { eventsInner = it }, onEvent, onWorkspace, onTicket, onTeam, onFind = { findInner = 0; tab = TAB_EXPLORE })
                TAB_ALERTS -> AlertsTab(api, onSettings = { tab = TAB_SETTINGS })
                TAB_MORE -> ProfileHub(api, profileList, profileInner, { profileInner = it }, onOpen = { go(it) }, onEditProfile = onProfile, onSignOut = onSignOut)
                TAB_SCAN -> ScanTab(api)
                TAB_JUDGE -> JudgeTab(api, onJudge)
                TAB_APPROVE -> ApprovalsTab(api)
                TAB_SETTINGS -> SettingsTab(api, onSignOut, onLegal = { onStaff("legal") })
                TAB_COMPARE -> CompareTab(api, onEvent)
                TAB_LIVE -> LiveNowScreen(api, onEvent, onTicket, onWorkspace, onFind = { findInner = 0; tab = TAB_EXPLORE })
                TAB_ORGANIZER -> BecomeOrganizerScreen(api, onRepresent = { tab = TAB_COLLEGE })
                TAB_COLLEGE -> RepresentCollegeScreen(api)
                TAB_HELP -> Column(Modifier.fillMaxSize()) { ScreenHeader("Help & support"); HelpSection(api) }
                else -> go(TAB_HOME)
            }
        }
    }
}

@Composable
private fun Blocked(icon: ImageVector, title: String, body: String, check: Pair<String, () -> Unit>?, onSignOut: () -> Unit) {
    // Maintenance offers "Check again" first; a suspended account only has Sign out.
    StateCard(icon, title, body, primary = check ?: ("Sign out" to onSignOut), secondary = if (check != null) "Sign out" to onSignOut else null)
}

@Composable
internal fun Loading() = SkeletonList(4, 120.dp)

@Composable
internal fun Message(text: String) = Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
    Text(text, style = MaterialTheme.typography.bodyLarge)
}

@Composable
internal fun EventListCard(e: EventSummary, onClick: () -> Unit) {
    val ended = isPast(e.endsAt ?: e.startsAt)
    Card(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
    ) {
        Banner(e.bannerUrl, Modifier.fillMaxWidth().height(132.dp))
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                e.category?.let { Chip(it, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer) }
                if (feeText(e) == "Free") Chip("Free", SuccessBg, SuccessFg) else Chip(feeText(e), WarningBg, WarningFg)
                if (ended) Chip("Ended", NeutralBg, NeutralFg)
            }
            Text(e.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            IconText(Icons.Default.CalendarMonth, shortWhen(e.startsAt))
            e.summary?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), maxLines = 2, overflow = TextOverflow.Ellipsis) }
            IconText(
                if (e.mode == "online") Icons.Default.Videocam else Icons.Default.Place,
                listOfNotNull(label(e.mode), e.venue).joinToString(" · "),
            )
        }
    }
}

internal fun qrBitmap(content: String, size: Int = 640): Bitmap {
    val matrix = QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, size, size)
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.RGB_565)
    for (x in 0 until size) for (y in 0 until size) bmp.setPixel(x, y, if (matrix[x, y]) AColor.BLACK else AColor.WHITE)
    return bmp
}

@Composable
internal fun TeamRegistration(busy: Boolean, onNew: (String) -> Unit, onJoin: (String) -> Unit) {
    var name by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    Column(Modifier.padding(top = 20.dp)) {
        Text("This is a team event", style = MaterialTheme.typography.titleSmall)
        OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("New team name") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        Button(enabled = !busy && name.isNotBlank(), onClick = { onNew(name) }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) { Text("Create team and register") }
        OutlinedTextField(value = code, onValueChange = { code = it }, label = { Text("Or enter a join code") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 16.dp))
        Button(enabled = !busy && code.isNotBlank(), onClick = { onJoin(code) }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) { Text("Join team") }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WorkspaceScreen(api: OrinApi, eventId: String, registrationId: String, title: String, onQuiz: (String, String) -> Unit, onBack: () -> Unit) {
    var rounds by remember { mutableStateOf<List<RoundSummary>?>(null) }
    var subs by remember { mutableStateOf<List<SubmissionRow>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var version by remember { mutableIntStateOf(0) }
    var news by remember { mutableStateOf<List<AnnouncementRow>>(emptyList()) }
    LaunchedEffect(version) {
        try {
            rounds = api.rounds(eventId)
            subs = api.submissions(registrationId)
            news = api.announcements(eventId)
        } catch (e: Exception) { error = friendly(e) }
    }
    Scaffold(topBar = { TopAppBar(title = { Text(title, maxLines = 1) }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        val list = rounds
        when {
            error != null && list == null -> Column(Modifier.padding(pad)) { Message(error!!) }
            list == null -> Column(Modifier.padding(pad)) { Loading() }
            list.isEmpty() -> Column(Modifier.padding(pad)) { Message("The organizer hasn’t set up rounds yet.") }
            else -> LazyColumn(Modifier.padding(pad), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                item { RoundStepper(list, subs) }
                if (news.isNotEmpty()) {
                    item { Text("Announcements", style = MaterialTheme.typography.titleMedium) }
                    items(news.take(3), key = { "n" + it.id }) { a ->
                        OrinCard(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp)) {
                                Text(a.title, style = MaterialTheme.typography.titleSmall)
                                Text(a.body, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 2.dp))
                            }
                        }
                    }
                    item { Text("Rounds", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 8.dp)) }
                }
                items(list, key = { it.id }) { r ->
                    RoundCard(api, registrationId, r, subs.firstOrNull { it.roundId == r.id }, onQuiz) { version++ }
                }
            }
        }
    }
}

/** Registered, then one step per round: a tick once you have submitted, a number until then. */
@Composable
private fun RoundStepper(rounds: List<RoundSummary>, subs: List<SubmissionRow>) {
    val steps = listOf("Registered" to true) + rounds.map { r -> r.name to (r.type != "quiz" && subs.any { it.roundId == r.id } || r.type == "quiz" && subs.any { it.roundId == r.id }) }
    OrinCard(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
            steps.forEachIndexed { i, (name, done) ->
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(1f)) {
                    Box(
                        Modifier.size(34.dp).background(if (done) MaterialTheme.colorScheme.primary else Color.Transparent, CircleShape)
                            .border(2.dp, MaterialTheme.colorScheme.primary, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        if (done) Icon(Icons.Default.Check, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onPrimary)
                        else Text("${i}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                    }
                    Text(name, style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
                }
            }
        }
    }
}

@Composable
private fun RoundCard(api: OrinApi, registrationId: String, round: RoundSummary, existing: SubmissionRow?, onQuiz: (String, String) -> Unit, onSaved: () -> Unit) {
    var text by remember(existing?.id) { mutableStateOf(existing?.content.orEmpty()) }
    var link by remember(existing?.id) { mutableStateOf(existing?.links?.firstOrNull().orEmpty()) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp)) {
            Text("${round.name} · ${label(round.type)}", style = MaterialTheme.typography.titleMedium)
            Text("Due ${whenText(round.endsAt)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
            round.instructions?.let { Text(it, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp)) }
            if (round.type == "quiz") {
                Button(onClick = { onQuiz(round.id, round.name) }, modifier = Modifier.padding(top = 12.dp)) { Text("Open quiz round") }
                return@Column
            }
            OutlinedTextField(value = text, onValueChange = { text = it }, label = { Text("Your submission") }, placeholder = { Text("Describe what you are submitting") }, minLines = 3, modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
            OutlinedTextField(value = link, onValueChange = { link = it }, label = { Text("Link (repo, demo, slides)") }, placeholder = { Text("https://") }, singleLine = true, isError = cleanLink(link) == null, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
            message?.let { Text(it, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp)) }
            existing?.files?.forEach { f -> Text("Attached: ${f.name}", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp)) }
            val context = androidx.compose.ui.platform.LocalContext.current
            val picker = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.OpenDocument()) { uri ->
                if (uri != null) {
                    busy = true; message = "Uploading…"
                    scope.launch {
                        try {
                            val resolver = context.contentResolver
                            val name = resolver.query(uri, null, null, null, null)?.use { c ->
                                val col = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
                                if (col >= 0 && c.moveToFirst()) c.getString(col) else null
                            } ?: "file"
                            val mime = resolver.getType(uri) ?: "application/octet-stream"
                            val bytes = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { resolver.openInputStream(uri)?.use { it.readBytes() } }
                                ?: throw ApiException("Could not read that file.")
                            api.attachSubmissionFile(registrationId, round.id, existing, name, mime, bytes)
                            message = "File attached"; onSaved()
                        } catch (e: Exception) { message = friendly(e) }
                        busy = false
                    }
                }
            }
            androidx.compose.material3.OutlinedButton(enabled = !busy, onClick = { picker.launch(arrayOf("*/*")) }, modifier = Modifier.padding(top = 8.dp)) { Text("Attach a file (max 25 MB)") }
            Button(
                enabled = !busy && text.isNotBlank() && cleanLink(link) != null,
                onClick = {
                    busy = true; message = null
                    scope.launch {
                        try { api.saveSubmission(registrationId, round.id, existing?.id, text, link); message = "Saved"; onSaved() } catch (e: Exception) { message = friendly(e) }
                        busy = false
                    }
                },
                modifier = Modifier.padding(top = 8.dp),
            ) { Text(if (existing == null) "Submit" else "Update") }
        }
    }
}

@Composable
internal fun ScanTab(api: OrinApi) {
    var result by remember { mutableStateOf<CheckInResult?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var manual by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    fun submit(raw: String) {
        // Same payload as the web scanner: orin:checkin:<registration id>
        val id = raw.trim().removePrefix("orin:checkin:")
        if (!Regex("^[0-9a-fA-F-]{36}$").matches(id)) { error = "That isn’t an Orin pass."; result = null; return }
        busy = true; error = null
        scope.launch {
            try { result = api.checkIn(id) } catch (e: Exception) { error = friendly(e); result = null }
            busy = false
        }
    }

    val scanner = rememberLauncherForActivityResult(ScanContract()) { r -> r.contents?.let { submit(it) } }

    Column(Modifier.fillMaxSize().padding(20.dp).verticalScroll(rememberScrollState())) {
        Text("Check-in", style = MaterialTheme.typography.headlineSmall)
        Text("Scan a participant’s pass at the door.", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp))
        Button(
            enabled = !busy,
            onClick = { scanner.launch(ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE).setPrompt("Point at the participant’s QR").setBeepEnabled(false).setOrientationLocked(false)) },
            modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
        ) { Text(if (busy) "Checking…" else "Scan QR code") }
        OutlinedTextField(value = manual, onValueChange = { manual = it }, label = { Text("Or paste a pass code") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 16.dp))
        TextButton(enabled = !busy && manual.isNotBlank(), onClick = { submit(manual) }) { Text("Check in") }
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 12.dp)) }
        result?.let { r ->
            OrinCard(Modifier.fillMaxWidth().padding(top = 16.dp)) {
                Column(Modifier.padding(16.dp)) {
                    Text(if (r.already) "Already checked in" else "Checked in", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
                    Text(r.fullName ?: "Participant", style = MaterialTheme.typography.bodyLarge, modifier = Modifier.padding(top = 4.dp))
                    r.teamName?.let { Text("Team: $it", style = MaterialTheme.typography.bodySmall) }
                }
            }
        }
    }
}
