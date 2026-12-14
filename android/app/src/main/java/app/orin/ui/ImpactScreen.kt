package app.orin.ui

import android.content.Intent
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.ImpactLine
import app.orin.data.ImpactSection
import app.orin.data.OrinApi
import app.orin.data.StaffApi
import app.orin.data.impactReport
import app.orin.data.impactText
import app.orin.data.writeImpactPdf

/** After an event: the headline numbers, how people moved through it, and a PDF to keep or send on. */
@Composable
internal fun ImpactScreen(api: OrinApi, staff: StaffApi, eventId: String, onBack: () -> Unit) {
    val ev = load(eventId) { staff.organizedEvent(eventId) }
    val rounds = load(eventId) { api.rounds(eventId) }
    val regs = load(eventId) { staff.registrations(eventId) }
    val subs = load(rounds.value?.map { it.id }) { staff.submissionCounts(rounds.value.orEmpty().map { it.id }) }
    val certs = load(eventId) { staff.rows("certificates", "select" to "id", "event_id" to "eq.$eventId") }
    val paid = load(eventId) { staff.rows("registrations", "select" to "id", "event_id" to "eq.$eventId", "payment_status" to "eq.paid") }
    val context = LocalContext.current

    val e = ev.value
    val all = regs.value
    val rs = rounds.value
    val certCount = certs.value?.size
    val paidCount = paid.value?.size
    val ready = e != null && all != null && rs != null && certCount != null && paidCount != null && subs.value != null
    val error = ev.error ?: regs.error ?: rounds.error ?: certs.error ?: paid.error

    val approved = all?.count { it.status == "approved" } ?: 0
    val checkedIn = all?.count { it.checkedInAt != null } ?: 0
    val last = rs?.lastOrNull()?.let { subs.value?.get(it.id) }
    val lines: List<ImpactLine> = if (ready) impactReport(all!!.size, approved, checkedIn, last, certCount!!, paidCount!!, e!!.feeAmount) else emptyList()
    val funnel: List<ImpactLine> = if (ready) buildList {
        add(ImpactLine("Registered", "${all!!.size}"))
        add(ImpactLine("Approved", "$approved"))
        rs!!.forEach { r -> add(ImpactLine("${r.name}: submitted", "${subs.value?.get(r.id) ?: 0}")) }
    } else emptyList()
    val sections = listOf(ImpactSection("Headline numbers", lines), ImpactSection("Participation funnel", funnel))

    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/pdf")) { uri ->
        if (uri != null && e != null) {
            runCatching { context.contentResolver.openOutputStream(uri)?.use { writeImpactPdf(it, e.title, "Impact report · ${shortWhen(e.startsAt)}", sections) } }
                .onSuccess { Toast.makeText(context, "Saved the PDF.", Toast.LENGTH_SHORT).show() }
                .onFailure { Toast.makeText(context, "Could not save the PDF.", Toast.LENGTH_LONG).show() }
        }
    }

    StaffTheme {
        SubScreen("Impact report", onBack) {
            when {
                error != null -> Text(error, color = MaterialTheme.colorScheme.error)
                !ready -> SkeletonList(3, 90.dp)
                else -> {
                    Text(e!!.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text(shortWhen(e.startsAt), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Stat("${all!!.size}", "Registered", Modifier.weight(1f))
                        Stat("$approved", "Approved", Modifier.weight(1f))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Stat(lines.firstOrNull { it.label == "Attendance" }?.value?.substringAfter("(")?.removeSuffix(")") ?: "n/a", "Attended", Modifier.weight(1f))
                        Stat("$certCount", "Certificates", Modifier.weight(1f))
                    }
                    Heading("Participation funnel")
                    OrinCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            funnel.forEach { l ->
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(l.label, style = MaterialTheme.typography.bodyMedium, color = mutedColor())
                                    Text(l.value, style = MaterialTheme.typography.labelLarge)
                                }
                            }
                        }
                    }
                    Heading("Details")
                    OrinCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            lines.forEach { l ->
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(l.label, style = MaterialTheme.typography.bodyMedium, color = mutedColor())
                                    Text(l.value, style = MaterialTheme.typography.labelLarge)
                                }
                            }
                        }
                    }
                    Button(onClick = { save.launch("orin-impact-report.pdf") }, modifier = Modifier.fillMaxWidth()) { Text("Save as PDF") }
                    OutlinedButton(
                        onClick = {
                            val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, impactText(e.title, lines))
                            context.startActivity(Intent.createChooser(send, "Share impact report"))
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) { Text("Share as text") }
                }
            }
        }
    }
}
