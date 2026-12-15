package app.orin.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.orin.data.CollegeRow
import app.orin.data.OrinApi
import app.orin.data.filterColleges
import kotlinx.coroutines.launch

/** Edit the text parts of your profile and change your college. Students only for the college; the database enforces it. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileEditScreen(api: OrinApi, onBack: () -> Unit) {
    var loaded by remember { mutableStateOf(false) }
    var headline by remember { mutableStateOf("") }
    var bio by remember { mutableStateOf("") }
    var collegeId by remember { mutableStateOf<String?>(null) }
    var switchTo by remember { mutableStateOf<CollegeRow?>(null) }
    var colleges by remember { mutableStateOf<List<CollegeRow>>(emptyList()) }
    var query by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var status by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val staff = remember { app.orin.data.StaffApi(api) }
    var phone by remember { mutableStateOf("") }
    var roll by remember { mutableStateOf("") }
    var course by remember { mutableStateOf("") }
    var gradYear by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var github by remember { mutableStateOf("") }
    var linkedin by remember { mutableStateOf("") }
    var interests by remember { mutableStateOf("") }
    val detailsRun = rememberRunner()

    LaunchedEffect(Unit) {
        runCatching {
            val uid = api.userId ?: return@runCatching
            staff.rows("profile_details", "select" to "*", "user_id" to "eq.$uid").firstOrNull()?.let { d ->
                phone = d.s("phone").orEmpty(); roll = d.s("roll_number").orEmpty(); course = d.s("course").orEmpty(); gradYear = d.s("graduation_year").orEmpty()
                city = d.s("city").orEmpty(); github = d.s("github_url").orEmpty(); linkedin = d.s("linkedin_url").orEmpty()
                interests = (d["interests"] as? kotlinx.serialization.json.JsonArray)?.joinToString(", ") { (it as? kotlinx.serialization.json.JsonPrimitive)?.content.orEmpty() }.orEmpty()
            }
        }
    }
    LaunchedEffect(Unit) {
        try {
            api.profileEdit()?.let { headline = it.headline.orEmpty(); bio = it.bio.orEmpty(); collegeId = it.collegeId }
            colleges = api.colleges()
        } catch (e: Exception) { error = friendly(e) }
        loaded = true
    }
    val current = colleges.firstOrNull { it.id == collegeId }
    val matches = if (query.isBlank()) emptyList() else filterColleges(colleges, query).take(8)

    Scaffold(topBar = { TopAppBar(title = { Text("Edit profile") }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedTextField(headline, { headline = it }, label = { Text("Headline") }, singleLine = true, enabled = loaded, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(bio, { bio = it }, label = { Text("About you") }, minLines = 3, enabled = loaded, modifier = Modifier.fillMaxWidth())
            Button(
                enabled = loaded && !busy,
                onClick = {
                    busy = true; error = null; status = null
                    scope.launch {
                        try { api.saveProfileText(headline, bio); status = "Saved." } catch (e: Exception) { error = friendly(e) }
                        busy = false
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text(if (busy) "Saving…" else "Save") }

            HorizontalDivider(Modifier.padding(vertical = 8.dp))
            Text("College", style = MaterialTheme.typography.titleMedium)
            Text(current?.name ?: "Not set", style = MaterialTheme.typography.bodyLarge)
            OutlinedTextField(query, { query = it }, label = { Text("Search for your college") }, singleLine = true, enabled = loaded, modifier = Modifier.fillMaxWidth())
            matches.forEach { c ->
                Column(
                    Modifier.fillMaxWidth().clickable(enabled = !busy) { error = null; status = null; switchTo = c }.padding(vertical = 8.dp),
                ) {
                    Text(c.name)
                    c.city?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                }
            }
            switchTo?.let { c ->
                androidx.compose.material3.AlertDialog(
                    onDismissRequest = { switchTo = null },
                    title = { Text("Change college?") },
                    text = { Text("Your profile will show ${c.name}, and that college’s admin will be able to see the study and contact details you share below.") },
                    confirmButton = {
                        androidx.compose.material3.TextButton(onClick = {
                            switchTo = null; busy = true
                            scope.launch {
                                try { api.changeCollege(c.id); collegeId = c.id; query = ""; status = "College changed to ${c.name}." } catch (e: Exception) { error = friendly(e) }
                                busy = false
                            }
                        }) { Text("Change") }
                    },
                    dismissButton = { androidx.compose.material3.TextButton(onClick = { switchTo = null }) { Text("Keep ${current?.name ?: "current"}") } },
                )
            }
            if (query.isNotBlank() && matches.isEmpty()) {
                Text("No match. If your college isn’t listed, ask support on the Orin website.", style = MaterialTheme.typography.bodySmall)
            }
            error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            status?.let { Text(it, color = MaterialTheme.colorScheme.primary) }

            HorizontalDivider(Modifier.padding(vertical = 8.dp))
            Text("Study and contact details", style = MaterialTheme.typography.titleMedium)
            Text("Only you and your college admin can see these.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            Field("Phone", phone, { phone = it.take(20) })
            Field("Roll number", roll, { roll = it.take(40) })
            Field("Course", course, { course = it.take(80) })
            Field("Graduation year", gradYear, { gradYear = it.filter(Char::isDigit).take(4) }, number = true)
            Field("City", city, { city = it.take(80) })
            Field("GitHub link", github, { github = it.trim() }, hint = "Starts with https://")
            Field("LinkedIn link", linkedin, { linkedin = it.trim() }, hint = "Starts with https://")
            Field("Interests", interests, { interests = it }, hint = "Comma separated, up to 10")
            Button(enabled = loaded && !detailsRun.busy, onClick = {
                detailsRun.run("Saved.") {
                    val uid = api.userId ?: throw app.orin.data.ApiException("Sign in first.")
                    fun nz(v: String) = v.trim().ifBlank { null }
                    staff.upsert(
                        "profile_details", "user_id",
                        "user_id" to uid, "phone" to nz(phone), "roll_number" to nz(roll), "course" to nz(course),
                        "graduation_year" to gradYear.toIntOrNull(), "city" to nz(city), "github_url" to nz(github), "linkedin_url" to nz(linkedin),
                        "interests" to interests.split(",").map { it.trim() }.filter { it.isNotEmpty() }.take(10),
                    )
                }
            }, modifier = Modifier.fillMaxWidth()) { Text(if (detailsRun.busy) "Saving…" else "Save details") }
            RunnerMessages(detailsRun)
        }
    }
}
