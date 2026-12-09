package com.orin.mobile

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
fun AttendancePass(eventId: String) {
    val scope = rememberCoroutineScope()
    val api = remember { OrinApiClient() }
    var image by remember(eventId) { mutableStateOf<ImageBitmap?>(null) }
    var busy by remember(eventId) { mutableStateOf(false) }
    var message by remember(eventId) { mutableStateOf("") }

    TextButton(enabled = !busy, onClick = {
        busy = true
        image = null
        message = ""
        scope.launch {
            try {
                val result = api.post("/api/attendance/$eventId/pass", JSONObject())
                val binary = Base64.decode(result.getString("qr").substringAfter(','), Base64.DEFAULT)
                image = checkNotNull(BitmapFactory.decodeByteArray(binary, 0, binary.size)).asImageBitmap()
                val expires = Instant.parse(result.getString("expiresAt")).atZone(ZoneId.systemDefault())
                message = "Valid until ${expires.format(DateTimeFormatter.ofPattern("HH:mm"))}."
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                message = error.localizedMessage ?: "Unable to create a pass."
            } finally {
                busy = false
            }
        }
    }) { Text(if (image == null) "Show QR pass" else "Refresh QR pass") }
    image?.let { Image(it, contentDescription = "ORIN attendance QR pass", modifier = Modifier.size(220.dp)) }
    if (message.isNotBlank()) Text(message)
}
