package app.orin.ui

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import app.orin.data.OrinApi
import app.orin.data.StaffApi
import kotlinx.serialization.json.JsonObject

private enum class CPage(val title: String, val hint: String) {
    Approvals("Event approvals", "Waiting, live and past events"),
    Requests("Organizer requests", "People asking to host events"),
    Organizers("Organizers", "Who can host for your college"),
    Students("Students", "Activity at a glance"),
    Departments("Departments", "Group students and events"),
    Achievements("Check achievements", "Verify what students claim"),
    Reports("Report builder", "Export and save reports"),
    Institution("Institution profile", "Name, city and logo"),
}

/** The college admin's area: a dashboard, then one page per job. */
@Composable
fun CollegeAdminApp(api: OrinApi, onExit: () -> Unit) {
    val staff = remember { StaffApi(api) }
    var page by remember { mutableStateOf<CPage?>(null) }
    BackHandler { if (page != null) page = null else onExit() }
    StaffTheme {
        val p = page
        if (p == null) CollegeDashboard(staff, onExit) { page = it }
        else SubScreen(p.title, onBack = { page = null }) {
            when (p) {
                CPage.Approvals -> Approvals(staff)
                CPage.Requests -> OrganizerRequests(staff)
                CPage.Organizers -> OrganizersPage(staff)
                CPage.Students -> StudentsPage(staff)
                CPage.Departments -> DepartmentsPage(staff)
                CPage.Achievements -> AchievementsCheck(staff)
                CPage.Reports -> ReportBuilder(staff)
                CPage.Institution -> InstitutionProfile(staff)
            }
        }
    }
}

@Composable
private fun CollegeDashboard(staff: StaffApi, onExit: () -> Unit, open: (CPage) -> Unit) {
    val college = load(Unit) { staff.myCollegeId()?.let { id -> staff.rows("colleges", "select" to "id,name,city", "id" to "eq.$id").firstOrNull() } }
    val events = load(Unit) { staff.rows("events", "select" to "id,status") }
    val requests = load(Unit) { staff.rows("organizer_requests", "select" to "id", "status" to "eq.pending") }
    val students = load(Unit) { staff.rpcRows("college_students") }
    SubScreen(college.value?.s("name") ?: "College", onBack = onExit) {
        val ev = events.value.orEmpty()
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Stat("${ev.count { it.s("status") == "pending_approval" }}", "To approve", Modifier.weight(1f))
            Stat("${ev.count { it.s("status") in setOf("published", "in_progress", "registration_closed") }}", "Live", Modifier.weight(1f))
            Stat("${requests.value?.size ?: 0}", "Requests", Modifier.weight(1f))
            Stat("${students.value?.size ?: 0}", "Students", Modifier.weight(1f))
        }
        college.value?.s("city")?.let { Text(it, color = mutedColor()) }
        CPage.entries.forEach { p ->
            OrinCard(Modifier.fillMaxWidth().clickable { open(p) }) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(p.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); Text(p.hint, style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                    Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = mutedColor())
                }
            }
        }
    }
}

@Composable
private fun Approvals(staff: StaffApi) {
    val events = load(Unit) { staff.rows("events", "select" to "id,title,status,starts_at,category", "status" to "neq.draft", "order" to "starts_at.desc.nullslast") }
    val run = rememberRunner()
    var tab by remember { mutableStateOf(0) }
    var sendBack by remember { mutableStateOf<JsonObject?>(null) }
    var note by remember { mutableStateOf("") }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { listOf("Waiting", "Live", "Past").forEachIndexed { i, t -> FilterChip(selected = tab == i, onClick = { tab = i }, label = { Text(t) }) } }
    RunnerMessages(run)
    val all = events.value ?: run { LoadedText(events); return }
    val shown = all.filter {
        when (tab) {
            0 -> it.s("status") == "pending_approval"
            1 -> it.s("status") in setOf("published", "in_progress", "registration_closed")
            else -> it.s("status") in setOf("completed", "archived")
        }
    }
    if (shown.isEmpty()) Text("Nothing here.", color = mutedColor())
    shown.forEach { e ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(e.s("title").orEmpty(), Modifier.weight(1f), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    StatusChip(e.s("status").orEmpty())
                }
                Text(shortWhen(e.s("starts_at")), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                if (tab == 0) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(enabled = !run.busy, onClick = { run.run("Approved and published.", after = events.reload) { staff.rpc("transition_event_status", "p_event" to e.s("id"), "p_to" to "published") } }) { Text("Approve") }
                    OutlinedButton(enabled = !run.busy, onClick = { sendBack = e; note = "" }) { Text("Send back") }
                }
            }
        }
    }
    sendBack?.let { e ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { sendBack = null },
            title = { Text("Send back to the organizer?") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { Text("Tell them what to change."); Field("Note", note, { note = it }, lines = 3) } },
            confirmButton = { Button(enabled = note.isNotBlank(), onClick = { val id = e.s("id"); val n = note; sendBack = null; run.run("Sent back.", after = events.reload) { staff.rpc("transition_event_status", "p_event" to id, "p_to" to "draft", "p_note" to n) } }) { Text("Send back") } },
            dismissButton = { TextButton(onClick = { sendBack = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun OrganizerRequests(staff: StaffApi) {
    val reqs = load(Unit) { staff.rows("organizer_requests", "select" to "id,user_id,club_name,reason,status,created_at", "order" to "created_at.desc") }
    val names = load(reqs.value?.size) { val ids = reqs.value.orEmpty().mapNotNull { it.s("user_id") }.distinct(); if (ids.isEmpty()) emptyMap() else staff.rows("profiles", "select" to "id,full_name", "id" to "in.(${ids.joinToString(",")})").associate { it.s("id").orEmpty() to it.s("full_name").orEmpty() } }
    val run = rememberRunner()
    RunnerMessages(run)
    val all = reqs.value ?: run { LoadedText(reqs); return }
    if (all.isEmpty()) Text("No requests yet.", color = mutedColor())
    all.forEach { r ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(names.value?.get(r.s("user_id")).orEmpty().ifBlank { "Student" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); Text(r.s("club_name").orEmpty(), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary) }
                    StatusChip(if (r.s("status") == "rejected") "declined" else r.s("status").orEmpty())
                }
                r.s("reason")?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                if (r.s("status") == "pending") Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(enabled = !run.busy, onClick = { run.run("Organizer approved.", after = reqs.reload) { staff.rpc("review_organizer_request", "p_request" to r.s("id"), "p_approve" to true) } }) { Text("Approve") }
                    OutlinedButton(enabled = !run.busy, onClick = { run.run("Request declined.", after = reqs.reload) { staff.rpc("review_organizer_request", "p_request" to r.s("id"), "p_approve" to false) } }) { Text("Decline") }
                }
            }
        }
    }
}

@Composable
private fun OrganizersPage(staff: StaffApi) {
    val list = load(Unit) { staff.rows("profiles", "select" to "id,full_name,headline", "role" to "eq.organizer", "order" to "full_name") }
    val run = rememberRunner()
    var revoke by remember { mutableStateOf<JsonObject?>(null) }
    var reason by remember { mutableStateOf("") }
    RunnerMessages(run)
    val all = list.value ?: run { LoadedText(list); return }
    if (all.isEmpty()) Text("No organizers yet. Approve a request to add one.", color = mutedColor())
    all.forEach { p ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { Text(p.s("full_name").orEmpty().ifBlank { "Organizer" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); p.s("headline")?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor()) } }
                TextButton(onClick = { revoke = p; reason = "" }) { Text("Revoke", color = MaterialTheme.colorScheme.error) }
            }
        }
    }
    revoke?.let { p ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { revoke = null },
            title = { Text("Remove organizer access?") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { Text("${p.s("full_name").orEmpty()} goes back to being a student. Their events stay."); Field("Reason", reason, { reason = it }) } },
            confirmButton = { Button(enabled = reason.trim().length >= 3, onClick = { val id = p.s("id"); val r = reason; revoke = null; run.run("Access removed.", after = list.reload) { staff.rpc("revoke_organizer", "p_user" to id, "p_reason" to r) } }) { Text("Remove access") } },
            dismissButton = { TextButton(onClick = { revoke = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun StudentsPage(staff: StaffApi) {
    val list = load(Unit) { staff.rpcRows("college_students") }
    var q by remember { mutableStateOf("") }
    Field("Search students", q, { q = it })
    val all = list.value ?: run { LoadedText(list); return }
    val shown = all.filter { q.isBlank() || it.s("full_name").orEmpty().contains(q, true) }
    Text("${shown.size} students", style = MaterialTheme.typography.labelLarge, color = mutedColor())
    shown.forEach { s ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(s.s("full_name").orEmpty().ifBlank { "Unnamed" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                s.s("headline")?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor(), maxLines = 1, overflow = TextOverflow.Ellipsis) }
                Text("${s.n("joined_events")} joined · ${s.n("attended_events")} attended · ${s.n("certificates")} certificates", style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
private fun DepartmentsPage(staff: StaffApi) {
    val list = load(Unit) { staff.rpcRows("department_rollup") }
    val run = rememberRunner()
    var name by remember { mutableStateOf("") }
    Field("New department", name, { name = it })
    Button(enabled = name.isNotBlank() && !run.busy, onClick = {
        run.run("Added.", after = { name = ""; list.reload() }) { val c = staff.myCollegeId() ?: error("No college"); staff.insert("departments", "college_id" to c, "name" to name.trim()) }
    }, modifier = Modifier.fillMaxWidth()) { Text("Add department") }
    RunnerMessages(run)
    val all = list.value ?: run { LoadedText(list); return }
    if (all.isEmpty()) Text("No departments yet.", color = mutedColor())
    all.forEach { d ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(d.s("name").orEmpty(), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Text("${d.n("students")} students · ${d.n("events")} events · ${d.n("certificates")} certificates", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                }
                IconButton(enabled = !run.busy, onClick = { run.run(after = list.reload) { staff.delete("departments", "id" to "eq.${d.s("id")}") } }) { Icon(Icons.Default.Delete, "Remove department") }
            }
        }
    }
}

@Composable
private fun AchievementsCheck(staff: StaffApi) {
    val list = load(Unit) { staff.rows("achievements", "select" to "id,user_id,title,kind,issuer,link,status,details", "status" to "eq.pending", "order" to "created_at.desc") }
    val run = rememberRunner()
    val context = LocalContext.current
    RunnerMessages(run)
    val all = list.value ?: run { LoadedText(list); return }
    if (all.isEmpty()) Text("Nothing waiting to be checked.", color = mutedColor())
    all.forEach { a ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(a.s("title").orEmpty(), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text(listOfNotNull(a.s("kind")?.let { label(it) }, a.s("issuer")).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                a.s("details")?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                a.s("link")?.takeIf { it.startsWith("http") }?.let { l -> TextButton(onClick = { runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(l)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }) { Text("Open proof") } }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(enabled = !run.busy, onClick = { run.run("Verified.", after = list.reload) { staff.rpc("review_achievement", "p_id" to a.s("id"), "p_approve" to true) } }) { Text("Verify") }
                    OutlinedButton(enabled = !run.busy, onClick = { run.run("Rejected.", after = list.reload) { staff.rpc("review_achievement", "p_id" to a.s("id"), "p_approve" to false) } }) { Text("Reject") }
                }
            }
        }
    }
}

@Composable
private fun ReportBuilder(staff: StaffApi) {
    var dataset by remember { mutableStateOf("events") }
    var search by remember { mutableStateOf("") }
    val data = load(dataset) {
        when (dataset) {
            "events" -> staff.rows("events", "select" to "title,category,mode,status,starts_at,capacity", "order" to "starts_at.desc.nullslast")
            "students" -> staff.rpcRows("college_students")
            else -> staff.rpcRows("department_rollup")
        }
    }
    val saved = load(Unit) { staff.rows("saved_reports", "select" to "id,name,dataset,search", "order" to "name") }
    val run = rememberRunner()
    var name by remember { mutableStateOf("") }
    val context = LocalContext.current
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) { listOf("events", "students", "departments").forEach { d -> FilterChip(selected = dataset == d, onClick = { dataset = d }, label = { Text(label(d)) }) } }
    Field("Filter rows", search, { search = it })
    val rows = data.value.orEmpty().filter { r -> search.isBlank() || r.values.any { (it as? kotlinx.serialization.json.JsonPrimitive)?.content?.contains(search, true) == true } }
    val cols = rows.firstOrNull()?.keys?.filter { it != "id" }.orEmpty()
    Text("${rows.size} rows · ${cols.size} columns", color = mutedColor())
    OutlinedButton(enabled = rows.isNotEmpty(), onClick = {
        val text = buildString {
            appendLine(cols.joinToString(",") { "\"$it\"" })
            rows.forEach { r -> appendLine(cols.joinToString(",") { c -> "\"" + (r.s(c) ?: "").replace("\"", "\"\"") + "\"" }) }
        }
        val send = Intent(Intent.ACTION_SEND).setType("text/csv").putExtra(Intent.EXTRA_SUBJECT, "$dataset report").putExtra(Intent.EXTRA_TEXT, text)
        runCatching { context.startActivity(Intent.createChooser(send, "Export CSV").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }, modifier = Modifier.fillMaxWidth()) { Text("Export CSV") }
    Field("Save this view as", name, { name = it.take(80) })
    Button(enabled = name.trim().length >= 2 && !run.busy, onClick = {
        run.run("Saved.", after = { name = ""; saved.reload() }) { val c = staff.myCollegeId() ?: error("No college"); staff.insert("saved_reports", "college_id" to c, "name" to name.trim(), "dataset" to dataset, "search" to search) }
    }, modifier = Modifier.fillMaxWidth()) { Text("Save report") }
    RunnerMessages(run)
    Heading("Saved reports")
    saved.value?.forEach { r ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).clickable { dataset = r.s("dataset").orEmpty().ifBlank { "events" }; search = r.s("search").orEmpty() }) { Text(r.s("name").orEmpty(), style = MaterialTheme.typography.titleSmall); Text("${label(r.s("dataset").orEmpty())} · tap to open", style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                IconButton(onClick = { run.run(after = saved.reload) { staff.delete("saved_reports", "id" to "eq.${r.s("id")}") } }) { Icon(Icons.Default.Delete, "Delete report") }
            }
        }
    }
}

@Composable
private fun InstitutionProfile(staff: StaffApi) {
    val college = load(Unit) { staff.myCollegeId()?.let { id -> staff.rows("colleges", "select" to "id,name,city,logo_url", "id" to "eq.$id").firstOrNull() } }
    val run = rememberRunner()
    var name by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var logo by remember { mutableStateOf("") }
    androidx.compose.runtime.LaunchedEffect(college.value) { college.value?.let { name = it.s("name").orEmpty(); city = it.s("city").orEmpty(); logo = it.s("logo_url").orEmpty() } }
    val c = college.value ?: run { LoadedText(college); return }
    Field("College name", name, { name = it })
    Field("City", city, { city = it })
    Field("Logo link", logo, { logo = it }, hint = "A link to a square logo image.")
    Button(enabled = name.isNotBlank() && !run.busy, onClick = {
        run.run("Saved.", after = college.reload) { staff.update("colleges", arrayOf("name" to name.trim(), "city" to city.trim().ifBlank { null }, "logo_url" to logo.trim().ifBlank { null }), "id" to "eq.${c.s("id")}") }
    }, modifier = Modifier.fillMaxWidth()) { Text("Save changes") }
    RunnerMessages(run)
}
