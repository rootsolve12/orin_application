package app.orin.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

// Status colours shared by chips across the app. Pairs are container, content.
internal val SuccessBg = Color(0xFFDFF5E6)
internal val SuccessFg = Color(0xFF17703A)
internal val WarningBg = Color(0xFFFFF1D6)
internal val WarningFg = Color(0xFF8A5A00)
internal val DangerBg = Color(0xFFFFE3E3)
internal val DangerFg = Color(0xFFB42318)
internal val NeutralBg = Color(0xFFF1E9DC)
internal val NeutralFg = Color(0xFF5A4A3A)

@Composable
internal fun mutedColor(): Color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.62f)

/** True inside a hub that already shows the screen title above its inner tabs. */
internal val LocalEmbedded = androidx.compose.runtime.compositionLocalOf { false }

/** One header style for every tab: a bold title, an optional quiet line under it, actions on the right. */
@Composable
internal fun ScreenHeader(title: String, subtitle: String? = null, actions: @Composable RowScope.() -> Unit = {}) {
    val embedded = LocalEmbedded.current
    Row(
        Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = if (embedded) 6.dp else 16.dp, bottom = if (embedded) 0.dp else 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            if (!embedded) Text(title, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
            if (subtitle != null) {
                Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        actions()
    }
}

/** Centred empty screen: a tinted icon, what is missing, how to fix it, and an optional button. */
@Composable
internal fun EmptyState(icon: ImageVector, title: String, body: String, actionLabel: String? = null, onAction: () -> Unit = {}) {
    Column(
        Modifier.fillMaxSize().padding(horizontal = 32.dp, vertical = 24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.size(76.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
            Icon(icon, null, Modifier.size(34.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer)
        }
        Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 20.dp))
        Text(body, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), textAlign = TextAlign.Center, modifier = Modifier.padding(top = 6.dp))
        if (actionLabel != null) {
            Button(onClick = onAction, modifier = Modifier.padding(top = 20.dp)) { Text(actionLabel) }
        }
    }
}

@Composable
internal fun Chip(text: String, container: Color, content: Color) {
    Text(
        text,
        style = MaterialTheme.typography.labelMedium,
        fontWeight = FontWeight.SemiBold,
        color = content,
        maxLines = 1,
        modifier = Modifier.background(container, RoundedCornerShape(50)).padding(horizontal = 10.dp, vertical = 4.dp),
    )
}

@Composable
internal fun IconText(icon: ImageVector, text: String, modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(16.dp), tint = mutedColor())
        Text(text, style = MaterialTheme.typography.bodySmall, color = mutedColor(), maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(start = 6.dp))
    }
}

/** "Wed, 9 Dec · 9:06 pm", in the phone's time zone. */
internal fun shortWhen(iso: String?): String = iso?.let {
    runCatching {
        OffsetDateTime.parse(it).atZoneSameInstant(java.time.ZoneId.systemDefault())
            .format(DateTimeFormatter.ofPattern("EEE, d MMM · h:mm a", Locale.getDefault()))
    }.getOrDefault(it)
} ?: "Date to be announced"

internal fun isPast(iso: String?): Boolean =
    iso != null && runCatching { OffsetDateTime.parse(iso).isBefore(OffsetDateTime.now()) }.getOrDefault(false)

/** The one card style used across the app: warm surface, thin outline, generous corners. */
@Composable
internal fun OrinCard(modifier: Modifier = Modifier, content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) {
    androidx.compose.material3.Card(
        modifier,
        shape = RoundedCornerShape(18.dp),
        colors = androidx.compose.material3.CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        content = content,
    )
}

/** True while the soft keyboard is showing. The window resizes for it, so insets alone do not report it. */
@Composable
internal fun rememberKeyboardUp(): Boolean {
    val view = androidx.compose.ui.platform.LocalView.current
    var up by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(false) }
    androidx.compose.runtime.DisposableEffect(view) {
        val check = android.view.ViewTreeObserver.OnGlobalLayoutListener {
            up = androidx.core.view.ViewCompat.getRootWindowInsets(view)?.isVisible(androidx.core.view.WindowInsetsCompat.Type.ime()) == true
        }
        view.viewTreeObserver.addOnGlobalLayoutListener(check)
        onDispose { view.viewTreeObserver.removeOnGlobalLayoutListener(check) }
    }
    return up
}

/** A photo banner. Shows a quiet tinted block while the photo loads or when the event has none. */
@Composable
internal fun Banner(url: String?, modifier: Modifier = Modifier, content: @Composable androidx.compose.foundation.layout.BoxScope.() -> Unit = {}) {
    Box(modifier.background(MaterialTheme.colorScheme.primaryContainer)) {
        if (!url.isNullOrBlank()) {
            coil.compose.AsyncImage(
                model = url,
                contentDescription = null,
                contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        }
        content()
    }
}
