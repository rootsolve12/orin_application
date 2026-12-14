package app.orin.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.UploadFile
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.ApiException
import app.orin.data.OrinApi
import app.orin.data.StaffApi
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.ZoneOffset

private val TASK_STATES = listOf("todo" to "To do", "in_progress" to "In progress", "review" to "Review", "done" to "Done")
private val PRIORITIES = listOf("low" to "Low", "medium" to "Medium", "high" to "High")

private class Member(val id: String, val name: String)
private class TeamInfo(val name: String, val joinCode: String, val eventTitle: String, val members: List<Member>)
private class TaskItem(val id: String, val title: String, val notes: String, val status: String, val priority: String, val assignee: String?, val due: String?)

private suspend fun loadTeam(s: StaffApi, id: String): TeamInfo {
    val t = s.rows("teams", "select" to "name,join_code,events(title)", "id" to "eq.$id").firstOrNull()
    val ids = s.rows("team_members", "select" to "user_id", "team_id" to "eq.$id").mapNotNull { it.s("user_id") }
    val names = if (ids.isEmpty()) emptyMap() else s.rows("profiles", "select" to "id,full_name", "id" to "in.(${ids.joinToString(",")})")
        .associate { (it.s("id") ?: "") to (it.s("full_name")?.ifBlank { null } ?: "Teammate") }
    return TeamInfo(
        t?.s("name") ?: "Team",
        t?.s("join_code").orEmpty(),
        t?.obj("events")?.s("title").orEmpty(),
        ids.map { Member(it, names[it] ?: "Teammate") },
    )
}

private suspend fun loadTasks(s: StaffApi, id: String): List<TaskItem> =
    s.rows("team_tasks", "select" to "id,title,notes,status,priority,assignee_id,due_on", "team_id" to "eq.$id", "order" to "created_at.asc").map {
        TaskItem(it.s("id").orEmpty(), it.s("title").orEmpty(), it.s("notes").orEmpty(), it.s("status") ?: "todo", it.s("priority") ?: "medium", it.s("assignee_id"), it.s("due_on"))
    }

/** A team's shared space: overview, task board, chat and files. Every rule is enforced by RLS on the server. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TeamSpaceScreen(api: OrinApi, teamId: String, title: String, onBack: () -> Unit) {
    val staff = remember { StaffApi(api) }
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val info = load(teamId) { loadTeam(staff, teamId) }
    val tasks = load(teamId) { loadTasks(staff, teamId) }
    Scaffold(topBar = {
        TopAppBar(title = { Text(title, maxLines = 1) }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } })
    }) { pad ->
        Column(Modifier.padding(pad).fillMaxSize()) {
            ScrollableTabRow(selectedTabIndex = tab, edgePadding = 0.dp) {
                listOf("Overview", "Tasks", "Chat", "Files").forEachIndexed { i, label -> Tab(selected = tab == i, onClick = { tab = i }, text = { Text(label, maxLines = 1) }) }
            }
            val team = info.value
            if (team == null) {
                Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                    if (info.error != null) Text(info.error, color = MaterialTheme.colorScheme.error) else CircularProgressIndicator()
                }
            } else when (tab) {
                0 -> OverviewTab(api, staff, teamId, team, tasks.value, onOpenTasks = { tab = 1 })
                1 -> TasksTab(api.userId, staff, teamId, team, tasks)
                2 -> ChatTab(api, staff, teamId, team)
                else -> FilesTab(api, staff, teamId, team)
            }
        }
    }
}

@Composable
private fun OverviewTab(api: OrinApi, staff: StaffApi, teamId: String, team: TeamInfo, tasks: List<TaskItem>?, onOpenTasks: () -> Unit) {
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    var copied by remember { mutableStateOf(false) }
    val activity = load(teamId) { staff.rows("team_activity", "select" to "kind,subject,created_at", "team_id" to "eq.$teamId", "order" to "created_at.desc", "limit" to "12") }
    val done = tasks?.count { it.status == "done" } ?: 0
    val total = tasks?.size ?: 0
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(team.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                if (team.eventTitle.isNotBlank()) Text(team.eventTitle, style = MaterialTheme.typography.bodyMedium, color = mutedColor())
            }
        }
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Invite teammates", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text("Share this code. They choose Join with a code when they register.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                Text(team.joinCode, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, letterSpacing = androidx.compose.ui.unit.TextUnit(4f, androidx.compose.ui.unit.TextUnitType.Sp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { clipboard.setText(AnnotatedString(team.joinCode)); copied = true }) {
                        Icon(Icons.Default.ContentCopy, null, Modifier.padding(end = 6.dp)); Text(if (copied) "Copied" else "Copy")
                    }
                    FilledTonalButton(onClick = {
                        val send = Intent(Intent.ACTION_SEND).setType("text/plain")
                            .putExtra(Intent.EXTRA_TEXT, "Join my team \"${team.name}\" on Orin. Use the team code ${team.joinCode} when you register.")
                        runCatching { context.startActivity(Intent.createChooser(send, "Invite teammates").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                    }) { Icon(Icons.Default.Share, null, Modifier.padding(end = 6.dp)); Text("Share") }
                }
            }
        }
        OrinCard(Modifier.fillMaxWidth().clickable(onClick = onOpenTasks)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Progress", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                if (tasks == null) LinearProgressIndicator(Modifier.fillMaxWidth())
                else if (total == 0) Text("No tasks yet. Add the first one from the Tasks tab.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                else {
                    LinearProgressIndicator(progress = { done.toFloat() / total }, Modifier.fillMaxWidth())
                    Text("$done of $total tasks done", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                }
            }
        }
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Members · ${team.members.size}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                team.members.forEach { Text(it.name, style = MaterialTheme.typography.bodyMedium) }
            }
        }
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Recent activity", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                val rows = activity.value
                if (rows == null) Text("Loading…", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                else if (rows.isEmpty()) Text("Nothing yet.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                else rows.forEach {
                    val verb = when (it.s("kind")) { "joined" -> "joined"; "task_created" -> "added task"; "task_done" -> "finished"; "file_uploaded" -> "uploaded"; else -> "updated" }
                    Text("$verb · ${it.s("subject").orEmpty()}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TasksTab(uid: String?, staff: StaffApi, teamId: String, team: TeamInfo, tasks: Loaded<List<TaskItem>>) {
    var filter by remember { mutableStateOf("all") }
    var editing by remember { mutableStateOf<TaskItem?>(null) }
    var creating by remember { mutableStateOf(false) }
    val list = tasks.value
    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).horizontalScrollCompat(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (listOf("all" to "All") + TASK_STATES).forEach { (v, name) ->
                    val n = if (v == "all") list?.size ?: 0 else list?.count { it.status == v } ?: 0
                    FilterChip(selected = filter == v, onClick = { filter = v }, label = { Text("$name · $n", maxLines = 1) })
                }
            }
            when {
                list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { if (tasks.error != null) Text(tasks.error, color = MaterialTheme.colorScheme.error) else CircularProgressIndicator() }
                list.isEmpty() -> EmptyState(Icons.Default.Add, "No tasks yet", "Split the work. Add a task and give it an owner and a due date.", "New task") { creating = true }
                else -> {
                    val shown = list.filter { filter == "all" || it.status == filter }
                    LazyColumn(contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(shown, key = { it.id }) { t ->
                            OrinCard(Modifier.fillMaxWidth().clickable { editing = t }) {
                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(t.title, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
                                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        StatusChip(t.status)
                                        val (bg, fg) = when (t.priority) { "high" -> DangerBg to DangerFg; "low" -> NeutralBg to NeutralFg; else -> WarningBg to WarningFg }
                                        Chip(t.priority.replaceFirstChar { it.uppercase() }, bg, fg)
                                    }
                                    val bits = listOfNotNull(
                                        t.assignee?.let { id -> team.members.firstOrNull { it.id == id }?.name },
                                        t.due?.let { "Due $it" },
                                    )
                                    if (bits.isNotEmpty()) Text(bits.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                                }
                            }
                        }
                    }
                }
            }
        }
        FloatingActionButton(onClick = { creating = true }, modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp)) { Icon(Icons.Default.Add, "New task") }
    }
    if (creating || editing != null) {
        TaskSheet(uid, staff, teamId, team, editing, onClose = { creating = false; editing = null }, onSaved = { tasks.reload() })
    }
}

/** Lets a row of chips scroll sideways on narrow phones. */
@Composable
private fun Modifier.horizontalScrollCompat(): Modifier = this.horizontalScroll(rememberScrollState())

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TaskSheet(uid: String?, staff: StaffApi, teamId: String, team: TeamInfo, task: TaskItem?, onClose: () -> Unit, onSaved: () -> Unit) {
    var title by remember { mutableStateOf(task?.title.orEmpty()) }
    var notes by remember { mutableStateOf(task?.notes.orEmpty()) }
    var status by remember { mutableStateOf(task?.status ?: "todo") }
    var priority by remember { mutableStateOf(task?.priority ?: "medium") }
    var assignee by remember { mutableStateOf(task?.assignee) }
    var due by remember { mutableStateOf(task?.due) }
    var picking by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val run = rememberRunner()
    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 24.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(if (task == null) "New task" else "Edit task", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
            Field("Task", title, { title = it })
            Field("Notes (optional)", notes, { notes = it }, lines = 3)
            Text("Status", style = MaterialTheme.typography.labelLarge)
            Row(Modifier.horizontalScrollCompat(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TASK_STATES.forEach { (v, n) -> FilterChip(selected = status == v, onClick = { status = v }, label = { Text(n, maxLines = 1) }) }
            }
            Text("Priority", style = MaterialTheme.typography.labelLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PRIORITIES.forEach { (v, n) -> FilterChip(selected = priority == v, onClick = { priority = v }, label = { Text(n) }) }
            }
            Text("Assigned to", style = MaterialTheme.typography.labelLarge)
            Row(Modifier.horizontalScrollCompat(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = assignee == null, onClick = { assignee = null }, label = { Text("Nobody") })
                team.members.forEach { m -> FilterChip(selected = assignee == m.id, onClick = { assignee = m.id }, label = { Text(m.name, maxLines = 1) }) }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { picking = true }) { Text(due?.let { "Due $it" } ?: "Set due date") }
                if (due != null) TextButton(onClick = { due = null }) { Text("Clear") }
            }
            RunnerMessages(run)
            Button(
                enabled = title.isNotBlank() && !run.busy,
                modifier = Modifier.fillMaxWidth(),
                onClick = {
                    run.run(after = { onSaved(); onClose() }) {
                        if (task == null) {
                            staff.insert("team_tasks", "team_id" to teamId, "title" to title.trim(), "notes" to notes.trim().ifBlank { null }, "status" to status, "priority" to priority, "assignee_id" to assignee, "due_on" to due, "created_by" to uid)
                        } else {
                            staff.update("team_tasks", arrayOf("title" to title.trim(), "notes" to notes.trim().ifBlank { null }, "status" to status, "priority" to priority, "assignee_id" to assignee, "due_on" to due), "id" to "eq.${task.id}")
                        }
                    }
                },
            ) { Text(if (task == null) "Add task" else "Save") }
            if (task != null) TextButton(onClick = { confirmDelete = true }, modifier = Modifier.fillMaxWidth()) { Text("Delete task", color = MaterialTheme.colorScheme.error) }
        }
    }
    if (picking) {
        val state = rememberDatePickerState(initialSelectedDateMillis = due?.let { runCatching { LocalDate.parse(it).atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli() }.getOrNull() })
        DatePickerDialog(
            onDismissRequest = { picking = false },
            confirmButton = { TextButton(onClick = { state.selectedDateMillis?.let { due = java.time.Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }; picking = false }) { Text("OK") } },
            dismissButton = { TextButton(onClick = { picking = false }) { Text("Cancel") } },
        ) { DatePicker(state = state) }
    }
    if (confirmDelete && task != null) {
        Confirm("Delete this task?", "It disappears for everyone on the team.", "Delete", onDismiss = { confirmDelete = false }) {
            run.run(after = { onSaved(); onClose() }) { staff.delete("team_tasks", "id" to "eq.${task.id}") }
        }
    }
}

private class Msg(val id: String, val author: String?, val body: String, val at: String)

@Composable
private fun ChatTab(api: OrinApi, staff: StaffApi, teamId: String, team: TeamInfo) {
    var messages by remember { mutableStateOf<List<Msg>?>(null) }
    var channelId by remember { mutableStateOf<String?>(null) }
    var draft by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var tick by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()
    val me = api.userId
    LaunchedEffect(teamId, tick) {
        while (true) {
            try {
                val ch = channelId ?: api.generalChannel(teamId)?.id
                channelId = ch
                if (ch != null) {
                    val next = staff.rows("team_messages", "select" to "id,author_id,body,created_at", "channel_id" to "eq.$ch", "order" to "created_at.asc", "limit" to "200")
                        .map { Msg(it.s("id").orEmpty(), it.s("author_id"), it.s("body").orEmpty(), it.s("created_at").orEmpty()) }
                    if (next.size != messages?.size) messages = next else if (messages == null) messages = next
                } else if (messages == null) messages = emptyList()
                error = null
            } catch (e: Exception) { error = friendly(e) }
            delay(5000)
        }
    }
    val count = messages?.size ?: 0
    LaunchedEffect(count) { if (count > 0) listState.animateScrollToItem(count - 1) }
    Column(Modifier.fillMaxSize().imePadding()) {
        val list = messages
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when {
                list == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { if (error != null) Text(error!!, color = MaterialTheme.colorScheme.error) else CircularProgressIndicator() }
                list.isEmpty() -> EmptyState(Icons.AutoMirrored.Filled.Send, "No messages yet", "Say hello to your team. Everyone on the team sees this chat.")
                else -> LazyColumn(state = listState, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(list, key = { it.id }) { m ->
                        val mine = m.author == me
                        Column(Modifier.fillMaxWidth(), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
                            if (!mine) Text(team.members.firstOrNull { it.id == m.author }?.name ?: "Teammate", style = MaterialTheme.typography.labelSmall, color = mutedColor())
                            androidx.compose.material3.Surface(
                                shape = MaterialTheme.shapes.medium,
                                color = if (mine) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                            ) { Text(m.body, Modifier.padding(horizontal = 12.dp, vertical = 8.dp), style = MaterialTheme.typography.bodyMedium) }
                        }
                    }
                }
            }
        }
        error?.takeIf { messages != null }?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 16.dp)) }
        Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(value = draft, onValueChange = { draft = it }, placeholder = { Text("Message your team") }, modifier = Modifier.weight(1f), maxLines = 4)
            IconButton(
                enabled = draft.isNotBlank() && channelId != null,
                onClick = {
                    val text = draft
                    scope.launch {
                        try { api.sendTeamMessage(teamId, channelId!!, text); draft = ""; tick++ } catch (e: Exception) { error = friendly(e) }
                    }
                },
            ) { Icon(Icons.AutoMirrored.Filled.Send, "Send", tint = MaterialTheme.colorScheme.primary) }
        }
    }
}

private class TeamFileItem(val id: String, val name: String, val path: String, val size: Long, val by: String?)

@Composable
private fun FilesTab(api: OrinApi, staff: StaffApi, teamId: String, team: TeamInfo) {
    val files = load(teamId) {
        staff.rows("team_files", "select" to "id,name,path,size_bytes,uploaded_by", "team_id" to "eq.$teamId", "order" to "created_at.desc")
            .map { TeamFileItem(it.s("id").orEmpty(), it.s("name").orEmpty(), it.s("path").orEmpty(), it.s("size_bytes")?.toLongOrNull() ?: 0L, it.s("uploaded_by")) }
    }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf<TeamFileItem?>(null) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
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
                    val bytes = withContext(Dispatchers.IO) { resolver.openInputStream(uri)?.use { it.readBytes() } } ?: throw ApiException("Could not read that file.")
                    api.uploadTeamFile(teamId, name, mime, bytes)
                    message = null; files.reload()
                } catch (e: Exception) { message = friendly(e) }
                busy = false
            }
        }
    }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Shared with the team", style = MaterialTheme.typography.bodyMedium, color = mutedColor())
            FilledTonalButton(enabled = !busy, onClick = { picker.launch(arrayOf("*/*")) }) { Icon(Icons.Default.UploadFile, null, Modifier.padding(end = 6.dp)); Text("Upload") }
        }
        message?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor(), modifier = Modifier.padding(horizontal = 16.dp)) }
        val list = files.value
        when {
            list == null -> Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { if (files.error != null) Text(files.error, color = MaterialTheme.colorScheme.error) else CircularProgressIndicator() }
            list.isEmpty() -> Box(Modifier.weight(1f)) { EmptyState(Icons.Default.Folder, "No files yet", "Upload briefs, slides and drafts so everyone has the latest.") }
            else -> LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(list, key = { it.id }) { f ->
                    OrinCard(Modifier.fillMaxWidth().clickable {
                        scope.launch { try { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(api.teamFileUrl(f.path)))) } catch (e: Exception) { message = friendly(e) } }
                    }) {
                        Row(Modifier.padding(start = 16.dp, top = 8.dp, bottom = 8.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(f.name, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium, maxLines = 1)
                                val who = team.members.firstOrNull { it.id == f.by }?.name
                                Text(listOfNotNull(sizeText(f.size), who).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                            }
                            IconButton(onClick = { deleting = f }) { Icon(Icons.Default.Delete, "Delete ${f.name}", tint = mutedColor()) }
                        }
                    }
                }
            }
        }
    }
    deleting?.let { f ->
        Confirm("Delete ${f.name}?", "It is removed for everyone on the team.", "Delete", onDismiss = { deleting = null }) {
            scope.launch { try { api.deleteTeamFile(f.id, f.path); files.reload() } catch (e: Exception) { message = friendly(e) } }
        }
    }
}
