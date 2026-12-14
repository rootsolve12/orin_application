package app.orin.ui

import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.foundation.layout.height
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.orin.data.AchievementRow
import app.orin.data.NewAchievement
import app.orin.data.OrinApi
import app.orin.data.PersonHit
import app.orin.data.PortfolioData
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val SHARE_BASE = "https://orin.orinapp.workers.dev"

private fun kindLabel(k: String) = k.replace('_', ' ').replaceFirstChar { it.uppercase() }

@Composable
private fun Initial(name: String, size: Int = 44, modifier: Modifier = Modifier) {
    Box(modifier.size(size.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
        Text(
            (name.trim().firstOrNull() ?: 'O').uppercase(),
            style = if (size >= 64) MaterialTheme.typography.headlineMedium else MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onPrimaryContainer,
        )
    }
}

/** One portfolio. Mine, or someone else's reached from People (then it has a back arrow). */
@Composable
internal fun PortfolioScreen(api: OrinApi, userId: String, mine: Boolean, onBack: (() -> Unit)?) {
    val context = LocalContext.current
    var data by remember { mutableStateOf<PortfolioData?>(null) }
    var loaded by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var customizing by remember { mutableStateOf(false) }
    var reloadKey by remember { mutableStateOf(0) }
    LaunchedEffect(userId, reloadKey) {
        try {
            data = api.portfolio(userId)
            if (!mine) runCatching { api.recordPortfolioView(userId) }
        } catch (e: Exception) { error = friendly(e) }
        loaded = true
    }
    if (customizing) CustomizePortfolio(api, onClose = { customizing = false }, onSaved = { customizing = false; reloadKey++ })
    Column(Modifier.fillMaxSize()) {
        if (onBack != null) {
            Row(Modifier.fillMaxWidth().padding(start = 4.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                Text("Portfolio", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            }
        }
        val p = data
        when {
            !loaded -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            p == null -> EmptyState(Icons.Default.Person, "This portfolio is private", "Its owner has chosen not to share it.")
            else -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
                // Banner with the person's name, headline and college.
                Box(
                    Modifier.fillMaxWidth().padding(16.dp).clip(RoundedCornerShape(26.dp))
                        .background(Brush.linearGradient(portfolioColors(p.settings.theme))),
                ) {
                    Column(Modifier.padding(22.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Initial(p.fullName, 72)
                        Text(p.fullName.ifBlank { "Orin member" }, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = Color.White)
                        p.headline?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyLarge, color = Color.White.copy(alpha = 0.92f)) }
                        val where = listOfNotNull(p.college, p.city).filter { it.isNotBlank() }.joinToString(" · ")
                        if (where.isNotBlank()) Text(where, style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.85f))
                        if (mine) {
                            Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                Button(
                                    onClick = {
                                        val handle = p.settings.username ?: p.userId
                                        val send = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, "$SHARE_BASE/p/$handle") }
                                        context.startActivity(Intent.createChooser(send, "Share your portfolio"))
                                    },
                                    colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF5B38D6)),
                                ) { Icon(Icons.Default.Share, null, Modifier.size(18.dp)); Text("  Share") }
                                OutlinedButton(onClick = { customizing = true }, colors = androidx.compose.material3.ButtonDefaults.outlinedButtonColors(contentColor = Color.White)) { Text("Customize") }
                            }
                        }
                    }
                }
                // Numbers
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    PStat(p.stats.events, "Events", Modifier.weight(1f))
                    PStat(p.stats.podiums, "Podiums", Modifier.weight(1f))
                    PStat(p.stats.certificates, "Certs", Modifier.weight(1f))
                    PStat(p.stats.skills, "Skills", Modifier.weight(1f))
                }
                p.bio?.takeIf { it.isNotBlank() }?.let {
                    PSection("About")
                    Text(it, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.padding(horizontal = 20.dp))
                }
                if (p.skills.isNotEmpty()) {
                    PSection("Skills")
                    Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        p.skills.forEach { Chip(it, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer) }
                    }
                }
                if (p.events.isNotEmpty()) {
                    PSection("Events")
                    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        p.events.forEach { e ->
                            OrinCard(Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        e.category?.let { Chip(it, MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer) }
                                        e.awards.take(2).forEach { Chip(it, WarningBg, WarningFg) }
                                    }
                                    Text(e.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                                    if (e.college.isNotBlank()) Text(e.college, style = MaterialTheme.typography.bodySmall, color = mutedColor())
                                    e.summary?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), maxLines = 3, overflow = TextOverflow.Ellipsis) }
                                    e.startsAt?.let { Text(shortWhen(it), style = MaterialTheme.typography.labelMedium, color = mutedColor()) }
                                }
                            }
                        }
                    }
                }
                if (p.certificates.isNotEmpty()) {
                    PSection("Certificates")
                    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        p.certificates.forEach { c ->
                            OrinCard(Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(c.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                    if (c.eventTitle.isNotBlank()) Text(c.eventTitle, style = MaterialTheme.typography.bodySmall, color = mutedColor())
                                    if (c.code.isNotBlank()) Text("Verify code · ${c.code}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                                }
                            }
                        }
                    }
                }
                if (p.achievements.isNotEmpty()) {
                    PSection("Verified achievements")
                    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        p.achievements.forEach { a ->
                            OrinCard(Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Chip(kindLabel(a.kind), SuccessBg, SuccessFg)
                                    Text(a.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                    val sub = listOfNotNull(a.issuer, a.achievedOn).joinToString(" · ")
                                    if (sub.isNotBlank()) Text(sub, style = MaterialTheme.typography.bodySmall, color = mutedColor())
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
private fun PStat(value: Int, label: String, modifier: Modifier) {
    OrinCard(modifier) {
        Column(Modifier.padding(vertical = 12.dp, horizontal = 8.dp).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value.toString(), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            Text(label, style = MaterialTheme.typography.labelSmall, color = mutedColor(), maxLines = 1)
        }
    }
}

@Composable
private fun PSection(title: String) {
    Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 20.dp, top = 20.dp, bottom = 10.dp))
}

/** Find other members by name, college or skill. Private portfolios are never listed. */
@Composable
internal fun PeopleTab(api: OrinApi, onOpen: (String) -> Unit) {
    var query by remember { mutableStateOf("") }
    var results by remember { mutableStateOf<List<PersonHit>?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(query) {
        error = null
        if (query.trim().length < 2) { results = null; busy = false; return@LaunchedEffect }
        busy = true
        delay(350) // wait for a pause in typing before asking the server
        try { results = api.searchPeople(query) } catch (e: Exception) { error = friendly(e) }
        busy = false
    }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("People", "Find students by name, college or skill")
        OutlinedTextField(
            value = query, onValueChange = { query = it }, singleLine = true, placeholder = { Text("Search people") },
            leadingIcon = { Icon(Icons.Default.Search, null) },
            trailingIcon = { if (query.isNotEmpty()) IconButton(onClick = { query = "" }) { Icon(Icons.Default.Close, "Clear search") } },
            shape = RoundedCornerShape(16.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = MaterialTheme.colorScheme.surface,
                unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                unfocusedBorderColor = MaterialTheme.colorScheme.outline,
            ),
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
        )
        val list = results
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            query.trim().length < 2 -> EmptyState(Icons.Default.School, "Find your people", "Type at least two letters of a name, a college or a skill.")
            busy && list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            list != null && list.isEmpty() -> EmptyState(Icons.Default.Search, "No one found", "Try a different name or skill.")
            list != null -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(list, key = { it.id }) { person ->
                    OrinCard(Modifier.fillMaxWidth().clickable { onOpen(person.id) }) {
                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Initial(person.fullName)
                            Column(Modifier.weight(1f).padding(start = 14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(person.fullName.ifBlank { "Orin member" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                person.headline?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                                person.college?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.labelMedium, color = mutedColor(), maxLines = 1, overflow = TextOverflow.Ellipsis) }
                            }
                        }
                    }
                }
            }
        }
    }
}

private val KINDS = listOf("academic", "competition", "publication", "scholarship", "other")

/** Achievements I have added. A college admin verifies them before they appear on my public portfolio. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun AchievementsTab(api: OrinApi) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var items by remember { mutableStateOf<List<AchievementRow>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var adding by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf<AchievementRow?>(null) }
    suspend fun reload() { try { items = api.myAchievements() } catch (e: Exception) { error = friendly(e) } }
    LaunchedEffect(Unit) { reload() }

    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Achievements", "Your college verifies these") {
            TextButton(onClick = { adding = true }) { Icon(Icons.Default.Add, null, Modifier.size(18.dp)); Text(" Add") }
        }
        val list = items
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            list.isEmpty() -> EmptyState(Icons.Default.EmojiEvents, "No achievements yet", "Add a scholarship, publication or award. Once your college verifies it, it shows on your portfolio.", "Add achievement") { adding = true }
            else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(list, key = { it.id }) { a ->
                    val (statusText, bg, fg) = when (a.status) {
                        "verified" -> Triple("Verified", SuccessBg, SuccessFg)
                        "rejected" -> Triple("Declined", DangerBg, DangerFg)
                        else -> Triple("Awaiting review", WarningBg, WarningFg)
                    }
                    OrinCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.padding(start = 16.dp, top = 14.dp, bottom = 14.dp, end = 4.dp), verticalAlignment = Alignment.Top) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Chip(kindLabel(a.kind), MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer)
                                    Chip(statusText, bg, fg)
                                }
                                Text(a.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                val sub = listOfNotNull(a.issuer, a.achievedOn).filter { it.isNotBlank() }.joinToString(" · ")
                                if (sub.isNotBlank()) Text(sub, style = MaterialTheme.typography.bodySmall, color = mutedColor())
                                if (a.status == "rejected" && !a.reviewNote.isNullOrBlank()) Text("Note: ${a.reviewNote}", style = MaterialTheme.typography.bodySmall, color = DangerFg)
                            }
                            IconButton(onClick = { deleting = a }) { Icon(Icons.Default.Delete, "Delete", tint = mutedColor()) }
                        }
                    }
                }
            }
        }
    }

    if (adding) {
        var title by remember { mutableStateOf("") }
        var kind by remember { mutableStateOf("academic") }
        var issuer by remember { mutableStateOf("") }
        var date by remember { mutableStateOf("") }
        var link by remember { mutableStateOf("") }
        var details by remember { mutableStateOf("") }
        var busy by remember { mutableStateOf(false) }
        ModalBottomSheet(onDismissRequest = { if (!busy) adding = false }) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Add an achievement", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Title") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KINDS.forEach { k -> FilterChip(selected = kind == k, onClick = { kind = k }, label = { Text(kindLabel(k)) }) }
                }
                OutlinedTextField(value = issuer, onValueChange = { issuer = it }, label = { Text("Issued by (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = date, onValueChange = { date = it }, label = { Text("Date, as YYYY-MM-DD (optional)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = link, onValueChange = { link = it }, label = { Text("Link, starting with https:// (optional)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = details, onValueChange = { details = it }, label = { Text("Details (optional)") }, minLines = 2, modifier = Modifier.fillMaxWidth())
                Button(
                    enabled = title.isNotBlank() && !busy,
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        val d = date.trim()
                        val l = link.trim()
                        if (d.isNotEmpty() && !Regex("""\d{4}-\d{2}-\d{2}""").matches(d)) { Toast.makeText(context, "Write the date as YYYY-MM-DD.", Toast.LENGTH_LONG).show(); return@Button }
                        if (l.isNotEmpty() && !(l.startsWith("http://") || l.startsWith("https://"))) { Toast.makeText(context, "The link must start with http:// or https://", Toast.LENGTH_LONG).show(); return@Button }
                        busy = true
                        scope.launch {
                            try {
                                api.addAchievement(NewAchievement(title.trim(), kind, issuer.trim().ifEmpty { null }, d.ifEmpty { null }, l.ifEmpty { null }, details.trim().ifEmpty { null }))
                                reload()
                                adding = false
                                Toast.makeText(context, "Added. Your college admin will verify it.", Toast.LENGTH_LONG).show()
                            } catch (e: Exception) { Toast.makeText(context, friendly(e), Toast.LENGTH_LONG).show() }
                            busy = false
                        }
                    },
                ) { Text(if (busy) "Saving…" else "Save") }
            }
        }
    }

    deleting?.let { a ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("Delete this achievement?") },
            text = { Text(a.title) },
            confirmButton = {
                TextButton(onClick = {
                    deleting = null
                    scope.launch {
                        try { api.deleteAchievement(a.id); reload() } catch (e: Exception) { Toast.makeText(context, friendly(e), Toast.LENGTH_LONG).show() }
                    }
                }) { Text("Delete", color = DangerFg) }
            },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } },
        )
    }
}

internal fun portfolioColors(theme: String): List<Color> = when (theme) {
    "teal" -> listOf(Color(0xFF0F766E), Color(0xFF14B8A6), Color(0xFF5EEAD4))
    "ink" -> listOf(Color(0xFF111827), Color(0xFF374151), Color(0xFF6B7280))
    "amber" -> listOf(Color(0xFFB45309), Color(0xFFF59E0B), Color(0xFFFCD34D))
    else -> listOf(Color(0xFF6A47E6), Color(0xFF8E6BFA), Color(0xFFFF8B6B))
}

/** How my public portfolio looks and who can see it. Saved to portfolio_settings, which RLS keeps to me. */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
private fun CustomizePortfolio(api: OrinApi, onClose: () -> Unit, onSaved: () -> Unit) {
    val staff = remember { app.orin.data.StaffApi(api) }
    val current = load(Unit) { staff.rows("portfolio_settings", "select" to "*", "user_id" to "eq.${api.userId}").firstOrNull() }
    var visibility by remember { mutableStateOf("public") }
    var theme by remember { mutableStateOf("iris") }
    var events by remember { mutableStateOf(true) }
    var certs by remember { mutableStateOf(true) }
    var skills by remember { mutableStateOf(true) }
    var username by remember { mutableStateOf("") }
    var seeded by remember { mutableStateOf(false) }
    val row = current.value
    if (!seeded && (row != null || current.error != null)) {
        seeded = true
        row?.let {
            visibility = it.s("visibility") ?: "public"; theme = it.s("theme") ?: "iris"
            events = it.s("show_events") != "false"; certs = it.s("show_certificates") != "false"; skills = it.s("show_skills") != "false"
            username = it.s("username").orEmpty()
        }
    }
    val run = rememberRunner()
    androidx.compose.material3.ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 24.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Customize portfolio", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
            Text("Who can see it", style = MaterialTheme.typography.labelLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("public" to "Public", "members" to "Members", "private" to "Only me").forEach { (v, n) -> androidx.compose.material3.FilterChip(selected = visibility == v, onClick = { visibility = v }, label = { Text(n) }) }
            }
            Text("Theme", style = MaterialTheme.typography.labelLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("iris" to "Iris", "teal" to "Teal", "ink" to "Ink", "amber" to "Amber").forEach { (v, n) -> androidx.compose.material3.FilterChip(selected = theme == v, onClick = { theme = v }, label = { Text(n) }) }
            }
            Box(Modifier.fillMaxWidth().height(36.dp).clip(RoundedCornerShape(12.dp)).background(Brush.linearGradient(portfolioColors(theme))))
            listOf(Triple("Show my events", events) { v: Boolean -> events = v }, Triple("Show my certificates", certs) { v: Boolean -> certs = v }, Triple("Show my skills", skills) { v: Boolean -> skills = v }).forEach { (label, on, set) ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                    androidx.compose.material3.Switch(checked = on, onCheckedChange = set)
                }
            }
            Field("Link name", username, { username = it.lowercase().filter { c -> c.isLetterOrDigit() || c == '-' }.take(30) }, hint = "Your link becomes orin…/p/${username.ifBlank { "your-name" }}. Leave empty to use the default.")
            RunnerMessages(run)
            Button(enabled = !run.busy, modifier = Modifier.fillMaxWidth(), onClick = {
                run.run(after = onSaved) {
                    staff.upsert("portfolio_settings", "user_id", "user_id" to api.userId, "visibility" to visibility, "theme" to theme, "show_events" to events, "show_certificates" to certs, "show_skills" to skills, "username" to username.ifBlank { null })
                }
            }) { Text(if (run.busy) "Saving…" else "Save") }
        }
    }
}
