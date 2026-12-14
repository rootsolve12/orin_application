package app.orin.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.School
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import app.orin.data.OrinApi
import app.orin.data.RoleRequestRow
import kotlinx.coroutines.launch

@Composable
private fun RequestBanner(r: RoleRequestRow) {
    val (bg, fg, label) = when (r.status) {
        "approved" -> Triple(SuccessBg, SuccessFg, "Approved")
        "rejected" -> Triple(DangerBg, DangerFg, "Not approved")
        else -> Triple(WarningBg, WarningFg, "Waiting for review")
    }
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
        Column(
            Modifier.fillMaxWidth().androidxBackground(bg).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(label, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = fg)
            Text("Sent ${shortWhen(r.createdAt)}", style = MaterialTheme.typography.bodySmall, color = fg)
            r.reviewNote?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = fg) }
        }
    }
}

private fun Modifier.androidxBackground(c: androidx.compose.ui.graphics.Color) =
    this.then(Modifier.background(c, androidx.compose.foundation.shape.RoundedCornerShape(16.dp)))

private fun String.isHttpLink() = startsWith("https://") || startsWith("http://")

/** Ask your college admin for permission to host events. */
@Composable
internal fun BecomeOrganizerScreen(api: OrinApi, onRepresent: () -> Unit) {
    var role by remember { mutableStateOf<String?>(null) }
    var collegeId by remember { mutableStateOf<String?>(null) }
    var requests by remember { mutableStateOf<List<RoleRequestRow>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var club by remember { mutableStateOf("") }
    var reason by remember { mutableStateOf("") }
    var formError by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var reload by remember { mutableStateOf(0) }
    val scope = rememberCoroutineScope()
    val ctx = androidx.compose.ui.platform.LocalContext.current
    LaunchedEffect(reload) {
        try {
            role = api.account()?.role
            collegeId = api.profileEdit()?.collegeId
            requests = api.myOrganizerRequests()
        } catch (e: Exception) { error = friendly(e) }
    }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Become an organizer", "Host events for your club or department")
        val reqs = requests
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            reqs == null || role == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            role != "student" -> EmptyState(Icons.Default.Business, "You can already host events", "Your account has organizer tools on the web.")
            collegeId == null -> EmptyState(
                Icons.Default.School,
                "Your college isn’t on Orin yet",
                "There’s no admin to approve organizers. Ask to represent your college first.",
                "Represent your college",
                onRepresent,
            )
            else -> Column(Modifier.verticalScroll(rememberScrollState()).imePadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                reqs.firstOrNull()?.let { RequestBanner(it) }
                if (reqs.firstOrNull()?.status != "pending") {
                    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        OutlinedTextField(club, { club = it }, label = { Text("Club or department") }, placeholder = { Text("e.g. Coding Club") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(reason, { reason = it }, label = { Text("What do you want to host? (optional)") }, minLines = 3, modifier = Modifier.fillMaxWidth())
                        formError?.let { Text(it, color = DangerFg, style = MaterialTheme.typography.bodySmall) }
                        Button(
                            enabled = !busy,
                            onClick = {
                                val name = club.trim()
                                when {
                                    name.length < 2 -> formError = "Enter your club or department."
                                    reason.length > 2000 -> formError = "Keep the reason under 2000 characters."
                                    else -> {
                                        formError = null
                                        busy = true
                                        scope.launch {
                                            try {
                                                api.requestOrganizer(collegeId!!, name, reason)
                                                android.widget.Toast.makeText(ctx, "Request sent to your college admin", android.widget.Toast.LENGTH_SHORT).show()
                                                club = ""; reason = ""; reload++
                                            } catch (e: Exception) { formError = friendly(e) }
                                            busy = false
                                        }
                                    }
                                }
                            },
                        ) { Text(if (busy) "Sending…" else "Send request") }
                    }
                }
            }
        }
    }
}

/** Ask the Orin team to make you your college's admin. */
@Composable
internal fun RepresentCollegeScreen(api: OrinApi) {
    var role by remember { mutableStateOf<String?>(null) }
    var collegeId by remember { mutableStateOf<String?>(null) }
    var requests by remember { mutableStateOf<List<RoleRequestRow>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var name by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var designation by remember { mutableStateOf("") }
    var proof by remember { mutableStateOf("") }
    var formError by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var reload by remember { mutableStateOf(0) }
    val scope = rememberCoroutineScope()
    val ctx = androidx.compose.ui.platform.LocalContext.current
    LaunchedEffect(reload) {
        try {
            role = api.account()?.role
            val cid = api.profileEdit()?.collegeId
            collegeId = cid
            if (cid != null) api.colleges().firstOrNull { it.id == cid }?.let { name = it.name; city = it.city.orEmpty() }
            requests = api.myCollegeAdminRequests()
        } catch (e: Exception) { error = friendly(e) }
    }
    Column(Modifier.fillMaxSize()) {
        ScreenHeader("Represent your college", "The Orin team verifies each request")
        val reqs = requests
        when {
            error != null -> Text(error!!, color = DangerFg, modifier = Modifier.padding(24.dp))
            reqs == null || role == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            role != "student" && role != "organizer" -> EmptyState(Icons.Default.School, "You already manage a college", "College admin tools are on your account.")
            else -> Column(Modifier.verticalScroll(rememberScrollState()).imePadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                reqs.firstOrNull()?.let { RequestBanner(it) }
                if (reqs.firstOrNull()?.status != "pending") {
                    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        OutlinedTextField(name, { name = it }, label = { Text("College name") }, readOnly = collegeId != null, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(city, { city = it }, label = { Text("City") }, readOnly = collegeId != null, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(designation, { designation = it }, label = { Text("Your role at the college") }, placeholder = { Text("e.g. Dean of Student Affairs") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(
                            proof, { proof = it }, label = { Text("Link that verifies your role (optional)") }, placeholder = { Text("https://") }, singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth(),
                        )
                        formError?.let { Text(it, color = DangerFg, style = MaterialTheme.typography.bodySmall) }
                        Button(
                            enabled = !busy,
                            onClick = {
                                when {
                                    name.trim().length < 2 -> formError = "Enter your college’s name."
                                    designation.trim().length < 2 -> formError = "Enter your role at the college."
                                    proof.isNotBlank() && !proof.trim().isHttpLink() -> formError = "Enter a full link, starting with https://"
                                    else -> {
                                        formError = null
                                        busy = true
                                        scope.launch {
                                            try {
                                                api.requestCollegeAdmin(collegeId, name, city, designation, proof)
                                                android.widget.Toast.makeText(ctx, "Request sent to the Orin team", android.widget.Toast.LENGTH_SHORT).show()
                                                designation = ""; proof = ""; reload++
                                            } catch (e: Exception) { formError = friendly(e) }
                                            busy = false
                                        }
                                    }
                                }
                            },
                        ) { Text(if (busy) "Sending…" else "Send request") }
                    }
                }
            }
        }
    }
}
