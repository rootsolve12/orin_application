package com.orin.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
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
            val scheme = if (dark) {
                darkColorScheme(
                    primary = Color(0xFFC9B6FF),
                    onPrimary = Color(0xFF28125E),
                    primaryContainer = Color(0xFF4527A0),
                    onPrimaryContainer = Color(0xFFEDE7F6),
                    secondary = Color(0xFF5EEAD4),
                    secondaryContainer = Color(0xFF134E4A),
                    onSecondaryContainer = Color(0xFFCCFBF1),
                    background = Color(0xFF0F172A),
                    surface = Color(0xFF1E293B),
                )
            } else {
                lightColorScheme(
                    primary = Color(0xFF6D28D9),
                    onPrimary = Color.White,
                    primaryContainer = Color(0xFFEDE9FE),
                    onPrimaryContainer = Color(0xFF4C1D95),
                    secondary = Color(0xFF0F766E),
                    secondaryContainer = Color(0xFFCCFBF1),
                    onSecondaryContainer = Color(0xFF134E4A),
                    background = Color(0xFFF8FAFC),
                    surface = Color.White,
                )
            }
            MaterialTheme(colorScheme = scheme) {
                Surface(Modifier.fillMaxSize()) {
                    OrinApp(theme = theme, firebaseConfigured = configured) { nextTheme ->
                        theme = nextTheme
                        prefs.edit().putString("theme", nextTheme).apply()
                    }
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
