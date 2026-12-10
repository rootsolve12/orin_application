package com.orin.mobile

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

@Composable
fun RegistrationStatus(
    db: FirebaseFirestore,
    uid: String,
    eventId: String,
    eventMode: String = "",
    isRegistrationOpen: Boolean = true,
    onStatusChanged: ((String?) -> Unit)? = null,
) {
    val scope = rememberCoroutineScope()
    val repository = remember { RegistrationRepository() }
    var confirmCancellation by remember(eventId) { mutableStateOf(false) }
    var cancellationBusy by remember(eventId) { mutableStateOf(false) }
    var cancellationError by remember(eventId) { mutableStateOf("") }
    var canCancel by remember(eventId) { mutableStateOf(false) }
    var loading by remember(eventId) { mutableStateOf(true) }
    var status by remember(eventId) { mutableStateOf("") }
    var organizerNote by remember(eventId) { mutableStateOf("") }
    var checkedIn by remember(eventId) { mutableStateOf(false) }

    DisposableEffect(uid, eventId) {
        val listener = db.collection("events").document(eventId).collection("registrations").document(uid)
            .addSnapshotListener { snapshot, error ->
                loading = false
                if (error != null) {
                    status = "Unable to load registration"
                    canCancel = false
                    onStatusChanged?.invoke(null)
                } else if (snapshot?.exists() == true) {
                    val regStatus = snapshot.safeStr("status").ifEmpty { "Pending" }
                    status = regStatus
                    organizerNote = snapshot.safeStr("organizerNote")
                    checkedIn = snapshot.safeBool("checkedIn")
                    canCancel = isRegistrationOpen && !checkedIn && regStatus in listOf("Pending", "Approved", "Waitlisted")
                    onStatusChanged?.invoke(regStatus)
                } else {
                    status = "Not registered"
                    organizerNote = ""
                    checkedIn = false
                    canCancel = false
                    onStatusChanged?.invoke(null)
                }
            }
        onDispose { listener.remove() }
    }

    if (loading) {
        LinearProgressIndicator(Modifier.fillMaxWidth())
        return
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Card(
            Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)),
        ) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Registration Status", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    OrinStatusPill(status)
                }
                if (status == "Pending") {
                    Text(
                        "Your request is awaiting organizer approval. Check back or watch Inbox notifications.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else if (status == "Waitlisted") {
                    Text(
                        "You are on the waitlist. If an approved participant cancels, the next spot moves automatically.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (organizerNote.isNotBlank()) {
                    Text("Organizer note: $organizerNote", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
                }
            }
        }

        if (status == "Approved" && (eventMode.equals("Offline", true) || eventMode.equals("Hybrid", true) || checkedIn)) {
            AttendancePass(eventId = eventId, checkedIn = checkedIn)
        }

        if (canCancel) {
            OutlinedButton(
                enabled = !cancellationBusy,
                onClick = { confirmCancellation = true },
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
            ) {
                Text(if (cancellationBusy) "Cancelling…" else "Cancel registration")
            }
        }
        if (cancellationError.isNotEmpty()) {
            Text(cancellationError, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
    }

    if (confirmCancellation) {
        AlertDialog(
            onDismissRequest = { confirmCancellation = false },
            title = { Text("Cancel registration?") },
            text = { Text("Your seat may be offered to the next person on the waitlist.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmCancellation = false
                    cancellationBusy = true
                    cancellationError = ""
                    scope.launch {
                        try {
                            repository.cancel(eventId)
                        } catch (error: CancellationException) {
                            throw error
                        } catch (error: Exception) {
                            cancellationError = error.localizedMessage ?: "Could not cancel the registration."
                        } finally {
                            cancellationBusy = false
                        }
                    }
                }) { Text("Cancel registration") }
            },
            dismissButton = { TextButton(onClick = { confirmCancellation = false }) { Text("Keep seat") } },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun RegistrationForm(
    db: FirebaseFirestore,
    uid: String,
    eventId: String,
    event: Event? = null,
    onRegistered: (() -> Unit)? = null,
) {
    val scope = rememberCoroutineScope()
    val repository = remember { RegistrationRepository() }
    val auth = remember { OrinFirebase.auth() }
    var registered by remember(eventId) { mutableStateOf<Boolean?>(null) }
    var open by remember(eventId) { mutableStateOf(false) }
    var step by remember(eventId) { mutableIntStateOf(1) }

    var name by remember { mutableStateOf("") }
    var institution by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var gender by remember { mutableStateOf("Prefer not to say") }

    var userType by remember { mutableStateOf("College Students") }
    var domain by remember { mutableStateOf("Engineering") }
    var course by remember { mutableStateOf("") }
    var specialization by remember { mutableStateOf("") }
    var gradYear by remember { mutableStateOf("2026") }
    var duration by remember { mutableStateOf("4 Years") }
    var agreed by remember { mutableStateOf(false) }

    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var emailVerified by remember { mutableStateOf(auth.currentUser?.isEmailVerified == true) }
    var verifiedMsg by remember { mutableStateOf("") }

    DisposableEffect(uid, eventId) {
        val l = db.collection("events").document(eventId).collection("registrations").document(uid).addSnapshotListener { s, e ->
            registered = if (e == null) s?.exists() else null
        }
        val u = db.collection("users").document(uid).addSnapshotListener { snap, _ ->
            if (snap != null && snap.exists()) {
                if (name.isBlank()) name = snap.getString("displayName").orEmpty()
                if (institution.isBlank()) institution = snap.getString("institution").orEmpty()
                if (mobile.isBlank()) mobile = snap.getString("mobile").orEmpty()
                if (course.isBlank()) course = (snap.getString("degreeProgram") ?: snap.getString("degree")).orEmpty()
                if (gradYear == "2026") {
                    (snap.getString("academicYear") ?: snap.getString("graduationYear"))?.takeIf { it.isNotBlank() }?.let { gradYear = it }
                }
                if (specialization.isBlank()) {
                    ((snap.get("skills") as? List<*>)?.firstOrNull() as? String)?.let { specialization = it }
                }
            }
        }
        onDispose { l.remove(); u.remove() }
    }

    val details = RegistrationDetails(
        name = name,
        institution = institution,
        mobile = mobile,
        consent = agreed,
        gender = gender,
        userType = userType,
        domain = domain,
        course = course,
        specialization = specialization,
        gradYear = gradYear,
        duration = duration,
    )

    if (registered != false) return

    val regOpen = event?.isRegistrationOpen() ?: true
    val fullNoWaitlist = event?.isFullWithoutWaitlist == true
    val campusRestricted = event?.isCampusRestricted == true

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (!emailVerified) {
            Card(
                Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f)),
            ) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Verify your email before registering", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = {
                            scope.launch {
                                runCatching { auth.currentUser?.sendEmailVerification()?.await() }
                                    .onSuccess { verifiedMsg = "Verification email sent." }
                                    .onFailure { verifiedMsg = it.localizedMessage ?: "Failed to send email." }
                            }
                        }) { Text("Send email") }
                        Button(onClick = {
                            scope.launch {
                                runCatching {
                                    auth.currentUser?.reload()?.await()
                                    auth.currentUser?.getIdToken(true)?.await()
                                    emailVerified = auth.currentUser?.isEmailVerified == true
                                }
                                verifiedMsg = if (emailVerified) "Email verified!" else "Not verified yet."
                            }
                        }) { Text("Refresh") }
                    }
                    if (verifiedMsg.isNotBlank()) Text(verifiedMsg, style = MaterialTheme.typography.labelSmall)
                }
            }
        }

        if (campusRestricted) {
            Text(
                "Campus-restricted: requires verified affiliation with ${event.hostingCollege.ifBlank { "the hosting college" }}.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        val ctaLabel = when {
            !regOpen -> "Registration Closed"
            fullNoWaitlist -> "Event Full"
            event != null && event.maxCapacity > 0 && event.registeredCount >= event.maxCapacity && event.waitlistEnabled -> "Join Waitlist"
            else -> "Register Now"
        }
        Button(
            enabled = regOpen && !fullNoWaitlist && emailVerified,
            onClick = {
                step = 1
                error = ""
                open = true
            },
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) {
            Text(ctaLabel)
        }
    }

    if (open) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { if (!busy) open = false },
            sheetState = sheetState,
        ) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .imePadding()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Event Registration", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                        Text("Step $step of 3 · ${event?.title ?: "ORIN Event"}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    OrinStatusPill("Step $step/3")
                }
                LinearProgressIndicator(progress = { step / 3f }, modifier = Modifier.fillMaxWidth())

                when (step) {
                    1 -> {
                        Card(
                            Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.5f)),
                        ) {
                            Text(
                                "Auto-filled from your ORIN profile. Review your contact & campus info.",
                                Modifier.padding(12.dp),
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                        OutlinedTextField(name, { name = it }, label = { Text("Full name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(institution, { institution = it }, label = { Text("Institution / College *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(
                            mobile,
                            { mobile = it },
                            label = { Text("Mobile number (10+ digits) *") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Text("Gender", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Female", "Male", "Non-binary", "Prefer not to say").forEach { g ->
                                FilterChip(selected = gender == g, onClick = { gender = g }, label = { Text(g) })
                            }
                        }
                    }

                    2 -> {
                        Text("Participant Type", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("College Students", "Professional", "School Student", "Fresher").forEach { t ->
                                FilterChip(selected = userType == t, onClick = { userType = t }, label = { Text(t) })
                            }
                        }
                        Text("Domain", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Engineering", "Management", "Arts & Science", "Medical").forEach { d ->
                                FilterChip(selected = domain == d, onClick = { domain = d }, label = { Text(d) })
                            }
                        }
                        OutlinedTextField(course, { course = it }, label = { Text("Course / Degree (e.g. B.Tech)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(specialization, { specialization = it }, label = { Text("Specialization (e.g. Computer Science)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Text("Graduating Year", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("2025", "2026", "2027", "2028", "2029").forEach { y ->
                                FilterChip(selected = gradYear == y, onClick = { gradYear = y }, label = { Text(y) })
                            }
                        }
                        Text("Course Duration", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("4 Years", "3 Years", "2 Years", "5 Years").forEach { dur ->
                                FilterChip(selected = duration == dur, onClick = { duration = dur }, label = { Text(dur) })
                            }
                        }
                    }

                    else -> {
                        Card(
                            Modifier.fillMaxWidth(),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)),
                        ) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Confirm Summary", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                                HorizontalDivider(Modifier.padding(vertical = 4.dp))
                                Text("Name: $name", style = MaterialTheme.typography.bodySmall)
                                Text("Institute: $institution", style = MaterialTheme.typography.bodySmall)
                                Text("Mobile: $mobile", style = MaterialTheme.typography.bodySmall)
                                Text("Track: $userType · $domain", style = MaterialTheme.typography.bodySmall)
                                if (course.isNotBlank() || specialization.isNotBlank()) {
                                    Text("Program: ${listOf(course, specialization, gradYear).filter { it.isNotBlank() }.joinToString(" · ")}", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                            Checkbox(agreed, { agreed = it })
                            Text(
                                "I agree to share my registration details with the event organizer and follow ORIN community rules.",
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }

                if (error.isNotBlank()) {
                    Text(error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }

                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (step > 1) {
                        OutlinedButton(
                            enabled = !busy,
                            onClick = { step -= 1; error = "" },
                            modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                        ) { Text("Back") }
                    } else {
                        OutlinedButton(
                            enabled = !busy,
                            onClick = { open = false },
                            modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                        ) { Text("Cancel") }
                    }
                    if (step < 3) {
                        Button(
                            enabled = !busy,
                            onClick = {
                                if (step == 1 && !details.canAdvanceStep1) {
                                    error = "Enter your full name, institution, and a valid mobile number (8+ digits)."
                                } else {
                                    error = ""
                                    step += 1
                                }
                            },
                            modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                        ) { Text("Next") }
                    } else {
                        Button(
                            enabled = !busy && details.canSubmit,
                            onClick = {
                                busy = true
                                error = ""
                                scope.launch {
                                    try {
                                        repository.register(eventId, details.toRequestFields())
                                        open = false
                                        onRegistered?.invoke()
                                    } catch (failure: CancellationException) {
                                        throw failure
                                    } catch (failure: Exception) {
                                        error = failure.localizedMessage ?: "Registration failed."
                                    } finally {
                                        busy = false
                                    }
                                }
                            },
                            modifier = Modifier.weight(1.2f).heightIn(min = 48.dp),
                        ) { Text(if (busy) "Submitting…" else "Submit Registration") }
                    }
                }
                Spacer(Modifier.heightIn(min = 8.dp))
            }
        }
    }
}
