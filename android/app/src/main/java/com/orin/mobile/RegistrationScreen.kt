package com.orin.mobile

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
fun RegistrationStatus(db: FirebaseFirestore, uid: String, eventId: String) {
    var status by remember(eventId) { mutableStateOf("Loading registration…") }
    DisposableEffect(uid, eventId) {
        val listener = db.collection("events").document(eventId).collection("registrations").document(uid).addSnapshotListener { snap, err ->
            status = if (err != null) "Unable to load registration" else if (snap?.exists() == true) snap.getString("status") ?: "Registered" else "Not registered"
        }
        onDispose { listener.remove() }
    }
    Text(status)
}
@Composable
fun RegistrationForm(db: FirebaseFirestore, uid: String, eventId: String) {
    val scope = rememberCoroutineScope()
    val repository = remember { RegistrationRepository() }
    var registered by remember(eventId) { mutableStateOf<Boolean?>(null) }
    var open by remember(eventId) { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var institution by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var agreed by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    DisposableEffect(uid, eventId) {
        val l = db.collection("events").document(eventId).collection("registrations").document(uid).addSnapshotListener { s, e ->
            registered = if (e == null) s?.exists() else null
        }
        onDispose { l.remove() }
    }
    if (registered == false) Button(onClick = { open = true }) { Text("Request registration") }
    if (open) AlertDialog(
        onDismissRequest = { if (!busy) open = false },
        title = { Text("Event registration") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(name, { name = it }, label = { Text("Full name") })
                OutlinedTextField(institution, { institution = it }, label = { Text("Institution") })
                OutlinedTextField(mobile, { mobile = it }, label = { Text("Mobile number") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone))
                Row { Checkbox(agreed, { agreed = it }); Text("I agree to submit these details to the event organizer.") }
                if (error.isNotBlank()) Text(error)
            }
        },
        confirmButton = {
            TextButton(enabled = !busy && agreed && name.isNotBlank() && institution.isNotBlank() && mobile.isNotBlank(), onClick = {
                busy = true; error = ""
                val details = mapOf(
                    "firstName" to name.trim().substringBefore(" "),
                    "lastName" to name.trim().substringAfter(" ", ""),
                    "institute" to institution.trim(),
                    "mobile" to mobile.trim()
                )
                scope.launch {
                    try {
                        repository.register(eventId, details)
                        open = false
                    } catch (failure: CancellationException) {
                        throw failure
                    } catch (failure: Exception) {
                        error = failure.localizedMessage ?: "Registration failed."
                    } finally {
                        busy = false
                    }
                }
            }) { Text(if (busy) "Submitting…" else "Submit request") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = { open = false }) { Text("Cancel") } }
    )
}
