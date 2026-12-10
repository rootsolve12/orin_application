package com.orin.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.storage.FirebaseStorage

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val configured = configureFirebase()
        createActivityNotificationChannel(this)

        val prefs = getSharedPreferences("appearance", MODE_PRIVATE)
        setContent {
            var theme by remember { mutableStateOf(prefs.getString("theme", "System") ?: "System") }
            val dark = theme == "Dark" || (theme == "System" && isSystemInDarkTheme())
            MaterialTheme(colorScheme = if (dark) darkColorScheme(primary = Color(0xFFC9B6FF)) else lightColorScheme(primary = Color(0xFF5635C5))) {
                Surface(Modifier.fillMaxSize()) {
                    if (!configured) Box(Modifier.safeDrawingPadding().padding(24.dp)) { Text("ORIN requires its Firebase Android configuration before connecting.") }
                    else OrinApp(theme) { theme = it; prefs.edit().putString("theme", it).apply() }
                }
            }
        }
    }

    private fun configureFirebase(): Boolean {
        if (!BuildConfig.USE_FIREBASE_EMULATORS) return FirebaseApp.initializeApp(this) != null
        val appName = "orin-local-tests"
        if (FirebaseApp.getApps(this).none { it.name == appName }) {
            val options = FirebaseOptions.Builder()
                .setProjectId("demo-orin")
                .setApplicationId("1:1234567890:android:localemulator")
                .setApiKey("emulator")
                .setStorageBucket("demo-orin.appspot.com")
                .build()
            val app = FirebaseApp.initializeApp(this, options, appName)
            FirebaseAuth.getInstance(app).useEmulator("10.0.2.2", 9099)
            FirebaseFirestore.getInstance(app).useEmulator("10.0.2.2", 8087)
            FirebaseStorage.getInstance(app).useEmulator("10.0.2.2", 9199)
        }
        return true
    }
}
