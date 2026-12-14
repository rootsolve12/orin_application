package app.orin.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.OrinApi
import app.orin.data.StaffApi
import kotlinx.serialization.json.JsonObject

private enum class APage(val title: String, val hint: String) {
    Overview("Overview", "Numbers across the platform"),
    CollegeRequests("College requests", "People asking to manage a college"),
    Colleges("Colleges", "Suspend or restore a college"),
    Flags("Reported events", "Reports waiting for review"),
    Users("Users and roles", "Find people and change roles"),
    Activity("Activity log", "What staff did and when"),
    Controls("Platform controls", "Maintenance and feature switches"),
    Health("System health", "Jobs, queues and size"),
    Incidents("Incidents", "Post and resolve status updates"),
}

/** Super-admin tools. Every action is checked again by the database, so only a super admin can complete one. */
@Composable
fun PlatformAdminApp(api: OrinApi, onExit: () -> Unit) {
    val staff = remember { StaffApi(api) }
    var page by remember { mutableStateOf<APage?>(null) }
    BackHandler { if (page != null) page = null else onExit() }
    StaffTheme {
        val p = page
        if (p == null) SubScreen("Platform admin", onBack = onExit) {
            APage.entries.forEach { a ->
                OrinCard(Modifier.fillMaxWidth().clickable { page = a }) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) { Text(a.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); Text(a.hint, style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = mutedColor())
                    }
                }
            }
        } else SubScreen(p.title, onBack = { page = null }) {
            when (p) {
                APage.Overview -> Overview(staff)
                APage.CollegeRequests -> CollegeRequests(staff)
                APage.Colleges -> Colleges(staff)
                APage.Flags -> Flags(staff)
                APage.Users -> UsersPage(staff)
                APage.Activity -> ActivityLog(staff)
                APage.Controls -> Controls(staff)
                APage.Health -> Health(staff)
                APage.Incidents -> Incidents(staff)
            }
        }
    }
}

@Composable
private fun CountRow(title: String, map: JsonObject?) {
    if (map == null) return
    Heading(title)
    map.keys.forEach { k -> Row(Modifier.fillMaxWidth()) { Text(label(k), Modifier.weight(1f)); Text(map.s(k).orEmpty(), fontWeight = FontWeight.SemiBold) } }
}

@Composable
private fun Overview(staff: StaffApi) {
    val stats = load(Unit) { staff.rpcRows("admin_platform_stats").firstOrNull() }
    val s = stats.value ?: run { LoadedText(stats); return }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Stat(s.s("registrations").orEmpty(), "Sign-ups", Modifier.weight(1f))
        Stat(s.s("registrations_30d").orEmpty(), "Last 30 days", Modifier.weight(1f))
        Stat(s.s("certificates").orEmpty(), "Certificates", Modifier.weight(1f))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Stat(s.s("open_tickets").orEmpty(), "Open tickets", Modifier.weight(1f))
        Stat(s.s("open_flags").orEmpty(), "Open reports", Modifier.weight(1f))
    }
    CountRow("Users by role", s.obj("users_by_role"))
    CountRow("Colleges", s.obj("colleges_by_status"))
    CountRow("Events by status", s.obj("events_by_status"))
}

@Composable
private fun CollegeRequests(staff: StaffApi) {
    val list = load(Unit) { staff.rows("college_admin_requests", "select" to "id,user_id,college_name,college_city,designation,proof_url,status,created_at", "order" to "created_at.desc") }
    val run = rememberRunner()
    RunnerMessages(run)
    val all = list.value ?: run { LoadedText(list); return }
    if (all.isEmpty()) Text("No requests.", color = mutedColor())
    all.forEach { r ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(r.s("college_name").orEmpty(), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); Text(listOfNotNull(r.s("college_city"), r.s("designation")).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                    StatusChip(if (r.s("status") == "rejected") "declined" else r.s("status").orEmpty())
                }
                r.s("proof_url")?.takeIf { it.isNotBlank() }?.let { Text("Proof: $it", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary) }
                if (r.s("status") == "pending") Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(enabled = !run.busy, onClick = { run.run("College admin approved.", after = list.reload) { staff.rpc("review_college_admin_request", "p_request" to r.s("id"), "p_approve" to true) } }) { Text("Approve") }
                    OutlinedButton(enabled = !run.busy, onClick = { run.run("Declined.", after = list.reload) { staff.rpc("review_college_admin_request", "p_request" to r.s("id"), "p_approve" to false) } }) { Text("Decline") }
                }
            }
        }
    }
}

@Composable
private fun Colleges(staff: StaffApi) {
    val list = load(Unit) { staff.rows("colleges", "select" to "id,name,city,status", "order" to "name") }
    val run = rememberRunner()
    var target by remember { mutableStateOf<JsonObject?>(null) }
    var reason by remember { mutableStateOf("") }
    RunnerMessages(run)
    val all = list.value ?: run { LoadedText(list); return }
    all.forEach { c ->
        val suspended = c.s("status") == "suspended"
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { Text(c.s("name").orEmpty(), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); Text(c.s("city").orEmpty(), style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                StatusChip(if (suspended) "suspended" else "active")
                TextButton(onClick = { target = c; reason = "" }) { Text(if (suspended) "Restore" else "Suspend", color = if (suspended) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error) }
            }
        }
    }
    target?.let { c ->
        val suspended = c.s("status") == "suspended"
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { target = null },
            title = { Text(if (suspended) "Restore ${c.s("name")}?" else "Suspend ${c.s("name")}?") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { Text(if (suspended) "Its events and people can use Orin again." else "Its events are hidden and no one can register until it is restored."); Field("Reason", reason, { reason = it }) } },
            confirmButton = { Button(enabled = reason.trim().length >= 3, onClick = { val id = c.s("id"); val r = reason; target = null; run.run("Done.", after = list.reload) { staff.rpc("set_college_status", "p_college" to id, "p_status" to if (suspended) "active" else "suspended", "p_reason" to r) } }) { Text(if (suspended) "Restore" else "Suspend") } },
            dismissButton = { TextButton(onClick = { target = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun Flags(staff: StaffApi) {
    val list = load(Unit) { staff.rows("event_flags", "select" to "id,event_id,reason,status,created_at", "order" to "created_at.desc") }
    val titles = load(list.value?.size) { val ids = list.value.orEmpty().mapNotNull { it.s("event_id") }.distinct(); if (ids.isEmpty()) emptyMap() else staff.rows("events", "select" to "id,title", "id" to "in.(${ids.joinToString(",")})").associate { it.s("id").orEmpty() to it.s("title").orEmpty() } }
    val run = rememberRunner()
    RunnerMessages(run)
    val all = list.value ?: run { LoadedText(list); return }
    if (all.isEmpty()) Text("No reports.", color = mutedColor())
    all.forEach { f ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) { Text(titles.value?.get(f.s("event_id")).orEmpty().ifBlank { "Event" }, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); StatusChip(f.s("status").orEmpty()) }
                Text(f.s("reason").orEmpty(), style = MaterialTheme.typography.bodyMedium)
                Text(shortWhen(f.s("created_at")), style = MaterialTheme.typography.labelSmall, color = mutedColor())
                if (f.s("status") == "open") Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(enabled = !run.busy, onClick = { run.run("Event unpublished.", after = list.reload) { staff.rpc("review_event_flag", "p_flag" to f.s("id"), "p_unpublish" to true) } }) { Text("Unpublish event") }
                    OutlinedButton(enabled = !run.busy, onClick = { run.run("Report dismissed.", after = list.reload) { staff.rpc("review_event_flag", "p_flag" to f.s("id"), "p_unpublish" to false) } }) { Text("Dismiss") }
                }
            }
        }
    }
}

@Composable
private fun UsersPage(staff: StaffApi) {
    var q by remember { mutableStateOf("") }
    var applied by remember { mutableStateOf("") }
    val list = load(applied) { staff.rpcRows("admin_users", "p_search" to applied.ifBlank { null }, "p_limit" to 100) }
    val run = rememberRunner()
    var target by remember { mutableStateOf<JsonObject?>(null) }
    var role by remember { mutableStateOf("student") }
    var reason by remember { mutableStateOf("") }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Field("Search by name or email", q, { q = it }, Modifier.weight(1f))
        Button(onClick = { applied = q }) { Text("Search") }
    }
    RunnerMessages(run)
    val all = list.value ?: run { LoadedText(list); return }
    all.forEach { u ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(u.s("full_name").orEmpty().ifBlank { "Unnamed" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Text(u.s("email").orEmpty(), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    Text(listOfNotNull(label(u.s("role").orEmpty()), u.s("college")).joinToString(" · "), style = MaterialTheme.typography.bodySmall)
                }
                TextButton(onClick = { target = u; role = u.s("role").orEmpty(); reason = "" }) { Text("Change role") }
            }
        }
    }
    target?.let { u ->
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { target = null },
            title = { Text("Change role for ${u.s("full_name").orEmpty()}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) { listOf("student", "organizer", "college_admin", "super_admin").forEach { r -> FilterChip(selected = role == r, onClick = { role = r }, label = { Text(label(r)) }) } }
                    Field("Reason", reason, { reason = it })
                }
            },
            confirmButton = { Button(enabled = reason.trim().length >= 3, onClick = { val id = u.s("id"); val rs = reason; val ro = role; target = null; run.run("Role changed.", after = list.reload) { staff.rpc("set_user_role", "p_user" to id, "p_role" to ro, "p_reason" to rs) } }) { Text("Change role") } },
            dismissButton = { TextButton(onClick = { target = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun ActivityLog(staff: StaffApi) {
    val list = load(Unit) { staff.rows("audit_log", "select" to "id,action,target_type,target_id,created_at", "order" to "created_at.desc", "limit" to "60") }
    val all = list.value ?: run { LoadedText(list); return }
    if (all.isEmpty()) Text("No activity yet.", color = mutedColor())
    all.forEach { a ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp)) {
                Text(a.s("action").orEmpty(), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text("${a.s("target_type").orEmpty()} · ${shortWhen(a.s("created_at"))}", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            }
        }
    }
}

@Composable
private fun Controls(staff: StaffApi) {
    val status = load(Unit) { staff.rpcRows("platform_status").firstOrNull() }
    val run = rememberRunner()
    var message by remember { mutableStateOf("") }
    LaunchedEffect(status.value) { message = status.value?.s("maintenance_message").orEmpty() }
    val s = status.value ?: run { LoadedText(status); return }
    val on = s.s("maintenance") == "true"
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { Text("Maintenance mode", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); Text("Everyone except super admins sees a maintenance page.", style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                Switch(checked = on, enabled = !run.busy, onCheckedChange = { v -> run.run(if (v) "Maintenance is on." else "Maintenance is off.", after = status.reload) { staff.rpc("admin_set_maintenance", "p_on" to v, "p_message" to message) } })
            }
            Field("Message shown to people", message, { message = it.take(300) }, lines = 2)
        }
    }
    Heading("Features")
    val flags = s.obj("flags")
    listOf("careers" to "Careers and opportunities", "circles" to "Groups (circles)").forEach { (k, name) ->
        OrinCard(Modifier.fillMaxWidth()) {
            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(name, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                Switch(checked = flags?.s(k) != "false", enabled = !run.busy, onCheckedChange = { v -> run.run("Saved.", after = status.reload) { staff.rpc("admin_set_flag", "p_flag" to k, "p_enabled" to v) } })
            }
        }
    }
    RunnerMessages(run)
}

@Composable
private fun Health(staff: StaffApi) {
    val h = load(Unit) { staff.rpcRows("admin_system_health").firstOrNull() }
    val s = h.value ?: run { LoadedText(h); return }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Stat(s.s("database_mb").orEmpty(), "Database MB", Modifier.weight(1f))
        Stat(s.s("notifications_24h").orEmpty(), "Alerts 24h", Modifier.weight(1f))
        Stat(s.s("audit_24h").orEmpty(), "Actions 24h", Modifier.weight(1f))
    }
    listOf(
        "Events awaiting approval" to s.s("events_awaiting_approval"),
        "Oldest approval (hours)" to s.s("oldest_approval_hours"),
        "Organizer requests pending" to s.s("organizer_requests_pending"),
        "College requests pending" to s.s("college_requests_pending"),
        "Open reports" to s.s("open_flags"),
        "Open tickets" to s.s("open_tickets"),
        "Unread notifications" to s.s("notifications_unread"),
        "Reminders sent (24h)" to s.s("reminders_sent_24h"),
        "Reminder job scheduled" to s.s("reminder_job_scheduled"),
        "Last reminder job status" to s.s("reminder_job_last_status"),
        "Last reminder job run" to s.s("reminder_job_last_run")?.let { shortWhen(it) },
    ).forEach { (k, v) -> Row(Modifier.fillMaxWidth().padding(vertical = 2.dp)) { Text(k, Modifier.weight(1f), color = mutedColor()); Text(v ?: "–", fontWeight = FontWeight.SemiBold) } }
}

@Composable
private fun Incidents(staff: StaffApi) {
    val list = load(Unit) { staff.rows("platform_incidents", "select" to "id,title,details,severity,status,started_at", "order" to "started_at.desc", "limit" to "30") }
    val run = rememberRunner()
    var title by remember { mutableStateOf("") }
    var details by remember { mutableStateOf("") }
    var severity by remember { mutableStateOf("minor") }
    Field("Headline", title, { title = it.take(140) })
    Field("Details", details, { details = it }, lines = 3)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { listOf("info", "minor", "major").forEach { v -> FilterChip(selected = severity == v, onClick = { severity = v }, label = { Text(label(v)) }) } }
    Button(enabled = title.trim().length >= 3 && !run.busy, onClick = { run.run("Posted.", after = { title = ""; details = ""; list.reload() }) { staff.insert("platform_incidents", "title" to title.trim(), "details" to details.trim().ifBlank { null }, "severity" to severity) } }, modifier = Modifier.fillMaxWidth()) { Text("Post incident") }
    RunnerMessages(run)
    list.value?.forEach { i ->
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) { Text(i.s("title").orEmpty(), Modifier.weight(1f), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); StatusChip(i.s("status").orEmpty()) }
                i.s("details")?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                if (i.s("status") != "resolved") TextButton(enabled = !run.busy, onClick = { run.run("Resolved.", after = list.reload) { staff.update("platform_incidents", arrayOf("status" to "resolved", "resolved_at" to java.time.OffsetDateTime.now().toString()), "id" to "eq.${i.s("id")}") } }) { Text("Mark resolved") }
            }
        }
    }
}
