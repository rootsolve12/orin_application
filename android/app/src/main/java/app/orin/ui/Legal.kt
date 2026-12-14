package app.orin.ui

import android.content.Intent
import android.net.Uri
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

/** Terms, privacy, cookies, refunds, contact and trust, in one place with tabs. */
@Composable
fun LegalScreen(api: OrinApi, onBack: () -> Unit) {
    val tabs = listOf("Terms", "Privacy", "Cookies", "Refunds", "Contact", "Trust")
    var tab by remember { mutableStateOf(0) }
    val context = LocalContext.current
    val staff = remember { StaffApi(api) }
    val status = load(tab == 5) { if (tab == 5) runCatching { staff.rpcRows("platform_status").firstOrNull() }.getOrNull() else null }
    val incidents = load(tab == 5) { if (tab == 5) runCatching { staff.rows("platform_incidents", "select" to "id,title,severity,status,started_at", "order" to "started_at.desc", "limit" to "10") }.getOrDefault(emptyList()) else emptyList() }
    fun open(path: String) { runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(WEB + path)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }
    SubScreen("Terms and privacy", onBack) {
        ScrollableTabRow(selectedTabIndex = tab, edgePadding = 0.dp, containerColor = MaterialTheme.colorScheme.background) {
            tabs.forEachIndexed { i, t -> Tab(selected = tab == i, onClick = { tab = i }, text = { Text(t, maxLines = 1, softWrap = false) }) }
        }
        when (tab) {
            0, 1, 3 -> {
                val (name, path, blurb) = when (tab) {
                    0 -> Triple("Terms of use", "/terms", "The rules for using Orin as a student, organizer, evaluator or college admin.")
                    1 -> Triple("Privacy policy", "/privacy", "What Orin collects, why, who can see it, and how to download or delete your data from Settings.")
                    else -> Triple("Refund policy", "/refunds", "How refunds work for paid events. Paid registrations are handled through Razorpay.")
                }
                OrinCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                        Text(blurb, color = mutedColor())
                        Button(onClick = { open(path) }, modifier = Modifier.fillMaxWidth()) { Text("Read the full text") }
                    }
                }
            }
            2 -> OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("No ad or tracking cookies", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    Text(PRACTICES[0].second, color = mutedColor())
                    OutlinedButton(onClick = { open("/cookies") }, modifier = Modifier.fillMaxWidth()) { Text("Cookie policy on the web") }
                }
            }
            4 -> OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Orinfounder", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    Text("Sriperumbudur 602105", color = mutedColor())
                    Text("team.orin.support@gmail.com", color = MaterialTheme.colorScheme.primary)
                    Button(onClick = { runCatching { context.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:team.orin.support@gmail.com")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }, modifier = Modifier.fillMaxWidth()) { Text("Email the team") }
                }
            }
            else -> {
                val s = status.value
                val down = s?.s("maintenance") == "true"
                val open = incidents.value.orEmpty().filter { it.s("status") != "resolved" }
                OrinCard(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(if (down) "Down for maintenance" else if (open.isNotEmpty()) "Open: ${open[0].s("title")}" else "All systems working", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, color = if (down || open.isNotEmpty()) WarningFg else SuccessFg)
                        if (down) s?.s("maintenance_message")?.takeIf { it.isNotBlank() }?.let { Text(it, color = mutedColor()) }
                    }
                }
                Heading("How we protect you")
                PRACTICES.forEach { (t, b) -> OrinCard(Modifier.fillMaxWidth()) { Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) { Text(t, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold); Text(b, style = MaterialTheme.typography.bodyMedium, color = mutedColor()) } } }
                Heading("Incident history")
                val inc = incidents.value.orEmpty()
                if (inc.isEmpty()) Text("No incidents recorded.", color = mutedColor())
                inc.forEach { i -> OrinCard(Modifier.fillMaxWidth()) { Column(Modifier.padding(14.dp)) { Text(i.s("title").orEmpty(), style = MaterialTheme.typography.titleSmall); Text("${label(i.s("status").orEmpty())} · ${shortWhen(i.s("started_at"))}", style = MaterialTheme.typography.bodySmall, color = mutedColor()) } } }
            }
        }
    }
}
