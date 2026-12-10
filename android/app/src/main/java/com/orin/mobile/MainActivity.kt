package com.orin.mobile

import android.app.Activity
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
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
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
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
            val view = LocalView.current
            if (!view.isInEditMode) {
                SideEffect {
                    val window = (view.context as? Activity)?.window ?: return@SideEffect
                    val controller = WindowCompat.getInsetsController(window, view)
                    controller.isAppearanceLightStatusBars = !dark
                    controller.isAppearanceLightNavigationBars = !dark
                }
            }

            val scheme = if (dark) {
                darkColorScheme(
                    primary = Color(0xFFA78BFA),
                    onPrimary = Color(0xFF1E1042),
                    primaryContainer = Color(0xFF3B2874),
                    onPrimaryContainer = Color(0xFFEDE9FE),
                    secondary = Color(0xFF5EEAD4),
                    secondaryContainer = Color(0xFF134E4A),
                    onSecondaryContainer = Color(0xFFCCFBF1),
                    background = Color(0xFF0B1020),
                    surface = Color(0xFF131A2E),
                    surfaceVariant = Color(0xFF1E2742),
                    onSurfaceVariant = Color(0xFFCBD5E1),
                    outline = Color(0xFF334155),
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
                    background = Color(0xFFF6F7FB),
                    surface = Color.White,
                    surfaceVariant = Color(0xFFF1F5F9),
                    onSurfaceVariant = Color(0xFF475569),
                    outline = Color(0xFFE2E8F0),
                )
            }

            MaterialTheme(colorScheme = scheme) {
                Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    if (!configured) {
                        Box(Modifier.safeDrawingPadding().padding(24.dp)) {
                            Text("ORIN requires its Firebase Android configuration before connecting.")
                        }
                    } else {
                        OrinApp(theme = theme) { nextTheme ->
                            theme = nextTheme
                            prefs.edit().putString("theme", nextTheme).apply()
                        }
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
