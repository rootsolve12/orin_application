package app.orin.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.orin.data.MyRegistration
import app.orin.data.OrinApi

/**
 * The entry pass: event name and date on a violet band, the QR code, who it belongs to, and its status.
 * The code is drawn on the phone from the registration id, so the pass opens with no internet.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TicketScreen(api: OrinApi, registrationId: String, title: String, onBack: () -> Unit) {
    // Same payload the web Live Arena shows, so organizers can scan either.
    val bitmap = remember(registrationId) { qrBitmap("orin:checkin:$registrationId") }
    var reg by remember { mutableStateOf<MyRegistration?>(null) }
    var holder by remember { mutableStateOf<String?>(null) }
    var team by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(registrationId) {
        // All three are extras. If there is no connection the pass still shows its code and event name.
        reg = runCatching { api.myRegistrations().firstOrNull { it.id == registrationId } }.getOrNull()
        holder = runCatching { api.profileEdit()?.fullName }.getOrNull()
        team = reg?.teamId?.let { id -> runCatching { api.teamNames(listOf(id))[id] }.getOrNull() }
    }
    val status = reg?.status
    Scaffold(topBar = { TopAppBar(title = { Text("Entry pass") }, navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }) }) { pad ->
        Column(Modifier.padding(pad).fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(
                Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface, RoundedCornerShape(24.dp)),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Column(Modifier.fillMaxWidth().background(AuthViolet, RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)).padding(20.dp)) {
                    Text(reg?.events?.title ?: title, color = Color.White, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    val whenWhere = listOfNotNull(reg?.events?.startsAt?.let { shortWhen(it) }, reg?.events?.venue?.takeIf { it.isNotBlank() }).joinToString(" · ")
                    if (whenWhere.isNotEmpty()) Text(whenWhere, color = Color.White.copy(alpha = 0.85f), style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp))
                }
                Box(Modifier.padding(top = 20.dp).background(Color.White, RoundedCornerShape(12.dp)).padding(10.dp)) {
                    Image(bitmap.asImageBitmap(), contentDescription = "Check-in QR code", modifier = Modifier.size(240.dp))
                }
                Text(holder ?: "Your pass", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 16.dp))
                team?.let { Text("Team $it", style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                if (status != null) {
                    val (text, bg, fg) = when (status) {
                        "approved" -> Triple("Approved", SuccessBg, SuccessFg)
                        "pending" -> Triple("Awaiting approval", WarningBg, WarningFg)
                        "waitlisted" -> Triple("Waitlisted", WarningBg, WarningFg)
                        else -> Triple(status.replaceFirstChar { it.uppercase() }, NeutralBg, NeutralFg)
                    }
                    Box(Modifier.padding(top = 10.dp, bottom = 20.dp)) {
                        androidx.compose.foundation.layout.Row(
                            Modifier.background(bg, RoundedCornerShape(50)).padding(horizontal = 12.dp, vertical = 5.dp),
                            horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically,
                        ) {
                            if (status == "approved") Icon(Icons.Default.Check, null, Modifier.size(14.dp), tint = fg)
                            Text(text, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold, color = fg)
                        }
                    }
                } else Box(Modifier.padding(bottom = 20.dp))
            }
            Text(
                "Saved on this phone, so it opens without internet. Show it to an organizer.",
                style = MaterialTheme.typography.bodySmall, color = mutedColor(), textAlign = TextAlign.Center, modifier = Modifier.padding(top = 18.dp, start = 12.dp, end = 12.dp),
            )
        }
    }
}
