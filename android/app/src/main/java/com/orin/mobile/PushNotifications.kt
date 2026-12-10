package com.orin.mobile

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.json.JSONObject

private const val CHANNEL = "orin_activity"

class PushNotifications(private val context: Context) {
    private val settings = context.getSharedPreferences("push_notifications", Context.MODE_PRIVATE)

    fun isOptedIn(uid: String): Boolean = settings.getString("enabled_for", null) == uid

    suspend fun enable(uid: String) {
        val messaging = FirebaseMessaging.getInstance()
        val token = messaging.token.await()
        OrinApiClient().post("/api/push-devices/register", JSONObject().put("token", token))
        messaging.isAutoInitEnabled = true
        settings.edit().putString("enabled_for", uid).apply()
    }

    suspend fun disable(uid: String) {
        if (BuildConfig.USE_FIREBASE_EMULATORS || !isOptedIn(uid)) return
        val messaging = FirebaseMessaging.getInstance()
        messaging.isAutoInitEnabled = false
        settings.edit().remove("enabled_for").apply()
        try {
            val token = messaging.token.await()
            OrinApiClient().post("/api/push-devices/revoke", JSONObject().put("token", token))
        } finally {
            messaging.deleteToken().await()
        }
    }
}

@Composable
fun PushNotificationSettings(uid: String) {
    if (BuildConfig.USE_FIREBASE_EMULATORS) return
    val context = LocalContext.current
    val settings = remember(context) { PushNotifications(context) }
    val scope = rememberCoroutineScope()
    var enabled by remember(uid) { mutableStateOf(settings.isOptedIn(uid)) }
    var busy by remember(uid) { mutableStateOf(false) }
    var message by remember(uid) { mutableStateOf("") }

    fun toggle(enable: Boolean) {
        if (busy) return
        busy = true
        message = ""
        scope.launch {
            try {
                if (enable) settings.enable(uid) else settings.disable(uid)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (failure: Exception) {
                message = failure.localizedMessage ?: "Unable to change push notifications."
            } finally {
                enabled = settings.isOptedIn(uid)
                busy = false
            }
        }
    }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) toggle(true) else message = "Allow notifications in Android settings to enable push."
    }

    TextButton(enabled = !busy, onClick = {
        if (!enabled && Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else toggle(!enabled)
    }) { Text(if (enabled) "Turn off push notifications" else "Enable push notifications") }
    if (message.isNotEmpty()) Text(message)
}

fun createActivityNotificationChannel(context: Context) {
    val manager = context.getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(NotificationChannel(CHANNEL, "ORIN activity", NotificationManager.IMPORTANCE_DEFAULT))
}

class OrinMessagingService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        createActivityNotificationChannel(this)
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val notification = Notification.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("ORIN")
            .setContentText("You have a new update in Activity.")
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        getSystemService(NotificationManager::class.java).notify(message.messageId?.hashCode() ?: 0, notification)
    }
}
