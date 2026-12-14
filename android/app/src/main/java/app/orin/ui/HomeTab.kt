package app.orin.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.WorkspacePremium
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.orin.data.EventSummary
import app.orin.data.MyRegistration
import app.orin.data.OrinApi
import app.orin.data.ProfileEditRow
import app.orin.data.RoundSummary
import androidx.compose.foundation.horizontalScroll
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material3.FilterChip
import androidx.compose.runtime.mutableIntStateOf
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import java.time.Duration
import java.time.LocalTime
import java.time.OffsetDateTime

private fun startAt(iso: String?): OffsetDateTime? = iso?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() }

private fun greetingNow(): String {
    val h = LocalTime.now().hour
    return if (h < 12) "Good morning" else if (h < 17) "Good afternoon" else "Good evening"
}

private fun countdown(start: OffsetDateTime): String {
    val d = Duration.between(OffsetDateTime.now(), start)
    return when {
        d.isNegative -> "Happening now"
        d.toMinutes() < 60 -> "in ${maxOf(d.toMinutes(), 1)} min"
        d.toHours() < 24 -> "in ${d.toHours()} hr"
        else -> "in ${d.toDays()} ${if (d.toDays() == 1L) "day" else "days"}"
    }
}

/** The student home: who you are, what is next, how you are doing, and what to try. Mirrors the web Home. */
@Composable
internal fun HomeTab(
    api: OrinApi,
    onEvent: (String) -> Unit,
    onWorkspace: (String, String, String) -> Unit,
    onTab: (Int) -> Unit,
    onProfile: () -> Unit,
    onTicket: (String, String) -> Unit = { _, _ -> },
) {
    val online = rememberOnline()
    val prefs = androidx.compose.ui.platform.LocalContext.current.let { c -> remember { c.getSharedPreferences("orin_cache", android.content.Context.MODE_PRIVATE) } }
    val cachedPasses = remember { app.orin.data.decodePasses(prefs.getString("passes", null)) }
    var regs by remember { mutableStateOf<List<MyRegistration>?>(null) }
    var certs by remember { mutableStateOf<Int?>(null) }
    var unread by remember { mutableStateOf<Int?>(null) }
    var profile by remember { mutableStateOf<ProfileEditRow?>(null) }
    var events by remember { mutableStateOf<List<EventSummary>>(emptyList()) }
    var rounds by remember { mutableStateOf<List<HomeRound>?>(null) }
    var saved by remember { mutableStateOf<List<EventSummary>?>(null) }
    var recent by remember { mutableStateOf<List<EventSummary>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        coroutineScope {
            launch {
                try {
                    regs = api.myRegistrations()
                    prefs.edit().putString("passes", app.orin.data.encodePasses(app.orin.data.passesFrom(regs.orEmpty()))).apply()
                } catch (e: Exception) { error = friendly(e) }
            }
            launch { runCatching { certs = api.certificates().size } }
            launch { runCatching { unread = api.notifications().count { it.readAt == null } } }
            launch { runCatching { profile = api.profileEdit() } }
            launch { runCatching { events = api.events("") } }
            launch { runCatching { saved = api.eventsByIds(api.watchlistIds()) } }
            launch { runCatching { recent = api.eventsByIds(api.recentIds()) } }
        }
        // Rounds come from the events I am registered for, so they wait for the registrations.
        val mine = regs.orEmpty().filter { it.status == "approved" || it.status == "pending" }
        runCatching {
            val now = OffsetDateTime.now()
            rounds = coroutineScope {
                mine.map { reg ->
                    async { api.rounds(reg.eventId).map { HomeRound(reg.id, reg.eventId, reg.events?.title ?: "Event", reg.status == "approved", it) } }
                }.awaitAll().flatten()
            }.filter { r -> startAt(r.round.endsAt)?.isAfter(now) ?: (r.round.endsAt == null) }
                .sortedBy { r -> startAt(r.round.endsAt)?.toEpochSecond() ?: Long.MAX_VALUE }
        }.onFailure { rounds = emptyList() }
    }

    val firstName = profile?.fullName?.trim()?.substringBefore(' ').orEmpty()
    val list = regs
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
        // Top row: avatar, greeting, alerts bell.
        Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(46.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
                Text((firstName.firstOrNull() ?: api.email?.firstOrNull() ?: 'O').uppercase(), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimaryContainer)
            }
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(greetingNow(), style = MaterialTheme.typography.bodyMedium, color = mutedColor())
                Text(firstName.ifBlank { "Welcome" }, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            IconButton(onClick = { onTab(2) }) {
                Box {
                    Icon(Icons.Default.Notifications, "Alerts")
                    if ((unread ?: 0) > 0) Box(Modifier.size(10.dp).align(Alignment.TopEnd).background(MaterialTheme.colorScheme.secondary, CircleShape))
                }
            }
        }

        if (!online) OfflineBanner(Modifier.padding(horizontal = 16.dp, vertical = 12.dp))
        when {
            error != null -> {
                // With no connection the saved entry pass still opens; any other failure shows its message.
                val saved = cachedPasses.firstOrNull()
                if (!online && saved != null) PassCard(saved, offline = true) { onTicket(saved.registrationId, saved.title) }
                else Text(error!!, modifier = Modifier.padding(20.dp), color = DangerFg)
            }
            list == null -> SkeletonList(3, 100.dp)
            else -> {
                val now = OffsetDateTime.now()
                val next = list
                    .filter { it.status != "rejected" && it.status != "withdrawn" }
                    .mapNotNull { r -> startAt(r.events?.startsAt)?.takeIf { it.isAfter(now.minusHours(3)) }?.let { r to it } }
                    .minByOrNull { it.second }
                UpNextCard(next, onEvent, onWorkspace, onFind = { onTab(0) })
                app.orin.data.passesFrom(list).firstOrNull()?.let { p -> PassCard(p, offline = !online) { onTicket(p.registrationId, p.title) } }

                // Stat tiles
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    StatTile(Icons.Default.ConfirmationNumber, list.size.toString(), "Registered", MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer, Modifier.weight(1f)) { onTab(1) }
                    StatTile(Icons.Default.WorkspacePremium, (certs ?: 0).toString(), "Certificates", WarningBg, WarningFg, Modifier.weight(1f)) { onTab(3) }
                    StatTile(Icons.Default.Notifications, (unread ?: 0).toString(), "New alerts", MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer, Modifier.weight(1f)) { onTab(2) }
                }

                Insights(list, rounds, onEvent, onWorkspace)
                ProfileProgress(profile, onProfile)
                HomeLists(list, rounds, saved, recent, onEvent, onWorkspace)

                // Picked for you
                val mine = list.map { it.eventId }.toSet()
                val picks = events.filter { it.id !in mine && !isPast(it.endsAt ?: it.startsAt) }.take(8)
                if (picks.isNotEmpty()) {
                    Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("Picked for you", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        TextButton(onClick = { onTab(0) }) { Text("See all") }
                    }
                    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(picks, key = { it.id }) { e -> PickCard(e) { onEvent(e.id) } }
                    }
                }
            }
        }
    }
}

/** The entry pass, one tap away. The pass is drawn on the phone from the registration, so it works with no internet. */
@Composable
private fun PassCard(pass: app.orin.data.CachedPass, offline: Boolean, onOpen: () -> Unit) {
    OrinCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp).clickable(onClick = onOpen)) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("Entry pass · ${pass.title}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(if (offline) "Works without internet" else "Show it at the check-in desk", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            }
            Box(Modifier.size(40.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
                Icon(Icons.Default.QrCode2, null, Modifier.size(22.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer)
            }
        }
    }
}

/** Plain facts worked out from your own activity: money due, deadlines close by, attendance. Hidden when there is nothing to say. */
@Composable
private fun Insights(regs: List<MyRegistration>, rounds: List<HomeRound>?, onEvent: (String) -> Unit, onWorkspace: (String, String, String) -> Unit) {
    val now = OffsetDateTime.now()
    val lines = buildList<Triple<String, String, (() -> Unit)?>> {
        regs.filter { it.paymentStatus == "awaiting" && it.status != "rejected" }.forEach { r ->
            add(Triple("Payment due", "${r.events?.title ?: "An event"} is held for you until you pay.", { onEvent(r.eventId) }))
        }
        val soon = rounds.orEmpty().filter { it.approved && startAt(it.round.endsAt)?.isBefore(now.plusDays(7)) == true }
        soon.firstOrNull()?.let { r ->
            add(Triple("${soon.size} ${if (soon.size == 1) "deadline" else "deadlines"} this week", "Next: ${r.round.name} for ${r.eventTitle}, ${countdown(startAt(r.round.endsAt) ?: now)}.", { onWorkspace(r.eventId, r.regId, r.eventTitle) }))
        }
        val approved = regs.filter { it.status == "approved" }
        val attended = approved.count { it.checkedInAt != null }
        if (approved.isNotEmpty()) add(Triple("Attendance", "You have checked in to $attended of ${approved.size} approved ${if (approved.size == 1) "event" else "events"}.", null))
        val waiting = regs.count { it.status == "pending" }
        if (waiting > 0) add(Triple("Waiting on organizers", "$waiting ${if (waiting == 1) "registration is" else "registrations are"} waiting for approval.", null))
    }
    if (lines.isEmpty()) return
    Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Insights", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 4.dp))
        lines.take(4).forEach { (title, body, go) ->
            OrinCard(Modifier.fillMaxWidth().then(if (go != null) Modifier.clickable { go() } else Modifier)) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Text(body, style = MaterialTheme.typography.bodyMedium, color = mutedColor())
                }
            }
        }
    }
}

@Composable
private fun UpNextCard(next: Pair<MyRegistration, OffsetDateTime>?, onEvent: (String) -> Unit, onWorkspace: (String, String, String) -> Unit, onFind: () -> Unit) {
    val shape = RoundedCornerShape(26.dp)
    Box(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 16.dp).clip(shape)
            .background(Brush.linearGradient(listOf(Color(0xFF6A47E6), Color(0xFF8E6BFA), Color(0xFFFF8B6B)))),
    ) {
        Box(Modifier.align(Alignment.TopEnd).offset(x = 50.dp, y = (-50).dp).size(170.dp).background(Color.White.copy(alpha = 0.10f), CircleShape))
        Box(Modifier.align(Alignment.BottomEnd).offset(x = (-30).dp, y = 60.dp).size(120.dp).background(Color.White.copy(alpha = 0.08f), CircleShape))
        Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (next == null) {
                Pill("START HERE")
                Text("Find your next event", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = Color.White)
                Text("Hackathons, workshops and showcases from colleges near you.", style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.85f))
                Button(onClick = onFind, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF5B38D6)), modifier = Modifier.padding(top = 6.dp)) { Text("Explore events") }
            } else {
                val (r, start) = next
                val title = r.events?.title ?: "Event"
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Pill("UP NEXT")
                    Pill(countdown(start))
                }
                Text(title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
                OnDark(Icons.Default.CalendarMonth, shortWhen(r.events?.startsAt))
                r.events?.venue?.takeIf { it.isNotBlank() }?.let { OnDark(Icons.Default.Place, it) }
                Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (r.status == "approved") {
                        Button(onClick = { onWorkspace(r.eventId, r.id, title) }, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF5B38D6))) { Text("Open workspace") }
                    }
                    Button(onClick = { onEvent(r.eventId) }, colors = ButtonDefaults.buttonColors(containerColor = Color.White.copy(alpha = 0.18f), contentColor = Color.White)) { Text("Details") }
                }
            }
        }
    }
}

@Composable
private fun Pill(text: String) {
    Text(
        text, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = Color.White, maxLines = 1,
        modifier = Modifier.background(Color.White.copy(alpha = 0.2f), RoundedCornerShape(50)).padding(horizontal = 10.dp, vertical = 4.dp),
    )
}

@Composable
private fun OnDark(icon: ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(16.dp), tint = Color.White.copy(alpha = 0.9f))
        Text(text, style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.92f), maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(start = 8.dp))
    }
}

@Composable
private fun StatTile(icon: ImageVector, value: String, label: String, bg: Color, fg: Color, modifier: Modifier, onClick: () -> Unit) {
    OrinCard(modifier.clickable(onClick = onClick)) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.size(36.dp).background(bg, CircleShape), contentAlignment = Alignment.Center) { Icon(icon, null, Modifier.size(18.dp), tint = fg) }
            Text(value, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(label, style = MaterialTheme.typography.labelMedium, color = mutedColor(), maxLines = 1)
        }
    }
}

@Composable
private fun ProfileProgress(profile: ProfileEditRow?, onProfile: () -> Unit) {
    val p = profile ?: return
    val steps = listOf(
        "Add your name" to p.fullName.isNotBlank(),
        "Choose your college" to (p.collegeId != null),
        "Write a headline" to !p.headline.isNullOrBlank(),
        "Add a short bio" to !p.bio.isNullOrBlank(),
    )
    val done = steps.count { it.second }
    if (done == steps.size) return
    val fraction = done / steps.size.toFloat()
    OrinCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Complete your profile", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text("${(fraction * 100).toInt()}%", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            }
            Box(Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(50)).background(MaterialTheme.colorScheme.primaryContainer)) {
                Box(Modifier.fillMaxWidth(fraction).fillMaxHeight().clip(RoundedCornerShape(50)).background(MaterialTheme.colorScheme.primary))
            }
            steps.firstOrNull { !it.second }?.let { Text("Next: ${it.first.replaceFirstChar { c -> c.lowercase() }}", style = MaterialTheme.typography.bodyMedium, color = mutedColor()) }
            Button(onClick = onProfile) { Text("Finish profile") }
        }
    }
}

@Composable
private fun PickCard(e: EventSummary, onClick: () -> Unit) {
    OrinCard(Modifier.width(270.dp).clickable(onClick = onClick)) {
        Banner(e.bannerUrl, Modifier.fillMaxWidth().height(110.dp))
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                e.category?.let { Chip(it, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer) }
                if (feeText(e) == "Free") Chip("Free", SuccessBg, SuccessFg) else Chip(feeText(e), WarningBg, WarningFg)
            }
            Text(e.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.height(52.dp))
            IconText(Icons.Default.CalendarMonth, shortWhen(e.startsAt))
        }
    }
}

private data class HomeRound(val regId: String, val eventId: String, val eventTitle: String, val approved: Boolean, val round: RoundSummary)

/** My rounds, Registrations, Saved and Recent in one switchable list, like the tabbed card on the web Home. */
@Composable
private fun HomeLists(
    regs: List<MyRegistration>,
    rounds: List<HomeRound>?,
    saved: List<EventSummary>?,
    recent: List<EventSummary>?,
    onEvent: (String) -> Unit,
    onWorkspace: (String, String, String) -> Unit,
) {
    var tab by remember { mutableIntStateOf(0) }
    Column(Modifier.padding(top = 16.dp)) {
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = tab == 0, onClick = { tab = 0 }, label = { Text("My rounds${rounds?.let { " (${it.size})" } ?: ""}") })
            FilterChip(selected = tab == 1, onClick = { tab = 1 }, label = { Text("Registrations (${regs.size})") })
            FilterChip(selected = tab == 2, onClick = { tab = 2 }, label = { Text("Saved${saved?.let { " (${it.size})" } ?: ""}") })
            FilterChip(selected = tab == 3, onClick = { tab = 3 }, label = { Text("Recent${recent?.let { " (${it.size})" } ?: ""}") })
        }
        Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            when (tab) {
                0 -> when {
                    rounds == null -> SkeletonList(2, 84.dp)
                    rounds.isEmpty() -> Muted("Once you are in an event, upcoming rounds and deadlines appear here.")
                    else -> rounds.take(6).forEach { r ->
                        RoundRow(r) { if (r.approved) onWorkspace(r.eventId, r.regId, r.eventTitle) else onEvent(r.eventId) }
                    }
                }
                1 -> if (regs.isEmpty()) Muted("You have not registered for any events yet.") else regs.take(6).forEach { r ->
                    val (text, bg, fg) = when {
                        r.checkedInAt != null -> Triple("Checked in", SuccessBg, SuccessFg)
                        r.status == "approved" -> Triple("Approved", SuccessBg, SuccessFg)
                        r.status == "pending" -> Triple("Awaiting approval", WarningBg, WarningFg)
                        r.status == "waitlisted" -> Triple("Waitlisted", WarningBg, WarningFg)
                        r.status == "rejected" -> Triple("Not approved", DangerBg, DangerFg)
                        else -> Triple(r.status.replaceFirstChar { it.uppercase() }, NeutralBg, NeutralFg)
                    }
                    OrinCard(Modifier.fillMaxWidth().clickable { onEvent(r.eventId) }) {
                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f).padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(r.events?.title ?: "Event", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                IconText(Icons.Default.CalendarMonth, shortWhen(r.events?.startsAt))
                            }
                            Chip(text, bg, fg)
                        }
                    }
                }
                2 -> when {
                    saved == null -> SkeletonList(2, 84.dp)
                    saved.isEmpty() -> Muted("Tap the bookmark on an event to keep it here.")
                    else -> saved.take(5).forEach { e -> EventListCard(e) { onEvent(e.id) } }
                }
                else -> when {
                    recent == null -> SkeletonList(2, 84.dp)
                    recent.isEmpty() -> Muted("Events you open show up here.")
                    else -> recent.take(5).forEach { e -> EventListCard(e) { onEvent(e.id) } }
                }
            }
        }
    }
}

@Composable
private fun Muted(text: String) {
    Text(text, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), modifier = Modifier.padding(vertical = 12.dp, horizontal = 4.dp))
}

@Composable
private fun RoundRow(r: HomeRound, onClick: () -> Unit) {
    val end = startAt(r.round.endsAt)
    OrinCard(Modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
                Icon(Icons.Default.Flag, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer)
            }
            Column(Modifier.weight(1f).padding(start = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(r.round.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(r.eventTitle, style = MaterialTheme.typography.bodySmall, color = mutedColor(), maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (end != null) {
                val soon = Duration.between(OffsetDateTime.now(), end).toDays() < 7
                Chip("Due ${countdown(end).removePrefix("in ")}", if (soon) WarningBg else MaterialTheme.colorScheme.primaryContainer, if (soon) WarningFg else MaterialTheme.colorScheme.onPrimaryContainer)
            } else {
                Chip("No deadline", NeutralBg, NeutralFg)
            }
        }
    }
}
