package app.orin.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.print.PrintManager
import android.webkit.WebView
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material.icons.filled.WorkspacePremium
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.orin.data.CertificateRow
import app.orin.data.OrinApi
import app.orin.data.PassportSkill
import app.orin.data.levelStep
import app.orin.data.nextLevelHint
import app.orin.data.StaffApi
import kotlinx.serialization.json.JsonObject
import java.time.OffsetDateTime

private const val WEB = "https://orin.orinapp.workers.dev"

private fun verifyUrl(code: String) = "$WEB/verify/$code"

private fun linkedInUrl(c: JsonObject, code: String): String {
    val issued = runCatching { OffsetDateTime.parse(c.s("issued_at")) }.getOrNull()
    val q = listOf(
        "startTask" to "CERTIFICATION_NAME",
        "name" to "${c.s("title")} · ${c.s("event_title")}",
        "organizationName" to c.s("college").orEmpty(),
        "issueYear" to (issued?.year?.toString() ?: ""),
        "issueMonth" to (issued?.monthValue?.toString() ?: ""),
        "certUrl" to verifyUrl(code),
        "certId" to code,
    ).joinToString("&") { (k, v) -> "$k=" + Uri.encode(v) }
    return "https://www.linkedin.com/profile/add?$q"
}

private fun printCertificate(context: Context, c: JsonObject, code: String) {
    val html = """
        <html><body style="font-family:sans-serif;text-align:center;padding:60px;border:6px double #1f8a5b;margin:20px">
        <p style="letter-spacing:4px;color:#555">CERTIFICATE OF ${c.s("kind").orEmpty().uppercase()}</p>
        <h1 style="margin:30px 0">${c.s("recipient").orEmpty()}</h1>
        <p>${c.s("title").orEmpty()}</p>
        <p style="color:#555">${c.s("event_title").orEmpty()} · ${c.s("college").orEmpty()}</p>
        <p style="margin-top:50px;font-size:12px;color:#777">Verify at ${verifyUrl(code)}<br>Code ${code}</p>
        </body></html>
    """.trimIndent()
    val web = WebView(context)
    web.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
    web.webViewClient = object : android.webkit.WebViewClient() {
        override fun onPageFinished(view: WebView, url: String?) {
            val pm = context.getSystemService(Context.PRINT_SERVICE) as PrintManager
            pm.print("Orin certificate $code", view.createPrintDocumentAdapter("Orin certificate $code"), null)
        }
    }
}

/** Your certificates and skill passport, plus a box to check anyone's certificate code. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun WalletTab(api: OrinApi) {
    val staff = remember { StaffApi(api) }
    var items by remember { mutableStateOf<List<CertificateRow>?>(null) }
    var skills by remember { mutableStateOf<List<PassportSkill>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var open by remember { mutableStateOf<CertificateRow?>(null) }
    var code by remember { mutableStateOf("") }
    var checked by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { try { items = api.certificates(); skills = api.passport() } catch (e: Exception) { error = friendly(e) } }
    val verify = load(checked) { checked?.let { c -> runCatching { staff.rpcRows("verify_certificate", "p_code" to c) }.getOrDefault(emptyList()) } }
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
        ScreenHeader("Certificates", "Your certificates and skills")
        Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            OrinCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Verify a certificate", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Field("Certificate code", code, { code = it.uppercase().take(24) }, Modifier.weight(1f))
                        Button(enabled = code.length >= 6, onClick = { checked = code.trim() }) { Text("Check") }
                    }
                    val r = verify.value
                    if (checked != null && r != null) {
                        val row = r.firstOrNull()
                        if (row == null) Text("No certificate matches that code. It may have been revoked or mistyped.", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
                        else Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) { Icon(Icons.Default.VerifiedUser, null, tint = SuccessFg); Text("Valid certificate", color = SuccessFg, fontWeight = FontWeight.Bold) }
                            Text("${row.s("recipient")} · ${row.s("title")}", style = MaterialTheme.typography.bodyMedium)
                            Text("${row.s("event_title")} · ${row.s("college")}", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                        }
                    }
                }
            }
            if (skills.isNotEmpty()) {
                Heading("Skill passport")
                Text("A skill is Verified by certified events, not by claiming it.", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                skills.forEach { sk -> SkillCard(sk) }
            }
            Heading("Certificates")
            val list = items
            when {
                error != null -> Text(error!!, color = MaterialTheme.colorScheme.error)
                list == null -> SkeletonList(2, 84.dp)
                list.isEmpty() -> EmptyState(Icons.Default.WorkspacePremium, "No certificates yet", "They appear here when an organizer issues them.")
                else -> list.forEach { c ->
                    OrinCard(Modifier.fillMaxWidth().clickable { open = c }) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Chip(label(c.kind), MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer)
                            Text(c.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text("Issued ${shortWhen(c.issuedAt)}", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                            Text("Code ${c.code}", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
        }
    }
    open?.let { c -> CertificateSheet(staff, c) { open = null } }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CertificateSheet(staff: StaffApi, c: CertificateRow, onClose: () -> Unit) {
    val context = LocalContext.current
    val details = load(c.code) { staff.rpcRows("verify_certificate", "p_code" to c.code).firstOrNull() }
    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 28.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Chip(label(c.kind), MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer)
            Text(c.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
            val d = details.value
            if (d != null) {
                Text("${d.s("recipient")}", style = MaterialTheme.typography.titleSmall)
                Text("${d.s("event_title")} · ${d.s("college")}", color = mutedColor())
            }
            Text("Issued ${shortWhen(c.issuedAt)} · Code ${c.code}", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            Button(enabled = d != null, onClick = { d?.let { printCertificate(context, it, c.code) } }, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.Download, null, Modifier.padding(end = 8.dp)); Text("Download PDF") }
            OutlinedButton(onClick = {
                val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "Verify my Orin certificate: ${verifyUrl(c.code)}")
                runCatching { context.startActivity(Intent.createChooser(send, "Share verification link").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            }, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.Share, null, Modifier.padding(end = 8.dp)); Text("Share verification link") }
            OutlinedButton(enabled = d != null, onClick = { d?.let { runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(linkedInUrl(it, c.code))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } } }, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Default.Link, null, Modifier.padding(end = 8.dp)); Text("Add to LinkedIn") }
        }
    }
}

@Composable
private fun SkillCard(sk: PassportSkill) {
    val step = levelStep(sk.level)
    OrinCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(sk.skill, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                if (step == 0) Chip(sk.level, NeutralBg, NeutralFg) else Chip(sk.level, SuccessBg, SuccessFg)
            }
            androidx.compose.material3.LinearProgressIndicator(progress = { (step + 1) / 4f }, modifier = Modifier.fillMaxWidth())
            if (sk.evidence.isNotEmpty()) Text("Earned at: ${sk.evidence.take(3).joinToString(", ")}${if (sk.evidence.size > 3) " and ${sk.evidence.size - 3} more" else ""}", style = MaterialTheme.typography.bodySmall, color = mutedColor())
            nextLevelHint(sk.evidence.size)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
        }
    }
}
