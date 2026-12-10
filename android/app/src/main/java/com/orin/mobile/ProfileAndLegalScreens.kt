package com.orin.mobile

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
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
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.InputChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

@Composable
fun ProfileSettingsTab(
    db: FirebaseFirestore,
    uid: String,
    role: String,
    displayName: String,
    username: String,
    institution: String,
    department: String,
    bio: String,
    degreeProgram: String,
    academicYear: String,
    skills: List<String>,
    organizerInterest: Boolean,
    unreadInboxCount: Int,
    theme: String,
    setTheme: (String) -> Unit,
    onOpenInbox: () -> Unit,
    onOpenSupport: () -> Unit,
    onOpenPrivacyLegal: () -> Unit,
    logout: () -> Unit,
) {
    val auth = remember { OrinFirebase.auth() }
    val api = remember { OrinApiClient() }
    val scope = rememberCoroutineScope()
    val uriHandler = LocalUriHandler.current

    var nameInput by remember(displayName) { mutableStateOf(displayName) }
    var usernameInput by remember(username) { mutableStateOf(username) }
    var instInput by remember(institution) { mutableStateOf(institution) }
    var deptInput by remember(department) { mutableStateOf(department) }
    var degreeInput by remember(degreeProgram) { mutableStateOf(degreeProgram) }
    var yearInput by remember(academicYear) { mutableStateOf(academicYear) }
    var bioInput by remember(bio) { mutableStateOf(bio) }
    var newSkill by remember { mutableStateOf("") }
    var verified by remember { mutableStateOf(auth.currentUser?.isEmailVerified == true) }
    var notice by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }

    var showOrganizerModal by remember { mutableStateOf(false) }
    var orgRole by remember { mutableStateOf("Club Lead / Coordinator") }
    var orgScope by remember { mutableStateOf("Campus & Inter-College") }
    var orgJustification by remember { mutableStateOf("") }

    val checks = listOf(
        displayName.isNotBlank(),
        institution.isNotBlank(),
        department.isNotBlank(),
        bio.isNotBlank(),
        skills.isNotEmpty(),
        username.isNotBlank(),
    )
    val completionPct = (checks.count { it } * 100) / checks.size

    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("Profile & Settings", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)

        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        Modifier.size(54.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(displayName.take(1).uppercase(), color = Color.White, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                    }
                    Column(Modifier.weight(1f)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(displayName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            OrinStatusPill(
                                when (role) {
                                    "organizer" -> "Organizer"
                                    "evaluator" -> "Evaluator"
                                    else -> "Student"
                                },
                            )
                        }
                        if (username.isNotBlank()) Text("@$username", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                        Text(auth.currentUser?.email.orEmpty(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                Text("Profile completeness: $completionPct%", style = MaterialTheme.typography.labelSmall)
                LinearProgressIndicator(progress = { completionPct / 100f }, modifier = Modifier.fillMaxWidth())
            }
        }

        if (!verified) {
            Card(
                Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)),
            ) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Verify your email to register, submit, & join teams", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(enabled = !busy, onClick = {
                            busy = true
                            scope.launch {
                                runCatching { auth.currentUser?.sendEmailVerification()?.await() }
                                    .onSuccess { notice = "Verification email sent." }
                                    .onFailure { notice = it.localizedMessage ?: "Unable to send verification email." }
                                busy = false
                            }
                        }) { Text("Send Email") }
                        Button(enabled = !busy, onClick = {
                            busy = true
                            scope.launch {
                                runCatching {
                                    auth.currentUser?.reload()?.await()
                                    auth.currentUser?.getIdToken(true)?.await()
                                    verified = auth.currentUser?.isEmailVerified == true
                                }
                                notice = if (verified) "Email verified!" else "Not verified yet — click the link in your inbox."
                                busy = false
                            }
                        }) { Text("Refresh Status") }
                    }
                }
            }
        }

        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Skills & Interests", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                if (skills.isNotEmpty()) {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(skills) { sk ->
                            InputChip(
                                selected = true,
                                onClick = {
                                    val updated = skills.filterNot { it == sk }
                                    scope.launch {
                                        runCatching {
                                            db.collection("users").document(uid).update(mapOf("skills" to updated, "techStack" to updated)).await()
                                        }
                                    }
                                },
                                label = { Text(sk) },
                                trailingIcon = { Icon(Icons.Filled.Close, contentDescription = "Remove", modifier = Modifier.size(14.dp)) },
                            )
                        }
                    }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(newSkill, { newSkill = it }, label = { Text("Add skill (e.g. Kotlin)") }, singleLine = true, modifier = Modifier.weight(1f))
                    IconButton(
                        enabled = newSkill.trim().isNotBlank(),
                        onClick = {
                            val updated = (skills + newSkill.trim()).distinct()
                            newSkill = ""
                            scope.launch {
                                runCatching {
                                    db.collection("users").document(uid).update(mapOf("skills" to updated, "techStack" to updated)).await()
                                }
                            }
                        },
                    ) { Icon(Icons.Filled.Add, contentDescription = "Add skill") }
                }
            }
        }

        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Edit Profile (Synced with ORIN Web)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                OutlinedTextField(nameInput, { nameInput = it }, label = { Text("Display Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(usernameInput, { usernameInput = it.lowercase().filter { ch -> ch.isLetterOrDigit() || ch in "._-" } }, label = { Text("Public Username (for /u/portfolio)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(instInput, { instInput = it }, label = { Text("Institution / College") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(deptInput, { deptInput = it }, label = { Text("Department") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(degreeInput, { degreeInput = it }, label = { Text("Degree") }, singleLine = true, modifier = Modifier.weight(1f))
                    OutlinedTextField(yearInput, { yearInput = it }, label = { Text("Grad Year") }, singleLine = true, modifier = Modifier.weight(0.8f))
                }
                OutlinedTextField(bioInput, { bioInput = it }, label = { Text("Bio / Headline") }, modifier = Modifier.fillMaxWidth())
                Button(
                    enabled = !busy && nameInput.isNotBlank(),
                    onClick = {
                        busy = true
                        notice = ""
                        scope.launch {
                            runCatching {
                                val nextUser = usernameInput.trim().lowercase()
                                if (nextUser.isNotBlank() && nextUser != username) {
                                    val check = api.post("/api/profiles/username-availability", JSONObject().put("username", nextUser))
                                    if (!check.optBoolean("available", false)) {
                                        throw IllegalArgumentException("Username @$nextUser is already taken.")
                                    }
                                }
                                db.collection("users").document(uid).update(
                                    mapOf(
                                        "displayName" to nameInput.trim(),
                                        "username" to nextUser,
                                        "institution" to instInput.trim(),
                                        "department" to deptInput.trim(),
                                        "degreeProgram" to degreeInput.trim(),
                                        "graduationYear" to yearInput.trim(),
                                        "bio" to bioInput.trim(),
                                        "onboardingComplete" to instInput.trim().isNotEmpty(),
                                        "updatedAt" to FieldValue.serverTimestamp(),
                                    ),
                                ).await()
                            }.onSuccess { notice = "Profile synced." }
                                .onFailure { notice = it.localizedMessage ?: "Save failed." }
                            busy = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("Save Profile") }
                if (notice.isNotBlank()) Text(notice, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
            }
        }

        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Appearance", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Light", "Dark", "System").forEach { option ->
                        FilterChip(selected = theme == option, onClick = { setTheme(option) }, label = { Text(option) })
                    }
                }
            }
        }

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = onOpenInbox, modifier = Modifier.weight(1f).heightIn(min = 48.dp)) {
                Text(if (unreadInboxCount > 0) "Inbox ($unreadInboxCount)" else "Inbox")
            }
            OutlinedButton(onClick = onOpenSupport, modifier = Modifier.weight(1f).heightIn(min = 48.dp)) {
                Text("Support")
            }
        }

        OutlinedButton(onClick = onOpenPrivacyLegal, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
            Text("Privacy, Portfolio Visibility & Account Data")
        }

        if (role == "participant") {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Host or Represent Your College", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    if (organizerInterest) {
                        Text("Your Organizer access application is awaiting review.", style = MaterialTheme.typography.bodySmall)
                    } else {
                        OutlinedButton(
                            enabled = !busy && verified,
                            onClick = { showOrganizerModal = true },
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        ) { Text(if (verified) "Apply to Become an Organizer" else "Verify email to apply as Organizer") }
                    }
                    TextButton(onClick = { runCatching { uriHandler.openUri("${OrinWebRoutes.baseUrl()}/college-admin/apply") } }) {
                        Text("Represent your college on ORIN Web")
                    }
                }
            }
        }

        Button(
            onClick = logout,
            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) { Text("Sign out") }
    }

    if (showOrganizerModal) {
        AlertDialog(
            onDismissRequest = { showOrganizerModal = false },
            title = { Text("Organizer Access Request") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(orgRole, { orgRole = it }, label = { Text("Role / Club title") }, singleLine = true)
                    OutlinedTextField(orgScope, { orgScope = it }, label = { Text("Event scope") }, singleLine = true)
                    OutlinedTextField(orgJustification, { orgJustification = it }, label = { Text("Why you want to host events on ORIN") })
                }
            },
            confirmButton = {
                TextButton(
                    enabled = orgRole.isNotBlank() && orgJustification.trim().length >= 5,
                    onClick = {
                        showOrganizerModal = false
                        scope.launch {
                            runCatching {
                                db.collection("users").document(uid).update(
                                    mapOf(
                                        "organizerInterest" to true,
                                        "organizerApplication" to mapOf(
                                            "institution" to instInput.trim(),
                                            "clubOrDepartment" to deptInput.trim(),
                                            "organizerRole" to orgRole.trim(),
                                            "eventScope" to orgScope.trim(),
                                            "justification" to orgJustification.trim(),
                                            "submittedAt" to java.time.Instant.now().toString(),
                                        ),
                                    ),
                                ).await()
                            }.onSuccess { notice = "Organizer application submitted." }
                                .onFailure { notice = it.localizedMessage ?: "Submission failed." }
                        }
                    },
                ) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { showOrganizerModal = false }) { Text("Cancel") } },
        )
    }
}

@Composable
fun PrivacyLegalScreen(
    db: FirebaseFirestore,
    uid: String,
    initialPublicPortfolio: Boolean,
    initialEmailAlerts: Boolean,
    initialActivityUpdates: Boolean,
    onBack: () -> Unit,
) {
    val auth = remember { OrinFirebase.auth() }
    val scope = rememberCoroutineScope()
    val uriHandler = LocalUriHandler.current

    var publicPortfolio by remember(initialPublicPortfolio) { mutableStateOf(initialPublicPortfolio) }
    var emailAlerts by remember(initialEmailAlerts) { mutableStateOf(initialEmailAlerts) }
    var activityUpdates by remember(initialActivityUpdates) { mutableStateOf(initialActivityUpdates) }
    var status by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        TextButton(onClick = onBack, contentPadding = PaddingValues(horizontal = 4.dp)) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("Back")
        }
        Text("Privacy, Alerts & Security", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)

        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Visibility & Notifications", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Public Portfolio (/u/username)", fontWeight = FontWeight.Medium)
                        Text("Allow anyone with your link to view your achievements", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Switch(checked = publicPortfolio, onCheckedChange = { publicPortfolio = it })
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Email Alerts", Modifier.weight(1f), fontWeight = FontWeight.Medium)
                    Switch(checked = emailAlerts, onCheckedChange = { emailAlerts = it })
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Activity Updates", Modifier.weight(1f), fontWeight = FontWeight.Medium)
                    Switch(checked = activityUpdates, onCheckedChange = { activityUpdates = it })
                }
                Button(
                    onClick = {
                        scope.launch {
                            runCatching {
                                db.collection("users").document(uid).update(
                                    mapOf(
                                        "publicPortfolio" to publicPortfolio,
                                        "notificationSettings" to mapOf("emailAlerts" to emailAlerts, "activityUpdates" to activityUpdates),
                                        "updatedAt" to FieldValue.serverTimestamp(),
                                    ),
                                ).await()
                            }.onSuccess { status = "Privacy preferences saved." }
                                .onFailure { status = it.localizedMessage ?: "Failed to save." }
                        }
                    },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("Save Preferences") }
            }
        }

        PushNotificationSettings(uid)

        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Account Security & Data", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                OutlinedButton(
                    onClick = {
                        val email = auth.currentUser?.email
                        if (!email.isNullOrBlank()) {
                            scope.launch {
                                runCatching { auth.sendPasswordResetEmail(email).await() }
                                    .onSuccess { status = "Password reset link sent to $email." }
                                    .onFailure { status = it.localizedMessage ?: "Unable to send reset email." }
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("Send Password Reset Email") }

                AccountDeletionSettings()
                if (status.isNotBlank()) Text(status, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            TextButton(onClick = { runCatching { uriHandler.openUri(OrinWebRoutes.privacyPolicy()) } }) { Text("Privacy Policy") }
            TextButton(onClick = { runCatching { uriHandler.openUri(OrinWebRoutes.termsOfService()) } }) { Text("Terms of Service") }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SupportScreen(
    db: FirebaseFirestore,
    uid: String,
    displayName: String,
    onBack: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val email = remember { OrinFirebase.auth().currentUser?.email.orEmpty() }
    var subject by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("Technical Issue") }
    var description by remember { mutableStateOf("") }
    var statusMsg by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }

    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = onBack, contentPadding = PaddingValues(horizontal = 4.dp)) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("Back")
        }
        Text("Help & Support", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.ExtraBold)
        Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Submit a ticket to ORIN Operations", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                OutlinedTextField(subject, { subject = it }, label = { Text("Subject *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Technical Issue", "Event Query", "Certificate").forEach { c ->
                        FilterChip(selected = category == c, onClick = { category = c }, label = { Text(c) })
                    }
                }
                OutlinedTextField(description, { description = it }, label = { Text("Details *") }, modifier = Modifier.fillMaxWidth())
                Button(
                    enabled = !busy && subject.trim().length in 2..160 && description.trim().length in 5..4000,
                    onClick = {
                        busy = true
                        scope.launch {
                            runCatching {
                                db.collection("tickets").add(
                                    mapOf(
                                        "userId" to uid,
                                        "userEmail" to email,
                                        "userName" to displayName,
                                        "subject" to subject.trim(),
                                        "category" to category,
                                        "description" to description.trim(),
                                        "status" to "Open",
                                        "createdAt" to FieldValue.serverTimestamp(),
                                    ),
                                ).await()
                            }.onSuccess {
                                statusMsg = "Ticket logged! ORIN support will follow up."
                                subject = ""; description = ""
                            }.onFailure {
                                statusMsg = it.localizedMessage ?: "Failed to submit ticket."
                            }
                            busy = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text(if (busy) "Sending…" else "Submit Ticket") }
                if (statusMsg.isNotBlank()) Text(statusMsg, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
            }
        }
    }
}
