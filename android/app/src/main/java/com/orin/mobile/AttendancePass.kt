package com.orin.mobile

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
fun AttendancePass(eventId: String, checkedIn: Boolean = false) {
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    var image by remember(eventId) { mutableStateOf<ImageBitmap?>(null) }
    var busy by remember(eventId) { mutableStateOf(false) }
    var expiresLabel by remember(eventId) { mutableStateOf("") }
    var errorMsg by remember(eventId) { mutableStateOf("") }

    fun loadPass() {
        busy = true
        errorMsg = ""
        scope.launch {
            try {
                val result = api.post("/api/attendance/$eventId/pass", JSONObject())
                val binary = Base64.decode(result.getString("qr").substringAfter(','), Base64.DEFAULT)
                image = checkNotNull(BitmapFactory.decodeByteArray(binary, 0, binary.size)).asImageBitmap()
                val expires = Instant.parse(result.getString("expiresAt")).atZone(ZoneId.systemDefault())
                expiresLabel = "Valid until ${expires.format(DateTimeFormatter.ofPattern("HH:mm"))} (10-min single-use)"
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                errorMsg = error.localizedMessage ?: "Unable to create an attendance pass."
            } finally {
                busy = false
            }
        }
    }

    Card(
        Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)),
    ) {
        Column(
            Modifier.padding(16.dp).fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Digital Check-In Pass", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                OrinStatusPill(if (checkedIn) "Checked In" else "Pending Check-In")
            }

            if (checkedIn) {
                Text(
                    "Your attendance has already been scanned and verified by the organizer.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.fillMaxWidth(),
                )
            } else {
                image?.let { qrBitmap ->
                    // Pure white high-contrast QR backing so optical scanners read cleanly in dark mode.
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(16.dp))
                            .background(Color.White)
                            .padding(14.dp),
                    ) {
                        Image(qrBitmap, contentDescription = "ORIN attendance QR pass", modifier = Modifier.size(210.dp))
                    }
                    if (expiresLabel.isNotBlank()) {
                        Text(expiresLabel, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                if (errorMsg.isNotBlank()) {
                    Text(errorMsg, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error, modifier = Modifier.fillMaxWidth())
                }
                if (busy) {
                    CircularProgressIndicator(Modifier.size(28.dp))
                } else if (image == null) {
                    Button(onClick = { loadPass() }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                        Text("Show QR Pass")
                    }
                } else {
                    OutlinedButton(onClick = { loadPass() }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                        Text("Refresh QR Pass")
                    }
                }
            }
        }
    }
}
