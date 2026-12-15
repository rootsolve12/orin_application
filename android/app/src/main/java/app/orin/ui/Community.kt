package app.orin.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.orin.data.ApiException
import app.orin.data.CircleRow
import app.orin.data.CirclePostRow
import app.orin.data.MessageRow
import app.orin.data.OrinApi
import app.orin.data.ReplyRow
import app.orin.data.TicketRow
import kotlinx.coroutines.launch

private fun err(e: Throwable) = (e as? ApiException)?.message ?: "Something went wrong. Try again."
private fun nice(s: String) = s.replace('_', ' ').replaceFirstChar { it.uppercase() }

@Composable
fun CommunityTab(api: OrinApi, circlesOn: Boolean = true) {
    // Section ids stay fixed (0 circles, 2 help, 3 mentors); a super admin can switch circles off.
    val sections = buildList {
        if (circlesOn) add(0 to "Circles")
        add(2 to "Help")
    }
    var picked by remember { mutableIntStateOf(sections.first().first) }
    val section = if (sections.any { it.first == picked }) picked else sections.first().first
    Row(Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        sections.forEach { (id, label) -> FilterChip(selected = section == id, onClick = { picked = id }, label = { Text(label) }) }
    }
    when (section) {
        0 -> CirclesSection(api)
        else -> HelpSection(api)
    }
}

@Composable
internal fun CirclesSection(api: OrinApi) {
    var circles by remember { mutableStateOf<List<CircleRow>?>(null) }
    var mine by remember { mutableStateOf<Set<String>>(emptySet()) }
    var open by remember { mutableStateOf<CircleRow?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var version by remember { mutableIntStateOf(0) }
    LaunchedEffect(version) { try { circles = api.circles(); mine = api.myCircleIds() } catch (e: Exception) { error = err(e) } }

    val current = open
    if (current != null) {
        CircleDetail(api, current, joined = current.id in mine, onBack = { open = null }, onJoined = { version++ })
        return
    }
    val list = circles
    when {
        error != null -> Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(16.dp))
        list == null -> SkeletonList(3, 90.dp, Modifier.padding(16.dp))
        list.isEmpty() -> Text("No groups yet.", modifier = Modifier.padding(16.dp))
        else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(list, key = { it.id }) { c ->
                OrinCard(Modifier.fillMaxWidth().clickable { open = c }) {
                    Column(Modifier.padding(16.dp)) {
                        Text(c.name, style = MaterialTheme.typography.titleMedium)
                        c.description?.let { Text(it, style = MaterialTheme.typography.bodySmall, maxLines = 2) }
                        Text(if (c.id in mine) "Joined" else "Tap to view", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(top = 6.dp))
                    }
                }
            }
        }
    }
}

private val POST_KINDS = listOf(
    Triple("question", "Question", "Ask the group something you are stuck on."),
    Triple("writeup", "Write-up", "Share what you built or learned."),
    Triple("discussion", "Discussion", "Start an open conversation."),
)

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
private fun CircleDetail(api: OrinApi, circle: CircleRow, joined: Boolean, onBack: () -> Unit, onJoined: () -> Unit) {
    var posts by remember { mutableStateOf<List<CirclePostRow>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var version by remember { mutableIntStateOf(0) }
    var voted by remember { mutableStateOf<Set<String>>(emptySet()) }
    var sort by remember { mutableStateOf("latest") }
    var composing by remember { mutableStateOf(false) }
    var leaving by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    androidx.activity.compose.BackHandler(onBack = { if (composing) composing = false else onBack() })
    LaunchedEffect(version) { try { posts = api.circlePosts(circle.id); voted = api.myVotes() } catch (e: Exception) { error = err(e) } }
    if (composing) {
        NewPostScreen(api, circle, onClose = { composing = false }, onPosted = { composing = false; version++ })
        return
    }
    val shown = when (sort) {
        "top" -> posts?.sortedByDescending { it.voteCount }
        "questions" -> posts?.filter { it.kind == "question" }
        else -> posts
    }
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            TextButton(onClick = onBack) { Text("← All groups") }
            Text(circle.name, style = MaterialTheme.typography.headlineSmall)
            circle.description?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), modifier = Modifier.padding(top = 4.dp)) }
            Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (!joined) Button(onClick = { scope.launch { try { api.joinCircle(circle.id); onJoined() } catch (e: Exception) { error = err(e) } } }) { Text("Join group") }
                else {
                    Button(onClick = { composing = true }) { Text("New post") }
                    OutlinedButton(onClick = { leaving = true }) { Text("Leave") }
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("latest" to "Latest", "top" to "Top", "questions" to "Questions").forEach { (v, n) ->
                    FilterChip(selected = sort == v, onClick = { sort = v }, label = { Text(n) })
                }
            }
        }
        error?.let { e -> item { Text(e, color = MaterialTheme.colorScheme.error) } }
        when {
            shown == null -> item { SkeletonList(3, 90.dp) }
            shown.isEmpty() -> item { Text(if (sort == "questions") "No questions yet. Ask the first one." else "No posts yet.", color = mutedColor()) }
            else -> items(shown, key = { it.id }) { p ->
                PostCard(api, p, joined, p.id in voted, onChanged = { version++ }, onError = { error = it })
            }
        }
    }
    if (leaving) Confirm("Leave ${circle.name}?", "You can rejoin any time. Your posts stay.", "Leave", onDismiss = { leaving = false }) {
        scope.launch { try { api.leaveCircle(circle.id); onJoined() } catch (e: Exception) { error = err(e) } }
    }
}

@Composable
private fun NewPostScreen(api: OrinApi, circle: CircleRow, onClose: () -> Unit, onPosted: () -> Unit) {
    var kind by remember { mutableStateOf("question") }
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    val run = rememberRunner()
    SubScreen("New post in ${circle.name}", onBack = onClose) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            POST_KINDS.forEach { (v, n, _) -> FilterChip(selected = kind == v, onClick = { kind = v }, label = { Text(n) }) }
        }
        Text(POST_KINDS.first { it.first == kind }.third, style = MaterialTheme.typography.bodySmall, color = mutedColor())
        Field("Title", title, { title = it })
        Field("Details", body, { body = it }, lines = 6)
        RunnerMessages(run)
        Button(enabled = title.isNotBlank() && body.isNotBlank() && !run.busy, modifier = Modifier.fillMaxWidth(), onClick = { run.run(after = onPosted) { api.createPost(circle.id, title, body, kind) } }) { Text(if (run.busy) "Posting…" else "Post") }
    }
}

/** One post with its upvote toggle and an expandable reply thread. Members can vote and reply; everyone can read. */
@Composable
private fun PostCard(api: OrinApi, post: CirclePostRow, joined: Boolean, voted: Boolean, onChanged: () -> Unit, onError: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var replies by remember { mutableStateOf<List<ReplyRow>?>(null) }
    var draft by remember { mutableStateOf("") }
    var reload by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(open, reload) {
        if (open) try { replies = api.replies(post.id) } catch (e: Exception) { onError(err(e)) }
    }
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp)) {
            Chip(nice(post.kind), NeutralBg, NeutralFg)
            Text(post.title, style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(top = 6.dp))
            Text(post.body, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp))
            Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    enabled = joined,
                    onClick = { scope.launch { try { api.setVote(post.id, !voted); onChanged() } catch (e: Exception) { onError(err(e)) } } },
                ) { Text(if (voted) "▲ ${post.voteCount} · Upvoted" else "△ ${post.voteCount}") }
                TextButton(onClick = { open = !open }) { Text(if (open) "Hide replies" else "Replies (${post.replyCount})") }
            }
            if (open) {
                val list = replies
                if (list == null) Text("Loading…", style = MaterialTheme.typography.bodySmall)
                else if (list.isEmpty()) Text("No replies yet.", style = MaterialTheme.typography.bodySmall)
                else list.forEach { r ->
                    Column(Modifier.padding(top = 8.dp)) {
                        Text(r.profiles?.fullName?.ifBlank { null } ?: "Member", style = MaterialTheme.typography.labelMedium)
                        Text(r.body, style = MaterialTheme.typography.bodyMedium)
                    }
                }
                if (joined) {
                    OutlinedTextField(value = draft, onValueChange = { draft = it }, label = { Text("Write a reply") }, minLines = 2, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
                    OutlinedButton(
                        enabled = draft.isNotBlank(),
                        onClick = { scope.launch { try { api.addReply(post.id, draft); draft = ""; reload++; onChanged() } catch (e: Exception) { onError(err(e)) } } },
                        modifier = Modifier.padding(top = 8.dp),
                    ) { Text("Reply") }
                } else {
                    Text("Join the circle to reply.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 8.dp))
                }
            }
        }
    }
}

@Composable
internal fun HelpSection(api: OrinApi) {
    var tickets by remember { mutableStateOf<List<TicketRow>?>(null) }
    var open by remember { mutableStateOf<TicketRow?>(null) }
    var composing by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var version by remember { mutableIntStateOf(0) }
    LaunchedEffect(version) { try { tickets = api.tickets() } catch (e: Exception) { error = err(e) } }

    androidx.activity.compose.BackHandler(enabled = open != null || composing) { if (composing) composing = false else { open = null; version++ } }
    val current = open
    if (current != null) { TicketThread(api, current) { open = null; version++ }; return }
    if (composing) { NewTicket(api, onDone = { composing = false; version++ }, onCancel = { composing = false }); return }
    val list = tickets
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Button(onClick = { composing = true }) { Text("Contact support") } }
        error?.let { e -> item { Text(e, color = MaterialTheme.colorScheme.error) } }
        if (list == null) item { SkeletonList(3, 90.dp) }
        else if (list.isEmpty()) item { Text("No tickets yet.") }
        else items(list, key = { it.id }) { t ->
            OrinCard(Modifier.fillMaxWidth().clickable { open = t }) {
                Column(Modifier.padding(14.dp)) {
                    Text(t.subject, style = MaterialTheme.typography.titleSmall)
                    Text("${nice(t.category)} · ${nice(t.status)}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun NewTicket(api: OrinApi, onDone: () -> Unit, onCancel: () -> Unit) {
    var subject by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    Column(Modifier.padding(16.dp)) {
        TextButton(onClick = onCancel) { Text("← Back") }
        OutlinedTextField(value = subject, onValueChange = { subject = it }, label = { Text("Subject") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("How can we help?") }, minLines = 4, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
        Button(
            enabled = !busy && subject.isNotBlank() && body.isNotBlank(),
            onClick = { busy = true; error = null; scope.launch { try { api.createTicket(subject, "other", body); onDone() } catch (e: Exception) { error = err(e) }; busy = false } },
            modifier = Modifier.padding(top = 12.dp),
        ) { Text(if (busy) "Sending…" else "Send") }
    }
}

@Composable
private fun TicketThread(api: OrinApi, ticket: TicketRow, onBack: () -> Unit) {
    var messages by remember { mutableStateOf<List<MessageRow>?>(null) }
    var reply by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var version by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(version) { try { messages = api.ticketMessages(ticket.id) } catch (e: Exception) { error = err(e) } }
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            TextButton(onClick = onBack) { Text("← Tickets") }
            Text(ticket.subject, style = MaterialTheme.typography.titleMedium)
            Text(nice(ticket.status), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
        }
        error?.let { e -> item { Text(e, color = MaterialTheme.colorScheme.error) } }
        items(messages.orEmpty(), key = { it.id }) { m ->
            OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Text(if (m.isStaff) "Orin support" else "You", style = MaterialTheme.typography.labelMedium)
                    Text(m.body, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
        item {
            OutlinedTextField(value = reply, onValueChange = { reply = it }, label = { Text("Reply") }, minLines = 2, modifier = Modifier.fillMaxWidth())
            OutlinedButton(
                enabled = reply.isNotBlank(),
                onClick = { scope.launch { try { api.replyTicket(ticket.id, reply); reply = ""; version++ } catch (e: Exception) { error = err(e) } } },
                modifier = Modifier.padding(top = 8.dp),
            ) { Text("Send reply") }
        }
    }
}
