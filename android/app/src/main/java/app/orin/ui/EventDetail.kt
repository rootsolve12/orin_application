package app.orin.ui

import android.content.Intent
import android.net.Uri
import android.provider.CalendarContract
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.orin.data.AnnouncementRow
import app.orin.data.EventSummary
import app.orin.data.ApiException
import app.orin.data.MyRegistration
import app.orin.data.OrinApi
import app.orin.data.RoundSummary
import kotlinx.coroutines.launch
import java.time.OffsetDateTime

/** Carries the card-payment result from the activity back to the screen that asked for it. */
object PaymentBridge { var onResult: ((Boolean, String?) -> Unit)? = null }

private tailrec fun android.content.Context.findActivity(): android.app.Activity? = when (this) {
    is android.app.Activity -> this
    is android.content.ContextWrapper -> baseContext.findActivity()
    else -> null
}

private const val WEB = "https://orin.orinapp.workers.dev"

private fun millis(iso: String?): Long? = iso?.let { runCatching { OffsetDateTime.parse(it).toInstant().toEpochMilli() }.getOrNull() }

private fun openUrl(context: android.content.Context, url: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

private fun addToCalendar(context: android.content.Context, e: EventSummary) {
    val begin = millis(e.startsAt) ?: return
    val intent = Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI)
        .putExtra(CalendarContract.Events.TITLE, e.title)
        .putExtra(CalendarContract.Events.EVENT_LOCATION, e.venue ?: "")
        .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, begin)
        .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, millis(e.endsAt) ?: (begin + 3_600_000L))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { context.startActivity(intent) }
}

private fun shareEvent(context: android.content.Context, e: EventSummary) {
    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "${e.title} on Orin\n$WEB/events/${e.id}")
    runCatching { context.startActivity(Intent.createChooser(send, "Share event").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EventDetailScreen(api: OrinApi, id: String, onBack: () -> Unit, onOrganizer: (String) -> Unit = {}) {
    var event by remember { mutableStateOf<EventSummary?>(null) }
    var loaded by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var registered by remember { mutableStateOf(false) }
    var myReg by remember { mutableStateOf<MyRegistration?>(null) }
    var watching by remember { mutableStateOf(false) }
    var rounds by remember { mutableStateOf<List<RoundSummary>>(emptyList()) }
    var news by remember { mutableStateOf<List<AnnouncementRow>>(emptyList()) }
    var tab by remember { mutableStateOf(0) }
    var showRegister by remember { mutableStateOf(false) }
    var showReport by remember { mutableStateOf(false) }
    var confirmWithdraw by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    LaunchedEffect(id) {
        runCatching { api.trackView(id) }
        runCatching { watching = id in api.watchlistIds() }
        try {
            event = api.event(id)
            rounds = api.rounds(id)
            myReg = api.myRegistrations().firstOrNull { it.eventId == id }
            registered = myReg != null
            news = runCatching { api.announcements(id) }.getOrDefault(emptyList())
        } catch (e: Exception) { error = friendly(e) }
        loaded = true
    }
    val e = event
    suspend fun refreshReg() {
        myReg = runCatching { api.myRegistrations().firstOrNull { it.eventId == id } }.getOrNull() ?: myReg
        registered = myReg != null
    }
    fun pay(regId: String) {
        busy = true; error = null
        scope.launch {
            try {
                val order = api.createPayment(regId)
                val act = context.findActivity() ?: throw ApiException("The payment window can’t open here.")
                PaymentBridge.onResult = { ok, msg ->
                    busy = false
                    if (ok) {
                        status = "Checking your payment. This can take a few seconds."
                        scope.launch { repeat(3) { kotlinx.coroutines.delay(4000); refreshReg() } }
                    } else error = msg
                }
                val opts = org.json.JSONObject().put("name", order.name).put("description", order.description).put("order_id", order.orderId).put("currency", order.currency).put("amount", order.amount)
                com.razorpay.Checkout().also { it.setKeyID(order.key) }.open(act, opts)
            } catch (x: Exception) { error = friendly(x); busy = false }
        }
    }
    // After signing up for a paid event the payment window opens straight away.
    fun afterRegister(note: String) {
        scope.launch {
            refreshReg()
            val due = myReg?.takeIf { it.paymentStatus == "awaiting" }
            if (due != null) pay(due.id) else status = note
        }
    }
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Event") },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } },
                actions = {
                    if (e != null) IconButton(onClick = { shareEvent(context, e) }) { Icon(Icons.Default.Share, "Share event") }
                    IconButton(onClick = {
                        val next = !watching
                        watching = next
                        scope.launch {
                            try { api.setWatching(id, next) } catch (x: Exception) {
                                watching = !next
                                android.widget.Toast.makeText(context, friendly(x), android.widget.Toast.LENGTH_LONG).show()
                            }
                        }
                    }) {
                        Icon(if (watching) Icons.Default.Bookmark else Icons.Default.BookmarkBorder, if (watching) "Remove from saved" else "Save event", tint = if (watching) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background),
            )
        },
        bottomBar = {
            if (e != null) Surface(tonalElevation = 3.dp, color = MaterialTheme.colorScheme.surface) {
                Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp)) {
                    error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 6.dp)) }
                    status?.let { Text(it, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 6.dp)) }
                    val paid = (e.feeAmount ?: 0.0) > 0.0
                    when {
                        registered && myReg?.paymentStatus == "awaiting" -> Column {
                            Text("Your place is held. Pay ${feeText(e)} to confirm it.", style = MaterialTheme.typography.bodySmall, color = mutedColor(), modifier = Modifier.padding(bottom = 6.dp))
                            Button(enabled = !busy, onClick = { myReg?.let { pay(it.id) } }, modifier = Modifier.fillMaxWidth()) { Text(if (busy) "Opening payment…" else "Pay ${feeText(e)}") }
                        }
                        registered -> OutlinedButton(onClick = {}, enabled = false, modifier = Modifier.fillMaxWidth()) { Text(if (myReg?.paymentStatus == "paid") "You’re registered · paid" else "You’re registered · see My events") }
                        e.status != "published" -> OutlinedButton(onClick = {}, enabled = false, modifier = Modifier.fillMaxWidth()) { Text("Registration closed") }
                        e.teamMax > 1 -> Button(onClick = { showRegister = true }, modifier = Modifier.fillMaxWidth()) { Text(if (paid) "Register with a team · ${feeText(e)}" else "Register with a team") }
                        else -> Button(
                            enabled = !busy,
                            onClick = {
                                busy = true; error = null
                                scope.launch {
                                    try { api.registerSolo(e.id); busy = false; afterRegister("You’re registered. Watch for approval.") } catch (x: Exception) { error = friendly(x); busy = false }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        ) { Text(if (busy) "Registering…" else if (paid) "Register and pay ${feeText(e)}" else "Register") }
                    }
                }
            }
        },
    ) { pad ->
        when {
            !loaded -> Box(Modifier.padding(pad).fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            e == null -> Box(Modifier.padding(pad).fillMaxSize()) { Message(error ?: "This event isn’t available.") }
            else -> Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Hero(e)
                Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    InfoTable(e)
                    news.firstOrNull()?.let { n ->
                        OrinCard(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("LATEST UPDATE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                                Text(n.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                n.body?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), maxLines = 3, overflow = TextOverflow.Ellipsis) }
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedButton(onClick = { addToCalendar(context, e) }, enabled = e.startsAt != null, modifier = Modifier.weight(1f)) {
                            Icon(Icons.Default.CalendarMonth, null, Modifier.width(18.dp)); Text("Calendar", Modifier.padding(start = 6.dp), maxLines = 1)
                        }
                        OutlinedButton(onClick = { e.createdBy?.let(onOrganizer) }, enabled = e.createdBy != null, modifier = Modifier.weight(1f)) { Text("Organizer") }
                    }
                    ScrollableTabRow(selectedTabIndex = tab, edgePadding = 0.dp, containerColor = MaterialTheme.colorScheme.background) {
                        listOf("Rounds", "Overview", "Tracks", "Rewards").forEachIndexed { i, t -> Tab(selected = tab == i, onClick = { tab = i }, text = { Text(t, maxLines = 1, softWrap = false) }) }
                    }
                    when (tab) {
                        0 -> RoundsTab(rounds)
                        1 -> OverviewTab(e)
                        2 -> TracksTab(e)
                        else -> RewardsTab(e)
                    }
                    if (registered) TextButton(enabled = !busy, onClick = { confirmWithdraw = true }, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Withdraw from this event", color = MaterialTheme.colorScheme.error) }
                    TextButton(onClick = { showReport = true }, modifier = Modifier.align(Alignment.CenterHorizontally)) {
                        Icon(Icons.Default.Flag, null, Modifier.width(16.dp)); Text("Report this event", Modifier.padding(start = 6.dp))
                    }
                }
            }
        }
    }
    if (showRegister && e != null) {
        ModalBottomSheet(onDismissRequest = { showRegister = false }) {
            Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 24.dp)) {
                Text("Register for ${e.title}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text("Teams of ${e.teamMin} to ${e.teamMax}. Create a team, or join one with a code from a teammate.", style = MaterialTheme.typography.bodyMedium, color = mutedColor(), modifier = Modifier.padding(top = 4.dp))
                TeamRegistration(
                    busy = busy,
                    onNew = { name ->
                        busy = true; error = null
                        scope.launch {
                            try { api.registerNewTeam(e.id, name); registered = true; showRegister = false; afterRegister("Team created. Your join code is in My events → Teams.") } catch (x: Exception) { error = friendly(x) }
                            busy = false
                        }
                    },
                    onJoin = { code ->
                        busy = true; error = null
                        scope.launch {
                            try { api.registerJoinTeam(code); registered = true; showRegister = false; afterRegister("You joined the team.") } catch (x: Exception) { error = friendly(x) }
                            busy = false
                        }
                    },
                )
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
            }
        }
    }
    if (confirmWithdraw && e != null) Confirm(
        "Withdraw from ${e.title}?",
        if (myReg?.paymentStatus == "paid") "You give up your place. Refunds follow the refund policy and are handled by the organizer." else "You give up your place. You can register again while registration is open.",
        "Withdraw", { confirmWithdraw = false },
    ) {
        busy = true; error = null
        scope.launch {
            try { api.withdraw(e.id); myReg = null; registered = false; status = "You’ve withdrawn from this event." } catch (x: Exception) { error = friendly(x) }
            busy = false
        }
    }
    if (showReport && e != null) ReportSheet(api, e.id) { showReport = false }
}

@Composable
private fun Hero(e: EventSummary) {
    Banner(e.bannerUrl, Modifier.fillMaxWidth().height(210.dp)) {
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xCC000000)))))
        Column(Modifier.align(Alignment.BottomStart).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                e.category?.let { Chip(it, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer) }
                Chip(label(e.mode), NeutralBg, NeutralFg)
                if (feeText(e) == "Free") Chip("Free", SuccessBg, SuccessFg) else Chip(feeText(e), WarningBg, WarningFg)
            }
            Text(e.title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = Color.White)
            Text(whenText(e.startsAt), style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.9f))
        }
    }
}

@Composable
private fun InfoTable(e: EventSummary) {
    val rows = listOfNotNull(
        "Starts" to whenText(e.startsAt),
        e.endsAt?.let { "Ends" to whenText(it) },
        "Where" to (e.venue ?: label(e.mode)),
        "Team size" to if (e.teamMax <= 1) "Solo" else "${e.teamMin} to ${e.teamMax} members",
        e.registrationClosesAt?.let { "Registration closes" to whenText(it) },
        e.capacity?.let { "Seats" to "$it" },
        "Fee" to feeText(e),
    )
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) {
            rows.forEachIndexed { i, (k, v) ->
                Row(Modifier.fillMaxWidth().padding(vertical = 9.dp), verticalAlignment = Alignment.Top) {
                    Text(k, Modifier.width(150.dp), style = MaterialTheme.typography.bodyMedium, color = mutedColor())
                    Text(v, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                }
                if (i < rows.lastIndex) Box(Modifier.fillMaxWidth().height(1.dp).background(MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)))
            }
        }
    }
}

@Composable
private fun RoundsTab(rounds: List<RoundSummary>) {
    if (rounds.isEmpty()) { Text("The organizer hasn’t added rounds yet.", color = mutedColor()); return }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        rounds.forEachIndexed { i, r ->
            OrinCard(Modifier.fillMaxWidth()) {
                Row(Modifier.padding(14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(Modifier.width(28.dp).height(28.dp).clip(RoundedCornerShape(14.dp)).background(MaterialTheme.colorScheme.primaryContainer), contentAlignment = Alignment.Center) {
                        Text("${i + 1}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onPrimaryContainer, fontWeight = FontWeight.Bold)
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(r.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                        Text(label(r.type), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                        Text("${shortWhen(r.startsAt)} → ${shortWhen(r.endsAt)}", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                        r.instructions?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 2.dp)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Section(title: String, body: String?) {
    if (body.isNullOrBlank()) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
        Text(body, style = MaterialTheme.typography.bodyMedium, color = mutedColor())
    }
}

@Composable
private fun OverviewTab(e: EventSummary) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Section("About", e.about ?: e.summary)
        Section("Who can take part", e.details?.eligibility)
        Section("Rules", e.details?.rules)
        Section("Schedule", e.details?.schedule)
        if (e.skills.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Skills you’ll use", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                e.skills.forEach { Chip(it, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer) }
            }
        }
        val faqs = e.details?.faqs.orEmpty()
        if (faqs.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("FAQs", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            faqs.forEach { f ->
                var open by remember { mutableStateOf(false) }
                OrinCard(Modifier.fillMaxWidth().clickable { open = !open }) {
                    Column(Modifier.padding(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(f.question, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                            Icon(if (open) Icons.Default.ExpandLess else Icons.Default.ExpandMore, null)
                        }
                        if (open) Text(f.answer, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), modifier = Modifier.padding(top = 6.dp))
                    }
                }
            }
        }
        if (e.gallery.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Gallery", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                e.gallery.forEach { g -> Banner(g.url, Modifier.width(220.dp).height(140.dp).clip(RoundedCornerShape(14.dp))) }
            }
        }
        if (e.contacts.isNotEmpty() || !e.aboutHost.isNullOrBlank()) Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Contacts and host", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            e.aboutHost?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor()) }
            e.contacts.forEach { c ->
                OrinCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(listOfNotNull(c.name.takeIf { it.isNotBlank() }, c.role).joinToString(" · "), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                        c.email?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary) }
                        c.phone?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                    }
                }
            }
        }
    }
}

@Composable
private fun TracksTab(e: EventSummary) {
    if (e.themeTracks.isEmpty()) { Text("No tracks for this event. Everyone works on the same theme.", color = mutedColor()); return }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        e.themeTracks.forEach { t ->
            OrinCard(Modifier.fillMaxWidth()) {
                t.imageUrl?.let { Banner(it, Modifier.fillMaxWidth().height(110.dp)) }
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(t.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    t.description?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor()) }
                }
            }
        }
    }
}

@Composable
private fun RewardsTab(e: EventSummary) {
    if (e.rewards.isEmpty()) { Text("No rewards listed yet.", color = mutedColor()); return }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        e.rewards.forEach { r ->
            OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(r.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    r.amount?.let { Text(it, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary) }
                    r.description?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor()) }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ReportSheet(api: OrinApi, eventId: String, onClose: () -> Unit) {
    val reasons = listOf("Misleading", "Spam", "Inappropriate", "Unsafe", "Other")
    var reason by remember { mutableStateOf(reasons.first()) }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var done by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Report this event", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            if (done) {
                Text("Thanks. The Orin team will review this event.")
                Button(onClick = onClose, modifier = Modifier.fillMaxWidth()) { Text("Done") }
            } else {
                Text("Tell us what’s wrong. Reports are reviewed by the platform team.", color = mutedColor(), style = MaterialTheme.typography.bodyMedium)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    reasons.forEach { r -> FilterChip(selected = reason == r, onClick = { reason = r }, label = { Text(r) }) }
                }
                OutlinedTextField(note, { note = it.take(800) }, label = { Text("Details (optional)") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                Button(
                    enabled = !busy,
                    onClick = {
                        busy = true; error = null
                        scope.launch {
                            try { api.reportEvent(eventId, if (note.isBlank()) reason else "$reason: ${note.trim()}"); done = true } catch (x: Exception) { error = friendly(x) }
                            busy = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) { Icon(Icons.AutoMirrored.Filled.Send, null, Modifier.width(18.dp)); Text(if (busy) "Sending…" else "Send report", Modifier.padding(start = 8.dp)) }
            }
        }
    }
}

/** The host of an event: who they are, and what they run. Opened from "Organizer" on an event. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OrganizerProfileScreen(api: OrinApi, userId: String, onEvent: (String) -> Unit, onBack: () -> Unit) {
    var host by remember { mutableStateOf<app.orin.data.HostProfile?>(null) }
    var college by remember { mutableStateOf<String?>(null) }
    var events by remember { mutableStateOf<List<EventSummary>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(userId) {
        try {
            host = api.hostProfile(userId)
            host?.collegeId?.let { c -> college = runCatching { api.collegeName(c) }.getOrNull() }
            events = api.hostEvents(userId)
        } catch (e: Exception) { error = friendly(e); events = emptyList() }
    }
    Scaffold(topBar = { TopAppBar(title = { Text("Organizer") }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        val list = events
        if (list == null) { Box(Modifier.padding(pad).fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }; return@Scaffold }
        val live = list.filter { !isPast(it.endsAt ?: it.startsAt) }
        val past = list.filter { isPast(it.endsAt ?: it.startsAt) }
        androidx.compose.foundation.lazy.LazyColumn(Modifier.padding(pad).fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                OrinCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(host?.fullName ?: "Organizer", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                        listOfNotNull(host?.headline, college).filter { it.isNotBlank() }.takeIf { it.isNotEmpty() }?.let { Text(it.joinToString(" · "), color = mutedColor()) }
                        host?.bio?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium) }
                        Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Stat("${list.size}", "Events", Modifier.weight(1f))
                            Stat("${live.size}", "Upcoming", Modifier.weight(1f))
                            Stat("${past.size}", "Past", Modifier.weight(1f))
                        }
                    }
                }
            }
            error?.let { item { Text(it, color = MaterialTheme.colorScheme.error) } }
            if (live.isNotEmpty()) {
                item { Text("Upcoming and live", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
                items(live.size) { i -> EventListCard(live[i]) { onEvent(live[i].id) } }
            }
            if (past.isNotEmpty()) {
                item { Text("Past events", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold) }
                items(past.size) { i -> EventListCard(past[i]) { onEvent(past[i].id) } }
            }
            if (list.isEmpty()) item { Text("No public events yet.", color = mutedColor()) }
        }
    }
}

@Composable
internal fun Stat(value: String, caption: String, modifier: Modifier = Modifier) {
    Column(modifier.clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f)).padding(vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Text(caption, style = MaterialTheme.typography.labelMedium, color = mutedColor())
    }
}
