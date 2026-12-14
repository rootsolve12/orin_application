package app.orin

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import app.orin.data.OrinApi
import app.orin.ui.EventDetailScreen
import app.orin.ui.CollegeAdminApp
import app.orin.ui.PlatformAdminApp
import app.orin.ui.OrganizerApp
import app.orin.ui.OrganizerProfileScreen
import app.orin.ui.HomeScreen
import app.orin.ui.OrinTheme
import app.orin.ui.LocalThemeController
import app.orin.ui.ThemeController
import app.orin.ui.AuthScreen
import app.orin.ui.GateScreen
import app.orin.ui.OnboardingScreen
import app.orin.ui.ProfileEditScreen
import app.orin.ui.WelcomeScreen
import app.orin.ui.QuizScreen
import app.orin.ui.ReviewQueueScreen
import app.orin.ui.ReviewScreen
import app.orin.ui.TicketScreen
import app.orin.ui.TeamSpaceScreen
import app.orin.ui.WorkspaceScreen

/** What the browser sent back after Google sign-in: a code to exchange, or an error to show. */
data class OAuthResult(val code: String?, val error: String?)

class MainActivity : ComponentActivity(), com.razorpay.PaymentResultListener {
    private var oauth by mutableStateOf<OAuthResult?>(null)
    private var themeMode by mutableStateOf("system")

    override fun onPaymentSuccess(paymentId: String?) { app.orin.ui.PaymentBridge.onResult?.invoke(true, null) }
    override fun onPaymentError(code: Int, message: String?) { app.orin.ui.PaymentBridge.onResult?.invoke(false, if (code == com.razorpay.Checkout.PAYMENT_CANCELED) "Payment cancelled. You can try again." else "The payment didn’t go through. You haven’t been charged, or any charge will be refunded.") }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        com.razorpay.Checkout.preload(applicationContext)
        val api = OrinApi(applicationContext)
        readCallback(intent)
        val ui = getSharedPreferences("orin_ui", MODE_PRIVATE)
        themeMode = ui.getString("theme", "system") ?: "system"
        val controller = ThemeController(themeMode) { m -> themeMode = m; ui.edit().putString("theme", m).apply() }
        setContent {
            CompositionLocalProvider(LocalThemeController provides ThemeController(themeMode, controller.set)) {
                OrinTheme(themeMode) { OrinApp(api, oauth) { oauth = null } }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        readCallback(intent)
    }

    private fun readCallback(intent: Intent?) {
        val data = intent?.data ?: return
        if (data.scheme != "app.orin" || data.host != "auth-callback") return
        val code = data.getQueryParameter("code")
        val error = data.getQueryParameter("error_description") ?: data.getQueryParameter("error")
        oauth = OAuthResult(code, error)
    }
}

@Composable
fun OrinApp(api: OrinApi, oauth: OAuthResult? = null, onOAuthHandled: () -> Unit = {}) {
    val nav = rememberNavController()
    var signedIn by remember { mutableStateOf(api.signedIn) }
    val context = androidx.compose.ui.platform.LocalContext.current
    val ui = remember { context.getSharedPreferences("orin_ui", android.content.Context.MODE_PRIVATE) }
    val start = when {
        signedIn -> "gate"
        ui.getBoolean("welcome_seen", false) -> "sign-in"
        else -> "welcome"
    }
    DisposableEffect(api) {
        val main = android.os.Handler(android.os.Looper.getMainLooper())
        api.onSessionLost = {
            main.post {
                signedIn = false
                nav.navigate("sign-in") { popUpTo(0) { inclusive = true }; launchSingleTop = true }
            }
        }
        onDispose { api.onSessionLost = null }
    }
    LaunchedEffect(oauth) {
        val result = oauth ?: return@LaunchedEffect
        // Clear the result only when done. Clearing it first changes this effect's key, which cancels
        // the code exchange mid-request ("coroutine scope left the composition") and shows as a failure.
        try {
            if (result.code != null) {
                api.completeOAuth(result.code)
                signedIn = true
                nav.navigate("gate") { popUpTo(0) { inclusive = true } }
            } else {
                Toast.makeText(context, result.error ?: "Google sign-in was cancelled.", Toast.LENGTH_LONG).show()
            }
        } catch (e: kotlin.coroutines.cancellation.CancellationException) {
            throw e
        } catch (e: Exception) {
            Toast.makeText(context, e.message ?: "Google sign-in failed. Try again.", Toast.LENGTH_LONG).show()
        } finally {
            onOAuthHandled()
        }
    }
    NavHost(navController = nav, startDestination = start) {
        composable("welcome") {
            WelcomeScreen(
                onGetStarted = {
                    ui.edit().putBoolean("welcome_seen", true).apply()
                    nav.navigate("sign-up") { popUpTo("welcome") { inclusive = true } }
                },
                onHaveAccount = {
                    ui.edit().putBoolean("welcome_seen", true).apply()
                    nav.navigate("sign-in") { popUpTo("welcome") { inclusive = true } }
                },
            )
        }
        for (route in listOf("sign-in", "sign-up")) {
            composable(route) {
                AuthScreen(
                    api,
                    onGoogle = {
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(api.googleAuthUrl()))) }
                            .onFailure { Toast.makeText(context, "No browser found to open Google sign-in.", Toast.LENGTH_LONG).show() }
                    },
                    onDone = {
                        signedIn = true
                        nav.navigate("gate") { popUpTo(route) { inclusive = true } }
                    },
                    startAtSignUp = route == "sign-up",
                    onLegal = { nav.navigate("staff/legal") },
                )
            }
        }
        composable("gate") {
            GateScreen(
                api,
                onOnboard = { nav.navigate("onboarding") { popUpTo("gate") { inclusive = true } } },
                onHome = { nav.navigate("home") { popUpTo("gate") { inclusive = true } } },
            )
        }
        composable("onboarding") {
            OnboardingScreen(api) { nav.navigate("home") { popUpTo("onboarding") { inclusive = true } } }
        }
        composable("home") {
            HomeScreen(
                api,
                onEvent = { nav.navigate("event/$it") },
                onTicket = { id, title -> nav.navigate("ticket/$id/${android.net.Uri.encode(title)}") },
                onWorkspace = { e, r, t -> nav.navigate("workspace/$e/$r/${android.net.Uri.encode(t)}") },
                onTeam = { id, t -> nav.navigate("team/$id/${android.net.Uri.encode(t)}") },
                onJudge = { e, t -> nav.navigate("judge/$e/${android.net.Uri.encode(t)}") },
                onProfile = { nav.navigate("profile") },
                onStaff = { nav.navigate("staff/$it") },
                onSignOut = {
                    api.signOut()
                    signedIn = false
                    nav.navigate("sign-in") { popUpTo("home") { inclusive = true } }
                },
            )
        }
        composable("staff/organizer") {
            OrganizerApp(api, onExit = { nav.popBackStack() }, onOpenEvent = { id -> nav.navigate("event/$id") })
        }
        composable("staff/legal") { app.orin.ui.LegalScreen(api, onBack = { nav.popBackStack() }) }
        composable("staff/college") { CollegeAdminApp(api, onExit = { nav.popBackStack() }) }
        composable("staff/admin") { PlatformAdminApp(api, onExit = { nav.popBackStack() }) }
        composable("profile") { ProfileEditScreen(api, onBack = { nav.popBackStack() }) }
        composable("event/{id}", arguments = listOf(navArgument("id") { type = NavType.StringType })) {
            EventDetailScreen(
                api, it.arguments!!.getString("id")!!,
                onBack = { nav.popBackStack() },
                onOrganizer = { u -> nav.navigate("organizer/$u") },
            )
        }
        composable("organizer/{user}") {
            OrganizerProfileScreen(api, it.arguments!!.getString("user")!!, onEvent = { id -> nav.navigate("event/$id") }, onBack = { nav.popBackStack() })
        }
        composable("workspace/{event}/{reg}/{title}") {
            val a = it.arguments!!
            WorkspaceScreen(api, a.getString("event")!!, a.getString("reg")!!, a.getString("title").orEmpty(), onQuiz = { r, t -> nav.navigate("quiz/$r/${android.net.Uri.encode(t)}") }, onBack = { nav.popBackStack() })
        }
        composable("team/{team}/{title}") {
            TeamSpaceScreen(api, it.arguments!!.getString("team")!!, it.arguments!!.getString("title").orEmpty(), onBack = { nav.popBackStack() })
        }
        composable("quiz/{round}/{title}") {
            QuizScreen(api, it.arguments!!.getString("round")!!, it.arguments!!.getString("title").orEmpty(), onBack = { nav.popBackStack() })
        }
        composable("judge/{event}/{title}") {
            val a = it.arguments!!
            val eventId = a.getString("event")!!
            ReviewQueueScreen(
                api, eventId, a.getString("title").orEmpty(),
                onOpen = { r -> nav.navigate("review/${r.submissionId}/${r.roundId}/${android.net.Uri.encode(r.label)}") },
                onBack = { nav.popBackStack() },
            )
        }
        composable("review/{sub}/{round}/{label}") {
            val a = it.arguments!!
            ReviewScreen(api, a.getString("sub")!!, a.getString("round")!!, a.getString("label").orEmpty(), onBack = { nav.popBackStack() })
        }
        composable("ticket/{id}/{title}") {
            TicketScreen(api, it.arguments!!.getString("id")!!, it.arguments!!.getString("title").orEmpty(), onBack = { nav.popBackStack() })
        }
    }
}
