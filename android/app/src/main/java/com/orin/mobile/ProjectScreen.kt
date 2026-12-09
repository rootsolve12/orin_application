package com.orin.mobile

import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.storage.FirebaseStorage
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONArray
import org.json.JSONObject

private data class ProjectFile(val path: String, val name: String)

@Composable
fun ProjectScreen(db: FirebaseFirestore, uid: String, eventId: String) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    val storage = remember {
        val app = if (BuildConfig.USE_FIREBASE_EMULATORS) FirebaseApp.getInstance("orin-local-tests")
        else FirebaseApp.getInstance()
        FirebaseStorage.getInstance(app)
    }
    var approved by remember(eventId) { mutableStateOf(false) }
    var draftReady by remember(eventId) { mutableStateOf(false) }
    var locked by remember(eventId) { mutableStateOf(false) }
    var showFinalConfirmation by remember(eventId) { mutableStateOf(false) }
    var url by remember(eventId) { mutableStateOf("") }
    var files by remember(eventId) { mutableStateOf(emptyList<ProjectFile>()) }
    var busy by remember(eventId) { mutableStateOf(false) }
    var status by remember(eventId) { mutableStateOf("") }

    DisposableEffect(eventId, uid) {
        val listener = db.collection("events").document(eventId).collection("registrations").document(uid)
            .addSnapshotListener { snapshot, error ->
                approved = error == null && snapshot?.getString("status") == "Approved"
            }
        onDispose { listener.remove() }
    }

    LaunchedEffect(eventId, uid, approved) {
        if (!approved) return@LaunchedEffect
        try {
            val saved = db.collection("events").document(eventId).collection("submissions").document(uid).get().await()
            locked = saved.getBoolean("isFinalLock") == true
            url = (saved.get("links") as? List<*>)?.firstOrNull()?.let { (it as? Map<*, *>)?.get("url") as? String }.orEmpty()
            files = (saved.get("files") as? List<*>)?.mapNotNull { entry ->
                val file = entry as? Map<*, *> ?: return@mapNotNull null
                val path = file["path"] as? String ?: return@mapNotNull null
                ProjectFile(path, file["name"] as? String ?: "Project file")
            }.orEmpty()
            draftReady = true
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            status = "Could not load the latest project draft."
        }
    }

    fun perform(action: suspend () -> Unit) {
        busy = true
        status = ""
        scope.launch {
            try {
                action()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                status = error.localizedMessage ?: "The project request failed."
            } finally {
                busy = false
            }
        }
    }

    val pickFile = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            perform {
                val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                    ?.use { result -> if (result.moveToFirst()) result.getString(0) else null }
                    ?.take(220) ?: "Project file"
                val safeName = name.replace(Regex("[^A-Za-z0-9._-]"), "_").takeLast(150)
                val path = "submissions/$eventId/$uid/${UUID.randomUUID()}_$safeName"
                storage.reference.child(path).putFile(uri).await()
                files = files + ProjectFile(path, name)
                status = "File uploaded. Save your draft to keep it with the project."
            }
        }
    }

    fun save(final: Boolean) {
        perform {
            val links = JSONArray()
            if (url.isNotBlank()) links.put(JSONObject().put("type", "Project link").put("url", url.trim()))
            val attachments = JSONArray()
            files.forEach { file ->
                attachments.put(JSONObject().put("path", file.path).put("name", file.name))
            }
            api.post("/api/projects/$eventId", JSONObject().put("links", links).put("files", attachments).put("isFinalLock", final))
            locked = final
            status = if (final) "Final submission received." else "Draft saved."
        }
    }

    if (!approved) return
    Text("Project submission", style = MaterialTheme.typography.titleMedium)
    if (status.isNotBlank()) Text(status)
    if (!draftReady) return
    if (locked) {
        Text("Final submission received.")
        return
    }
    OutlinedTextField(url, { url = it }, label = { Text("Project HTTPS link") }, modifier = Modifier.fillMaxWidth())
    files.forEach { file ->
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(file.name, modifier = Modifier.weight(1f))
            TextButton(enabled = !busy, onClick = { files = files - file }) { Text("Remove") }
        }
    }
    TextButton(enabled = !busy && files.size < 10, onClick = {
        pickFile.launch(arrayOf("application/pdf", "application/zip", "text/plain", "image/*"))
    }) { Text("Choose file") }
    val canSave = !busy && (url.isNotBlank() || files.isNotEmpty())
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(enabled = canSave, onClick = { save(false) }) { Text("Save draft") }
        Button(enabled = canSave, onClick = { showFinalConfirmation = true }) { Text("Finalize") }
    }
    if (showFinalConfirmation) {
        AlertDialog(
            onDismissRequest = { showFinalConfirmation = false },
            title = { Text("Finalize your submission?") },
            text = { Text("You cannot edit the project after final submission.") },
            confirmButton = {
                TextButton(onClick = {
                    showFinalConfirmation = false
                    save(true)
                }) { Text("Finalize") }
            },
            dismissButton = {
                TextButton(onClick = { showFinalConfirmation = false }) { Text("Keep editing") }
            },
        )
    }

}
