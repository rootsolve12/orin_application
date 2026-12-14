package app.orin.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.ui.Alignment
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.OrinApi
import app.orin.data.StaffApi

private const val WEB = "https://orin.orinapp.workers.dev"

private val PRACTICES = listOf(
    "No ad or tracking cookies" to "The only thing Orin keeps on your device is your sign-in session. No advertising or third-party analytics scripts are loaded.",
    "Blind judging" to "Judges score entries without seeing names, so a score reflects the work.",
    "Certificates can be checked" to "Anyone can enter a certificate code on the verify page to see who issued it, to whom, and whether it was revoked.",
    "Payments go through Razorpay" to "Card and UPI details are entered on Razorpay’s checkout. Orin receives the payment result, not the card number.",
    "Staff sessions time out" to "Organizer, college admin and platform admin accounts are signed out after a stretch of inactivity.",
)

/** Terms, privacy, cookies and refunds as chips, then contact details and a way into Trust and status. */
@Composable
fun LegalScreen(api: OrinApi, onBack: () -> Unit) {
    val chips = listOf("Terms", "Privacy", "Cookies", "Refunds")
    var tab by remember { mutableStateOf(0) }
    var trust by remember { mutableStateOf(false) }
    val context = LocalContext.current
    val staff = remember { StaffApi(api) }
    val status = load(trust) { if (trust) runCatching { staff.rpcRows("platform_status").firstOrNull() }.getOrNull() else null }
    val incidents = load(trust) { if (trust) runCatching { staff.rows("platform_incidents", "select" to "id,title,severity,status,started_at", "order" to "started_at.desc", "limit" to "10") }.getOrDefault(emptyList()) else emptyList() }
    fun open(path: String) { runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(WEB + path)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }
    androidx.activity.compose.BackHandler(enabled = trust) { trust = false }

    if (trust) {
        SubScreen("Trust and status", onBack = { trust = false }) {
            val s = status.value
            val down = s?.s("maintenance") == "true"
            val openIncidents = incidents.value.orEmpty().filter { it.s("status") != "resolved" }
            OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Current status", style = MaterialTheme.typography.labelLarge, color = mutedColor())
                    Text(
                        if (status.value == null && status.error == null) "Checking…" else if (down) "Down for maintenance" else if (openIncidents.isNotEmpty()) "Open: ${openIncidents[0].s("title")}" else "All systems working",
                        style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, color = if (down || openIncidents.isNotEmpty()) WarningFg else SuccessFg,
                    )
                    if (down) s?.s("maintenance_message")?.takeIf { it.isNotBlank() }?.let { Text(it, color = mutedColor()) }
                }
            }
            OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(horizontal = 16.dp)) {
                    PRACTICES.forEachIndexed { i, (t, _) ->
                        if (i > 0) androidx.compose.material3.HorizontalDivider()
                        Text(t, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(vertical = 14.dp))
                    }
                }
            }
            Heading("How we protect you")
            PRACTICES.forEach { (t, b) -> OrinCard(Modifier.fillMaxWidth()) { Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) { Text(t, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); Text(b, style = MaterialTheme.typography.bodyMedium, color = mutedColor()) } } }
            Heading("Incident history")
            val inc = incidents.value.orEmpty()
            if (inc.isEmpty()) EmptyBox("No incidents recorded", "When something breaks, it is posted here with times.")
            inc.forEach { i -> OrinCard(Modifier.fillMaxWidth()) { Column(Modifier.padding(14.dp)) { Text(i.s("title").orEmpty(), style = MaterialTheme.typography.titleSmall); Text("${label(i.s("status").orEmpty())} · ${shortWhen(i.s("started_at"))}", style = MaterialTheme.typography.bodySmall, color = mutedColor()) } } }
        }
        return
    }

    SubScreen("Terms & privacy", onBack) {
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            chips.forEachIndexed { i, c -> FilterChip(selected = tab == i, onClick = { tab = i }, label = { Text(c) }) }
        }
        val (name, path, blurb) = when (tab) {
            0 -> Triple("Terms of use", "/terms", "The rules for using Orin as a student, organizer, evaluator or college admin.")
            1 -> Triple("Privacy policy", "/privacy", "What Orin collects, why, who can see it, and how to download or delete your data from Settings.")
            2 -> Triple("Cookies", "/cookies", PRACTICES[0].second)
            else -> Triple("Refund policy", "/refunds", "How refunds work for paid events. Paid registrations are handled through Razorpay.")
        }
        OrinCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text(blurb, color = mutedColor())
                OutlinedButton(onClick = { open(path) }, modifier = Modifier.fillMaxWidth()) { Text("Read the full text") }
            }
        }
        OrinCard(Modifier.fillMaxWidth()) {
            Column {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Contact", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Text("Orinfounder · Sriperumbudur 602105", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    Text(
                        "team.orin.support@gmail.com", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.clickable { runCatching { context.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:team.orin.support@gmail.com")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } },
                    )
                }
                androidx.compose.material3.HorizontalDivider()
                Row(Modifier.fillMaxWidth().clickable { trust = true }.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Trust and status", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                        Text("How Orin handles accounts and data", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    }
                    Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = mutedColor())
                }
            }
        }
    }
}

@Composable
private fun EmptyBox(title: String, body: String) {
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.fillMaxWidth().padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            Text(body, style = MaterialTheme.typography.bodySmall, color = mutedColor(), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        }
    }
}
