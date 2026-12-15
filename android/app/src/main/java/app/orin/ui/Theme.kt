package app.orin.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.graphics.Color

// Colors ported from the Orin atlas student shell (src/index.css on the web).
private val LightScheme = lightColorScheme(
    primary = Color(0xFF7A5AF0),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFEFE8FF),
    onPrimaryContainer = Color(0xFF5628DC),
    background = Color(0xFFFBF4EA),
    onBackground = Color(0xFF2D241D),
    surface = Color(0xFFFFFCF7),
    onSurface = Color(0xFF2D241D),
    outline = Color(0xFFEADCC8),
    secondary = Color(0xFFFF7A59),
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFFFE8DF),
    onSecondaryContainer = Color(0xFFB0431F),
    tertiary = Color(0xFFFFB020),
    error = Color(0xFFC62828),
)

private val DarkScheme = darkColorScheme(
    primary = Color(0xFFA78BFF),
    onPrimary = Color(0xFF1F0F5C),
    primaryContainer = Color(0xFF3B2D78),
    onPrimaryContainer = Color(0xFFE6DDFF),
    background = Color(0xFF1B1612),
    onBackground = Color(0xFFF3EADF),
    surface = Color(0xFF26201B),
    onSurface = Color(0xFFF3EADF),
    surfaceVariant = Color(0xFF332B24),
    onSurfaceVariant = Color(0xFFD8CBBB),
    outline = Color(0xFF45392F),
    secondary = Color(0xFFFF9378),
    onSecondary = Color(0xFF3A1409),
    secondaryContainer = Color(0xFF5C2D1F),
    onSecondaryContainer = Color(0xFFFFDACE),
    tertiary = Color(0xFFFFC857),
    error = Color(0xFFFF8A80),
)

/** "system", "light" or "dark". Settings changes it; the choice is kept on the phone. */
class ThemeController(val mode: String, val set: (String) -> Unit)

val LocalThemeController = compositionLocalOf { ThemeController("system") {} }

@Composable
fun OrinTheme(mode: String = "system", content: @Composable () -> Unit) {
    val dark = mode == "dark" || (mode == "system" && isSystemInDarkTheme())
    MaterialTheme(colorScheme = if (dark) DarkScheme else LightScheme) {
        // Paint the app background once, so screens without a Scaffold are not left on the light window colour.
        androidx.compose.material3.Surface(color = MaterialTheme.colorScheme.background, modifier = androidx.compose.ui.Modifier.fillMaxSize(), content = content)
    }
}
