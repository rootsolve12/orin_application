package app.orin.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import kotlinx.serialization.json.contentOrNull
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Organizer, college and platform screens use a green accent so staff always know which side they are on. */
@Composable
internal fun StaffTheme(content: @Composable () -> Unit) {
    val base = MaterialTheme.colorScheme
    val dark = base.background.luminance() < 0.5f
    val scheme: ColorScheme = if (dark) base.copy(
        primary = Color(0xFF5FD39B), onPrimary = Color(0xFF06301F),
        primaryContainer = Color(0xFF1B4A36), onPrimaryContainer = Color(0xFFC9F2DD),
    ) else base.copy(
        primary = Color(0xFF1F8A5B), onPrimary = Color.White,
        primaryContainer = Color(0xFFDDF4E8), onPrimaryContainer = Color(0xFF0F5A3A),
    )
    MaterialTheme(colorScheme = scheme, typography = MaterialTheme.typography, shapes = MaterialTheme.shapes, content = content)
}

/** What a loader gives back: the value once it arrives, an error message if it fails, and a way to ask again. */
internal class Loaded<T>(val value: T?, val error: String?, val reload: () -> Unit)

@Composable
internal fun <T> load(key: Any?, block: suspend () -> T): Loaded<T> {
    var value by remember(key) { mutableStateOf<T?>(null) }
    var error by remember(key) { mutableStateOf<String?>(null) }
    var tick by remember(key) { mutableIntStateOf(0) }
    LaunchedEffect(key, tick) {
        try { value = block(); error = null } catch (e: Exception) { error = friendly(e) }
    }
    return Loaded(value, error) { tick++ }
}

/** Runs one write at a time and keeps the last error or confirmation to show under the controls. */
internal class Runner(private val scope: CoroutineScope) {
    var busy by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)
    var note by mutableStateOf<String?>(null)

    fun run(done: String? = null, after: () -> Unit = {}, block: suspend () -> Unit) {
        if (busy) return
        scope.launch {
            busy = true; error = null; note = null
            try { block(); note = done; after() } catch (e: Exception) { error = friendly(e) }
            busy = false
        }
    }
}

@Composable
internal fun rememberRunner(): Runner {
    val scope = rememberCoroutineScope()
    return remember { Runner(scope) }
}

@Composable
internal fun RunnerMessages(r: Runner) {
    r.error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
    r.note?.let { Text(it, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall) }
}

@Composable
internal fun Field(label: String, value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier, lines: Int = 1, number: Boolean = false, hint: String? = null) {
    OutlinedTextField(
        value = value, onValueChange = onChange, label = { Text(label) },
        supportingText = hint?.let { { Text(it) } },
        singleLine = lines == 1, minLines = lines,
        keyboardOptions = if (number) KeyboardOptions(keyboardType = KeyboardType.Number) else KeyboardOptions.Default,
        modifier = modifier.fillMaxWidth(),
    )
}

@Composable
internal fun Confirm(title: String, body: String, action: String, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { Text(body) },
        confirmButton = { Button(onClick = { onConfirm(); onDismiss() }) { Text(action) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
internal fun Heading(text: String, modifier: Modifier = Modifier, trailing: @Composable () -> Unit = {}) {
    Row(modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
        Text(text, style = MaterialTheme.typography.titleMedium, fontWeight = androidx.compose.ui.text.font.FontWeight.SemiBold)
        trailing()
    }
}

internal fun statusChipColors(status: String): Pair<Color, Color> = when (status) {
    "approved", "published", "completed", "advanced", "active", "open", "resolved" -> SuccessBg to SuccessFg
    "pending", "pending_approval", "waitlisted", "registration_closed", "invited" -> WarningBg to WarningFg
    "rejected", "eliminated", "declined", "suspended" -> DangerBg to DangerFg
    "in_progress" -> Color(0xFFDDF4E8) to Color(0xFF0F5A3A)
    else -> NeutralBg to NeutralFg
}

@Composable
internal fun StatusChip(status: String) {
    val (bg, fg) = statusChipColors(status)
    Chip(status.replace('_', ' ').replaceFirstChar { it.uppercase() }, bg, fg)
}

@Composable
internal fun Col(modifier: Modifier = Modifier, gap: Int = 12, content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) =
    Column(modifier, verticalArrangement = Arrangement.spacedBy(gap.dp), content = content)

private val inputFmt = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")

/** An ISO time as the "2027-01-23 09:00" text people type in the wizard, in the phone's zone. */
internal fun toInput(iso: String?): String = iso?.let {
    runCatching { OffsetDateTime.parse(it).atZoneSameInstant(ZoneId.systemDefault()).format(inputFmt) }.getOrDefault("")
}.orEmpty()

/** The reverse. Blank means "not set"; null means the text is not a valid date and time. */
internal fun fromInput(text: String): Result<String?> {
    if (text.isBlank()) return Result.success(null)
    return runCatching { LocalDateTime.parse(text.trim().replace(' ', 'T')).atZone(ZoneId.systemDefault()).toOffsetDateTime().toString() }
}

internal fun kotlinx.serialization.json.JsonObject.s(key: String): String? = (this[key] as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull
internal fun kotlinx.serialization.json.JsonObject.n(key: String): Int = s(key)?.toDoubleOrNull()?.toInt() ?: 0
internal fun kotlinx.serialization.json.JsonObject.obj(key: String): kotlinx.serialization.json.JsonObject? = this[key] as? kotlinx.serialization.json.JsonObject

/** A scrolling sub-screen with a back arrow, used by every college and platform page. */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
internal fun SubScreen(title: String, onBack: () -> Unit, actions: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit = {}, content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) {
    androidx.compose.material3.Scaffold(topBar = {
        androidx.compose.material3.TopAppBar(
            title = { Text(title, maxLines = 1) },
            navigationIcon = { androidx.compose.material3.IconButton(onClick = onBack) { androidx.compose.material3.Icon(androidx.compose.material.icons.Icons.AutoMirrored.Filled.ArrowBack, "Back") } },
            actions = actions,
        )
    }) { pad ->
        Column(Modifier.padding(pad).fillMaxSize().verticalScroll(androidx.compose.foundation.rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp), content = content)
    }
}

@Composable
internal fun LoadedText(l: Loaded<*>) {
    if (l.value == null) { if (l.error != null) Text(l.error, color = MaterialTheme.colorScheme.error) else androidx.compose.material3.CircularProgressIndicator() }
}
