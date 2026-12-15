package app.orin.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import kotlinx.coroutines.launch
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.ApiException
import app.orin.data.StaffApi
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private data class RoundDraft(val id: String? = null, val name: String = "", val type: String = "submission", val starts: String = "", val ends: String = "", val instructions: String = "")
private data class Pair2(val a: String = "", val b: String = "")

private val STEPS = listOf("Basics", "Rounds", "Page details", "Tracks", "Rewards", "FAQs", "Contacts", "Banner and gallery", "Review")
private val CATEGORIES = EVENT_CATEGORIES.filter { it != "Coding" }
private val MODES = listOf("online", "offline", "hybrid")
private val TYPES = listOf("submission", "quiz", "interview", "presentation", "offline", "other")

/** Nine steps, as in the design: Basics, Rounds and Page details matter; steps 3 to 8 can be skipped. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EventWizard(staff: StaffApi, eventId: String?, onBack: () -> Unit, onSaved: (String) -> Unit) {
    var step by remember { mutableStateOf(0) }
    var loaded by remember { mutableStateOf(eventId == null) }
    var status by remember { mutableStateOf("draft") }
    var title by remember { mutableStateOf("") }
    var summary by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("Hackathon") }
    var mode by remember { mutableStateOf("offline") }
    var venue by remember { mutableStateOf("") }
    var startsAt by remember { mutableStateOf("") }
    var endsAt by remember { mutableStateOf("") }
    var closesAt by remember { mutableStateOf("") }
    var capacity by remember { mutableStateOf("") }
    var teamMin by remember { mutableStateOf("1") }
    var teamMax by remember { mutableStateOf("1") }
    var about by remember { mutableStateOf("") }
    var eligibility by remember { mutableStateOf("") }
    var rules by remember { mutableStateOf("") }
    var schedule by remember { mutableStateOf("") }
    var skills by remember { mutableStateOf("") }
    var host by remember { mutableStateOf("") }
    var banner by remember { mutableStateOf("") }
    var gallery by remember { mutableStateOf("") }
    var tracks by remember { mutableStateOf(listOf<Pair2>()) }
    var rewards by remember { mutableStateOf(listOf<Pair2>()) }
    var faqs by remember { mutableStateOf(listOf<Pair2>()) }
    var contacts by remember { mutableStateOf(listOf<Pair2>()) }
    var rounds by remember { mutableStateOf(listOf(RoundDraft())) }
    val run = rememberRunner()
    var uploading by remember { mutableStateOf(false) }
    var uploadError by remember { mutableStateOf<String?>(null) }
    val pickScope = androidx.compose.runtime.rememberCoroutineScope()
    val resolver = androidx.compose.ui.platform.LocalContext.current.contentResolver
    val bannerPicker = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.GetContent()) { uri ->
        if (uri != null && eventId != null) {
            uploading = true; uploadError = null
            pickScope.launch {
                try {
                    val raw = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { resolver.openInputStream(uri)?.use { it.readBytes() } }
                        ?: throw ApiException("Could not read that photo.")
                    val small = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) { app.orin.data.shrinkImage(raw) }
                        ?: throw ApiException("That file is not a photo.")
                    banner = staff.uploadEventImage(eventId, small)
                } catch (e: Exception) { uploadError = friendly(e) }
                uploading = false
            }
        }
    }

    LaunchedEffect(eventId) {
        if (eventId == null) return@LaunchedEffect
        try {
            val e = staff.organizedEvent(eventId)
            if (e != null) {
                status = e.status; title = e.title; summary = e.summary.orEmpty(); category = e.category ?: "Other"; mode = e.mode; venue = e.venue.orEmpty()
                startsAt = toInput(e.startsAt); endsAt = toInput(e.endsAt); closesAt = toInput(e.registrationClosesAt)
                capacity = e.capacity?.toString().orEmpty(); teamMin = e.teamMin.toString(); teamMax = e.teamMax.toString()
                about = e.about.orEmpty(); eligibility = e.details?.eligibility.orEmpty(); rules = e.details?.rules.orEmpty(); schedule = e.details?.schedule.orEmpty()
                skills = e.skills.joinToString(", "); host = e.aboutHost.orEmpty(); banner = e.bannerUrl.orEmpty(); gallery = e.gallery.joinToString("\n") { it.url }
                tracks = e.themeTracks.map { Pair2(it.title, it.description.orEmpty()) }
                rewards = e.rewards.map { Pair2(it.title, it.description.orEmpty()) }
                faqs = e.details?.faqs.orEmpty().map { Pair2(it.question, it.answer) }
                contacts = e.contacts.map { Pair2(it.name, it.email.orEmpty()) }
            }
            val rs = staff.rounds(eventId)
            if (rs.isNotEmpty()) rounds = rs.map { RoundDraft(it.id, it.name, it.type, toInput(it.startsAt), toInput(it.endsAt), it.instructions.orEmpty()) }
        } catch (x: Exception) { run.error = friendly(x) }
        loaded = true
    }

    fun nz(s: String) = if (s.isBlank()) JsonNull else JsonPrimitive(s.trim())
    fun date(label: String, text: String): String? {
        val r = fromInput(text)
        if (r.isFailure) throw ApiException("$label should look like 2027-01-23 09:00.")
        return r.getOrNull()
    }

    fun save(submit: Boolean) {
        run.run(after = {}) {
            if (title.isBlank()) throw ApiException("Give the event a title first.")
            val tMin = teamMin.toIntOrNull() ?: 1
            val tMax = teamMax.toIntOrNull() ?: 1
            if (tMin > tMax) throw ApiException("Minimum team size can’t be bigger than the maximum.")
            val patch = buildJsonObject {
                put("title", title.trim()); put("summary", nz(summary)); put("category", nz(category)); put("mode", mode); put("venue", nz(venue))
                put("starts_at", date("Start", startsAt)?.let { JsonPrimitive(it) } ?: JsonNull)
                put("ends_at", date("End", endsAt)?.let { JsonPrimitive(it) } ?: JsonNull)
                put("registration_closes_at", date("Registration close", closesAt)?.let { JsonPrimitive(it) } ?: JsonNull)
                put("capacity", capacity.toIntOrNull()?.let { JsonPrimitive(it) } ?: JsonNull)
                put("team_min", tMin); put("team_max", tMax)
                put("about_text", nz(about)); put("about_host", nz(host)); put("banner_url", nz(banner))
                put("skills", JsonArray(skills.split(",").map { it.trim() }.filter { it.isNotEmpty() }.map { JsonPrimitive(it) }))
                put("theme_tracks", JsonArray(tracks.filter { it.a.isNotBlank() }.map { buildJsonObject { put("title", it.a.trim()); if (it.b.isNotBlank()) put("description", it.b.trim()) } }))
                put("rewards", JsonArray(rewards.filter { it.a.isNotBlank() }.map { buildJsonObject { put("title", it.a.trim()); if (it.b.isNotBlank()) put("description", it.b.trim()) } }))
                put("contacts", JsonArray(contacts.filter { it.a.isNotBlank() }.map { buildJsonObject { put("name", it.a.trim()); if (it.b.isNotBlank()) put("email", it.b.trim()) } }))
                put("gallery", JsonArray(gallery.lines().map { it.trim() }.filter { it.startsWith("http") }.map { buildJsonObject { put("url", it) } }))
                put("details", buildJsonObject {
                    put("eligibility", eligibility.trim()); put("rules", rules.trim()); put("schedule", schedule.trim())
                    put("faqs", JsonArray(faqs.filter { it.a.isNotBlank() }.map { buildJsonObject { put("question", it.a.trim()); put("answer", it.b.trim()) } }))
                })
            }
            val id = staff.saveEvent(eventId, patch)
            val rs = JsonArray(rounds.filter { it.name.isNotBlank() }.map { r ->
                buildJsonObject {
                    r.id?.let { put("id", it) }
                    put("name", r.name.trim()); put("type", r.type)
                    put("starts_at", date("${r.name} start", r.starts)?.let { JsonPrimitive(it) } ?: JsonNull)
                    put("ends_at", date("${r.name} end", r.ends)?.let { JsonPrimitive(it) } ?: JsonNull)
                    put("instructions", nz(r.instructions)); put("rubric", JsonArray(emptyList()))
                }
            })
            staff.saveRounds(id, rs)
            if (submit && status == "draft") staff.transition(id, "pending_approval")
            onSaved(id)
        }
    }

    Scaffold(topBar = {
        TopAppBar(
            title = { Text(if (eventId == null) "Create event" else "Edit event") },
            navigationIcon = { IconButton(onClick = { if (step > 0) step-- else onBack() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } },
        )
    }) { pad ->
        if (!loaded) { SkeletonList(4, 100.dp, Modifier.padding(pad).padding(horizontal = 16.dp)); return@Scaffold }
        Column(Modifier.padding(pad).fillMaxSize()) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Step ${step + 1} of ${STEPS.size} · ${STEPS[step]}${if (step in 2..7) " (optional)" else ""}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                LinearProgressIndicator(progress = { (step + 1) / STEPS.size.toFloat() }, Modifier.fillMaxWidth())
            }
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                when (step) {
                    0 -> {
                        Field("Event title", title, { title = it.take(120) })
                        Field("One-line summary", summary, { summary = it.take(200) }, lines = 2)
                        Text("Category", style = MaterialTheme.typography.labelLarge)
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) { CATEGORIES.forEach { c -> FilterChip(selected = category == c, onClick = { category = c }, label = { Text(c) }) } }
                        Text("Mode", style = MaterialTheme.typography.labelLarge)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { MODES.forEach { m -> FilterChip(selected = mode == m, onClick = { mode = m }, label = { Text(label(m)) }) } }
                        if (mode != "online") Field("Venue", venue, { venue = it })
                        Field("Starts", startsAt, { startsAt = it }, hint = "2027-01-23 09:00")
                        Field("Ends", endsAt, { endsAt = it }, hint = "2027-01-24 18:00")
                        Field("Registration closes", closesAt, { closesAt = it }, hint = "2027-01-18 23:59")
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Field("Seats", capacity, { capacity = it.filter(Char::isDigit).take(6) }, Modifier.weight(1f), number = true)
                            Field("Team min", teamMin, { teamMin = it.filter(Char::isDigit).take(2) }, Modifier.weight(1f), number = true)
                            Field("Team max", teamMax, { teamMax = it.filter(Char::isDigit).take(2) }, Modifier.weight(1f), number = true)
                        }
                    }
                    1 -> {
                        Text("Rounds decide how people progress. Quiz rounds get their questions after you save.", color = mutedColor())
                        rounds.forEachIndexed { i, r ->
                            OrinCard(Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text("Round ${i + 1}", Modifier.weight(1f), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                        if (rounds.size > 1) IconButton(onClick = { rounds = rounds.filterIndexed { j, _ -> j != i } }) { Icon(Icons.Default.Delete, "Remove round") }
                                    }
                                    Field("Name", r.name, { v -> rounds = rounds.mapIndexed { j, x -> if (j == i) x.copy(name = v) else x } })
                                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) { TYPES.forEach { t -> FilterChip(selected = r.type == t, onClick = { rounds = rounds.mapIndexed { j, x -> if (j == i) x.copy(type = t) else x } }, label = { Text(label(t)) }) } }
                                    Field("Starts", r.starts, { v -> rounds = rounds.mapIndexed { j, x -> if (j == i) x.copy(starts = v) else x } }, hint = "2027-01-23 11:00")
                                    Field("Ends", r.ends, { v -> rounds = rounds.mapIndexed { j, x -> if (j == i) x.copy(ends = v) else x } }, hint = "2027-01-23 14:00")
                                    Field("Instructions", r.instructions, { v -> rounds = rounds.mapIndexed { j, x -> if (j == i) x.copy(instructions = v) else x } }, lines = 2)
                                }
                            }
                        }
                        OutlinedButton(onClick = { rounds = rounds + RoundDraft() }, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.Add, null, Modifier.width(18.dp)); Text("Add a round", Modifier.padding(start = 8.dp)) }
                    }
                    2 -> {
                        Field("About the event", about, { about = it }, lines = 5, hint = "At least a short paragraph.")
                        Field("Who can take part", eligibility, { eligibility = it }, lines = 2)
                        Field("Rules", rules, { rules = it }, lines = 3)
                        Field("Schedule", schedule, { schedule = it }, lines = 3)
                        Field("Skills it builds", skills, { skills = it }, hint = "Comma separated, for example React, Design")
                    }
                    3 -> Repeater("Track", "Description", tracks, { tracks = it })
                    4 -> Repeater("Reward", "Description", rewards, { rewards = it })
                    5 -> Repeater("Question", "Answer", faqs, { faqs = it })
                    6 -> {
                        Repeater("Contact name", "Email", contacts, { contacts = it })
                        Field("About the host", host, { host = it }, lines = 3)
                    }
                    7 -> {
                        if (banner.isNotBlank()) Banner(banner, Modifier.fillMaxWidth().height(150.dp).clip(RoundedCornerShape(16.dp)))
                        OutlinedButton(
                            onClick = { if (eventId != null) bannerPicker.launch("image/*") },
                            enabled = eventId != null && !uploading, modifier = Modifier.fillMaxWidth(),
                        ) { Text(if (uploading) "Uploading…" else if (banner.isBlank()) "Upload banner photo" else "Replace banner photo") }
                        if (eventId == null) Text("Save the event once, then reopen it to add a photo. You can paste a link below in the meantime.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                        uploadError?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
                        Field("Or paste a banner link", banner, { banner = it }, hint = "A wide photo works best. Events with a banner stand out.")
                        Field("Gallery image links", gallery, { gallery = it }, lines = 4, hint = "One link per line")
                    }
                    else -> {
                        OrinCard(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(title.ifBlank { "Untitled event" }, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                                Text(listOf(category, label(mode), venue).filter { it.isNotBlank() }.joinToString(" · "), color = mutedColor())
                                Text("${startsAt.ifBlank { "No start date" }} → ${endsAt.ifBlank { "No end date" }}", color = mutedColor())
                                Text("${rounds.count { it.name.isNotBlank() }} rounds · teams of $teamMin to $teamMax · ${capacity.ifBlank { "no seat limit" }}", color = mutedColor())
                            }
                        }
                        if (title.isBlank()) Text("Add a title in step 1 before saving.", color = MaterialTheme.colorScheme.error)
                        Text("A draft is private. Submitting sends it to your college admin, and it goes live once they approve it.", color = mutedColor())
                    }
                }
                RunnerMessages(run)
            }
            Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (step < STEPS.lastIndex) {
                    if (step in 2..7) TextButton(onClick = { step = STEPS.lastIndex }) { Text("Skip to review") }
                    Button(onClick = { step++ }, modifier = Modifier.weight(1f)) { Text("Next") }
                } else {
                    OutlinedButton(enabled = !run.busy, onClick = { save(false) }, modifier = Modifier.weight(1f)) { Text(if (run.busy) "Saving…" else "Save draft") }
                    if (status == "draft") Button(enabled = !run.busy, onClick = { save(true) }, modifier = Modifier.weight(1f)) { Text("Submit", maxLines = 1) }
                }
            }
        }
    }
}

@Composable
private fun Repeater(aLabel: String, bLabel: String, items: List<Pair2>, onChange: (List<Pair2>) -> Unit) {
    items.forEachIndexed { i, it ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("${i + 1}", Modifier.weight(1f), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    IconButton(onClick = { onChange(items.filterIndexed { j, _ -> j != i }) }) { Icon(Icons.Default.Delete, "Remove") }
                }
                Field(aLabel, it.a, { v -> onChange(items.mapIndexed { j, x -> if (j == i) x.copy(a = v) else x }) })
                Field(bLabel, it.b, { v -> onChange(items.mapIndexed { j, x -> if (j == i) x.copy(b = v) else x }) }, lines = 2)
            }
        }
    }
    OutlinedButton(onClick = { onChange(items + Pair2()) }, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.Add, null, Modifier.width(18.dp)); Text("Add", Modifier.padding(start = 8.dp)) }
}
