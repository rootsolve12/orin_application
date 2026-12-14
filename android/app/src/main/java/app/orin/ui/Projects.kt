package app.orin.ui

import android.content.Intent
import android.net.Uri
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.clickable
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.UploadFile
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.ApiException
import app.orin.data.OrinApi
import app.orin.data.ProjectFileRow
import app.orin.data.ProjectPatch
import app.orin.data.ProjectRow
import app.orin.data.ProjectVersionRow
import app.orin.data.RoundSummary
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private fun skillsOf(text: String) = text.split(',').map { it.trim() }.filter { it.isNotEmpty() }.distinct().take(20)

/** Your projects across events: files, versions and submissions. */
@Composable
internal fun ProjectsTab(api: OrinApi) {
    var projects by remember { mutableStateOf<List<ProjectRow>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var open by remember { mutableStateOf<String?>(null) }
    var creating by remember { mutableStateOf(false) }
    var reload by remember { mutableStateOf(0) }
    LaunchedEffect(reload) {
        try { projects = api.projects() } catch (e: Exception) { error = friendly(e) }
    }
    androidx.activity.compose.BackHandler(enabled = open != null || creating) { if (creating) creating = false else { open = null; reload++ } }
    val id = open
    when {
        id != null -> ProjectDetail(api, id, onBack = { open = null; reload++ })
        creating -> NewProjectScreen(api, onBack = { creating = false }, onCreated = { creating = false; reload++; open = it })
        else -> Column(Modifier.fillMaxSize()) {
            Text("Your projects across events: files, versions and submissions.", style = MaterialTheme.typography.bodyMedium, color = mutedColor(), modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 12.dp))
            val list = projects
            when {
                error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
                list == null -> Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                list.isEmpty() -> Box(Modifier.weight(1f)) { EmptyState(Icons.Default.Folder, "No projects yet", "Create one to keep files, versions and submissions in one place.") }
                else -> LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(list, key = { it.id }) { p ->
                        OrinCard(Modifier.fillMaxWidth().clickable { open = p.id }) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(p.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                                p.pitch?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor()) }
                                if (p.eventId != null) Chip("Linked to an event", MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer)
                            }
                        }
                    }
                }
            }
            Button(onClick = { creating = true }, modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                Icon(Icons.Default.Add, null, Modifier.size(18.dp))
                Text("New project", modifier = Modifier.padding(start = 8.dp))
            }
        }
    }
}

@Composable
private fun TopBar(title: String, onBack: () -> Unit) {
    Row(Modifier.padding(start = 4.dp, top = 8.dp, end = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
        Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, maxLines = 1)
    }
}

@Composable
private fun NewProjectScreen(api: OrinApi, onBack: () -> Unit, onCreated: (String) -> Unit) {
    var name by remember { mutableStateOf("") }
    var pitch by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var skills by remember { mutableStateOf("") }
    var teamId by remember { mutableStateOf<String?>(null) }
    var teams by remember { mutableStateOf<List<Pair<String, String>>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) {
        runCatching {
            val regs = api.myRegistrations().filter { it.teamId != null }
            val names = api.teamNames(regs.mapNotNull { it.teamId }.distinct())
            teams = regs.distinctBy { it.teamId }.map { it.teamId!! to "${names[it.teamId] ?: "Team"} · ${it.events?.title ?: "Event"}" }
        }
    }
    Column(Modifier.fillMaxSize().imePadding()) {
        TopBar("New project", onBack)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedTextField(name, { name = it }, label = { Text("Project name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(pitch, { pitch = it }, label = { Text("One-line pitch") }, supportingText = { Text("Shown to judges") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Text("Team", style = MaterialTheme.typography.labelLarge)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = teamId == null, onClick = { teamId = null }, label = { Text("Just me") })
                teams.forEach { (id, label) -> FilterChip(selected = teamId == id, onClick = { teamId = id }, label = { Text(label, maxLines = 1) }) }
            }
            OutlinedTextField(description, { description = it }, label = { Text("What problem does it solve, and how?") }, minLines = 4, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(skills, { skills = it }, label = { Text("Skills used") }, supportingText = { Text("Separate with commas") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            error?.let { Text(it, color = DangerFg, style = MaterialTheme.typography.bodySmall) }
        }
        Button(
            enabled = !busy,
            onClick = {
                if (name.trim().length < 2) { error = "Give the project a name."; return@Button }
                busy = true; error = null
                scope.launch {
                    try { onCreated(api.createProject(name, pitch, description, "", skillsOf(skills), teamId).id) } catch (e: Exception) { error = friendly(e) }
                    busy = false
                }
            },
            modifier = Modifier.fillMaxWidth().padding(16.dp),
        ) { Text(if (busy) "Creating…" else "Create project") }
    }
}

private val SECTIONS = listOf("Overview", "Files", "Repository", "Versions", "Submission", "Feedback")

@Composable
private fun ProjectDetail(api: OrinApi, id: String, onBack: () -> Unit) {
    var project by remember { mutableStateOf<ProjectRow?>(null) }
    var section by remember { mutableStateOf(0) }
    var error by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableStateOf(0) }
    LaunchedEffect(reload) {
        try { project = api.project(id) ?: throw ApiException("That project is gone.") } catch (e: Exception) { error = friendly(e) }
    }
    Column(Modifier.fillMaxSize()) {
        TopBar(project?.name ?: "Project", onBack)
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SECTIONS.forEachIndexed { i, l -> FilterChip(selected = section == i, onClick = { section = i }, label = { Text(l) }) }
        }
        val p = project
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            p == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            else -> when (section) {
                0 -> OverviewSection(api, p, onSaved = { reload++ })
                1 -> FilesSection(api, p)
                2 -> RepositorySection(api, p, onSaved = { reload++ })
                3 -> VersionsSection(api, p, onRestored = { reload++ })
                4 -> SubmissionSection(api, p)
                else -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
                    val ev = p.eventId
                    if (ev == null) Text("Link this project to an event to see judges' feedback here.", color = mutedColor())
                    else FeedbackPanel(api, ev)
                }
            }
        }
    }
}

private fun patchOf(p: ProjectRow, name: String = p.name, pitch: String? = p.pitch, description: String? = p.description, track: String? = p.track, skills: List<String> = p.skills, repo: String? = p.repoUrl) =
    ProjectPatch(name.trim(), pitch?.trim()?.ifBlank { null }, description?.trim()?.ifBlank { null }, track?.trim()?.ifBlank { null }, skills, repo?.trim()?.ifBlank { null })

@Composable
private fun OverviewSection(api: OrinApi, p: ProjectRow, onSaved: () -> Unit) {
    var name by remember(p.id) { mutableStateOf(p.name) }
    var pitch by remember(p.id) { mutableStateOf(p.pitch.orEmpty()) }
    var track by remember(p.id) { mutableStateOf(p.track.orEmpty()) }
    var description by remember(p.id) { mutableStateOf(p.description.orEmpty()) }
    var skills by remember(p.id) { mutableStateOf(p.skills.joinToString(", ")) }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedTextField(name, { name = it }, label = { Text("Project name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(pitch, { pitch = it }, label = { Text("One-line pitch") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(track, { track = it }, label = { Text("Track") }, placeholder = { Text("e.g. Climate Tech") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(description, { description = it }, label = { Text("Description") }, minLines = 4, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(skills, { skills = it }, label = { Text("Skills used") }, supportingText = { Text("Separate with commas") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        message?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = if (it.startsWith("Saved")) SuccessFg else DangerFg) }
        Button(
            enabled = !busy,
            onClick = {
                if (name.trim().length < 2) { message = "Give the project a name."; return@Button }
                busy = true
                scope.launch {
                    message = try { api.updateProject(p.id, patchOf(p, name, pitch, description, track, skillsOf(skills))); onSaved(); "Saved" } catch (e: Exception) { friendly(e) }
                    busy = false
                }
            },
        ) { Text(if (busy) "Saving…" else "Save changes") }
    }
}

@Composable
private fun RepositorySection(api: OrinApi, p: ProjectRow, onSaved: () -> Unit) {
    var url by remember(p.id) { mutableStateOf(p.repoUrl.orEmpty()) }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().imePadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("GitHub repository", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                OutlinedTextField(url, { url = it }, label = { Text("Repository URL") }, placeholder = { Text("https://github.com/your-team/your-project") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                message?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = if (it == "Saved") SuccessFg else DangerFg) }
                Button(
                    enabled = !busy,
                    onClick = {
                        val v = url.trim()
                        if (v.isNotEmpty() && !(v.startsWith("https://") || v.startsWith("http://"))) { message = "Enter a full link, starting with https://"; return@Button }
                        busy = true
                        scope.launch {
                            message = try { api.updateProject(p.id, patchOf(p, repo = v)); onSaved(); "Saved" } catch (e: Exception) { friendly(e) }
                            busy = false
                        }
                    },
                ) { Text(if (busy) "Saving…" else "Save") }
            }
        }
    }
}

internal fun sizeText(b: Long) = when {
    b >= 1_048_576 -> "%.1f MB".format(b / 1_048_576.0)
    b >= 1024 -> "${b / 1024} KB"
    else -> "$b B"
}

@Composable
private fun FilesSection(api: OrinApi, p: ProjectRow) {
    var files by remember { mutableStateOf<List<ProjectFileRow>?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableStateOf(0) }
    var busy by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf<ProjectFileRow?>(null) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    LaunchedEffect(reload) { try { files = api.projectFiles(p.id) } catch (e: Exception) { message = friendly(e) } }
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
                    api.uploadProjectFile(p.id, name, mime, bytes)
                    message = null; reload++
                } catch (e: Exception) { message = friendly(e) }
                busy = false
            }
        }
    }
    Column(Modifier.fillMaxSize()) {
        val list = files
        message?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor(), modifier = Modifier.padding(start = 20.dp, top = 8.dp)) }
        when {
            list == null -> Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            list.isEmpty() -> Box(Modifier.weight(1f)) { EmptyState(Icons.Default.Folder, "No files yet", "Attach a demo video, slides or documents.") }
            else -> LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(list, key = { it.id }) { f ->
                    OrinCard(Modifier.fillMaxWidth().clickable {
                        scope.launch {
                            try { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(api.projectFileUrl(f.path)))) } catch (e: Exception) { message = friendly(e) }
                        }
                    }) {
                        Row(Modifier.padding(start = 16.dp, top = 8.dp, bottom = 8.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(f.name, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium, maxLines = 1)
                                Text(sizeText(f.sizeBytes), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                            }
                            IconButton(onClick = { deleting = f }) { Icon(Icons.Default.Delete, "Delete ${f.name}", tint = mutedColor()) }
                        }
                    }
                }
            }
        }
        Button(enabled = !busy, onClick = { picker.launch(arrayOf("*/*")) }, modifier = Modifier.fillMaxWidth().padding(16.dp)) {
            Icon(Icons.Default.UploadFile, null, Modifier.size(18.dp))
            Text("Upload file (max 25 MB)", modifier = Modifier.padding(start = 8.dp))
        }
    }
    deleting?.let { f ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("Delete this file?") },
            text = { Text(f.name) },
            confirmButton = {
                TextButton(onClick = {
                    deleting = null
                    scope.launch { try { api.deleteProjectFile(f); reload++ } catch (e: Exception) { message = friendly(e) } }
                }) { Text("Delete", color = DangerFg) }
            },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun VersionsSection(api: OrinApi, p: ProjectRow, onRestored: () -> Unit) {
    var versions by remember { mutableStateOf<List<ProjectVersionRow>?>(null) }
    var label by remember { mutableStateOf("") }
    var message by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableStateOf(0) }
    var busy by remember { mutableStateOf(false) }
    var restoring by remember { mutableStateOf<ProjectVersionRow?>(null) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(reload) { try { versions = api.projectVersions(p.id) } catch (e: Exception) { message = friendly(e) } }
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Each version is a snapshot you can restore.", style = MaterialTheme.typography.bodyMedium, color = mutedColor())
            OutlinedTextField(label, { label = it }, label = { Text("Version label") }, placeholder = { Text("e.g. Before the demo") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Button(
                enabled = !busy,
                onClick = {
                    busy = true
                    scope.launch {
                        message = try { api.saveVersion(p.id, label.ifBlank { "Saved version" }); label = ""; reload++; null } catch (e: Exception) { friendly(e) }
                        busy = false
                    }
                },
            ) { Text(if (busy) "Saving…" else "Save as version") }
            message?.let { Text(it, color = DangerFg, style = MaterialTheme.typography.bodySmall) }
        }
        val list = versions
        when {
            list == null -> Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            list.isEmpty() -> Box(Modifier.weight(1f)) { EmptyState(Icons.Default.Folder, "No versions yet", "Save one before you change something big.") }
            else -> LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(list, key = { it.id }) { v ->
                    OrinCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("Version ${v.number}${if (v.label.isNotBlank()) " · ${v.label}" else ""}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                v.createdAt?.let { Text(shortWhen(it), style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                                if (v.submittedRoundId != null) Chip("Submitted", SuccessBg, SuccessFg)
                            }
                            if (v != list.first()) FilledTonalButton(onClick = { restoring = v }) { Text("Restore") } else Chip("Current", SuccessBg, SuccessFg)
                        }
                    }
                }
            }
        }
    }
    restoring?.let { v ->
        AlertDialog(
            onDismissRequest = { restoring = null },
            title = { Text("Restore version ${v.number}?") },
            text = { Text("The old text comes back. Your files are not touched.") },
            confirmButton = {
                TextButton(onClick = {
                    restoring = null
                    scope.launch { try { api.restoreVersion(v.id); reload++; onRestored() } catch (e: Exception) { message = friendly(e) } }
                }) { Text("Restore") }
            },
            dismissButton = { TextButton(onClick = { restoring = null }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun SubmissionSection(api: OrinApi, p: ProjectRow) {
    var fileCount by remember { mutableStateOf(0) }
    var rounds by remember { mutableStateOf<List<RoundSummary>>(emptyList()) }
    var submitted by remember { mutableStateOf<Set<String>>(emptySet()) }
    var approved by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableStateOf(0) }
    var confirm by remember { mutableStateOf<RoundSummary?>(null) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(reload, p.id) {
        runCatching {
            fileCount = api.projectFiles(p.id).size
            submitted = api.projectVersions(p.id).mapNotNull { it.submittedRoundId }.toSet()
            if (p.eventId != null) {
                rounds = api.rounds(p.eventId)
                approved = api.myRegistrations().any { it.eventId == p.eventId && it.status == "approved" }
            }
        }
    }
    val checklist = listOf(
        Triple("One-line pitch", !p.pitch.isNullOrBlank(), "Judges see this first"),
        Triple("Description", !p.description.isNullOrBlank(), "Explain the problem and your approach"),
        Triple("Repository linked", !p.repoUrl.isNullOrBlank(), "Link your GitHub repository"),
        Triple("Files attached", fileCount > 0, "Demo video, slides or documents"),
    )
    if (p.eventId == null) {
        EmptyState(Icons.Default.Folder, "This project isn’t linked to an event", "Create it with a team to link it to that team’s event. Then you can submit to its rounds from here.")
        return
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (!approved) Text("You need an approved registration before you can submit.", color = WarningFg, style = MaterialTheme.typography.bodyMedium)
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Before you submit", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                checklist.forEach { (label, ok, hint) ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(if (ok) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked, null, Modifier.size(18.dp), tint = if (ok) SuccessFg else mutedColor())
                        Text(label, modifier = Modifier.padding(start = 8.dp), style = MaterialTheme.typography.bodyMedium)
                        if (!ok) Text(hint, modifier = Modifier.padding(start = 8.dp), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    }
                }
            }
        }
        message?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = if (it.startsWith("Submitted")) SuccessFg else DangerFg) }
        rounds.forEach { r ->
            val now = java.time.OffsetDateTime.now()
            val start = r.startsAt?.let { runCatching { java.time.OffsetDateTime.parse(it) }.getOrNull() }
            val end = r.endsAt?.let { runCatching { java.time.OffsetDateTime.parse(it) }.getOrNull() }
            val live = (start == null || !start.isAfter(now)) && (end == null || end.isAfter(now))
            OrinCard(Modifier.fillMaxWidth()) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(r.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                        val state = when {
                            live -> r.endsAt?.let { "Open until ${shortWhen(it)}" } ?: "Open"
                            start != null && start.isAfter(now) -> "Opens ${shortWhen(r.startsAt)}"
                            else -> "Closed"
                        }
                        Text(state + if (r.id in submitted) " · Submitted" else "", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    }
                    Button(enabled = live && approved, onClick = { confirm = r }) { Text(if (r.id in submitted) "Resubmit" else "Submit") }
                }
            }
        }
    }
    confirm?.let { r ->
        AlertDialog(
            onDismissRequest = { confirm = null },
            title = { Text("Submit to ${r.name}?") },
            text = { Text("This saves a version of your project and sends it to the judges. The latest submission before the deadline is judged.") },
            confirmButton = {
                TextButton(onClick = {
                    confirm = null
                    scope.launch { message = try { api.submitProject(p.id, r.id); reload++; "Submitted to ${r.name}" } catch (e: Exception) { friendly(e) } }
                }) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text("Cancel") } },
        )
    }
}
