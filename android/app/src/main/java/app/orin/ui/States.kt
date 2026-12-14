package app.orin.ui

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** A soft, slow sheen over a grey block, gentle enough to sit on any screen. */
@Composable
private fun shimmerBrush(): Brush {
    val base = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)
    val glow = MaterialTheme.colorScheme.outline.copy(alpha = 0.7f)
    val t = rememberInfiniteTransition(label = "skeleton")
    val x by t.animateFloat(0f, 1000f, infiniteRepeatable(tween(1300, easing = LinearEasing), RepeatMode.Restart), label = "x")
    return Brush.linearGradient(listOf(base, glow, base), start = Offset(x - 400f, 0f), end = Offset(x, 0f))
}

/** One grey placeholder block. */
@Composable
internal fun SkeletonBlock(modifier: Modifier = Modifier, height: Dp = 24.dp) {
    Box(modifier.fillMaxWidth().height(height).background(shimmerBrush(), RoundedCornerShape(16.dp)))
}

/** Grey cards where a list will appear, so the page does not jump when the data arrives. */
@Composable
internal fun SkeletonList(count: Int = 4, itemHeight: Dp = 120.dp, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SkeletonBlock(height = 40.dp)
        repeat(count) { SkeletonBlock(height = itemHeight) }
    }
}

/** True while the phone has a network. Starts true so a slow check never flashes the offline notice. */
@Composable
internal fun rememberOnline(): Boolean {
    val context = LocalContext.current
    var online by remember { mutableStateOf(true) }
    DisposableEffect(context) {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        online = cm?.activeNetwork != null
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) { online = true }
            override fun onLost(network: Network) { online = cm?.activeNetwork != null }
        }
        runCatching { cm?.registerDefaultNetworkCallback(cb) }
        onDispose { runCatching { cm?.unregisterNetworkCallback(cb) } }
    }
    return online
}

/** The notice shown on Home with no connection. */
@Composable
internal fun OfflineBanner(modifier: Modifier = Modifier) {
    Column(
        modifier.fillMaxWidth().background(WarningBg, RoundedCornerShape(16.dp)).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text("You’re offline", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, color = WarningFg)
        Text("Showing what was saved on this phone.", style = MaterialTheme.typography.bodySmall, color = WarningFg)
    }
}

/** A full-screen message in a soft card: maintenance, a suspended account, a failed load. */
@Composable
internal fun StateCard(icon: ImageVector, title: String, body: String, primary: Pair<String, () -> Unit>? = null, secondary: Pair<String, () -> Unit>? = null) {
    Box(Modifier.fillMaxSize().padding(20.dp), contentAlignment = Alignment.Center) {
        Column(
            Modifier.fillMaxWidth()
                .background(MaterialTheme.colorScheme.surface, RoundedCornerShape(22.dp))
                .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(22.dp))
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(Modifier.size(68.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
                androidx.compose.material3.Icon(icon, null, Modifier.size(30.dp), tint = MaterialTheme.colorScheme.onPrimaryContainer)
            }
            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 16.dp))
            Text(body, style = MaterialTheme.typography.bodyMedium, color = mutedColor(), textAlign = TextAlign.Center, modifier = Modifier.padding(top = 6.dp, bottom = 18.dp))
            if (primary != null) PillOutlined(primary.first, primary.second)
            if (secondary != null) PillOutlined(secondary.first, secondary.second, modifier = Modifier.padding(top = 10.dp))
        }
    }
}
