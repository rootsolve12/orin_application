package com.orin.mobile

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.UserProfileChangeRequest
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

private data class MobileSlide(
    val tag: String,
    val title: String,
    val subtitle: String,
    val roleTarget: String,
    val ctaLabel: String,
)

private val MOBILE_SLIDES = listOf(
    MobileSlide(
        tag = "01 · DISCOVER & COMPETE",
        title = "Skill-Matched Events",
        subtitle = "Browse hackathons, workshops, and sprints with live capacity and multi-round timelines.",
        roleTarget = "participant",
        ctaLabel = "Try Student Demo",
    ),
    MobileSlide(
        tag = "02 · TEAMS & QR PASSES",
        title = "Collaborate & Check In",
        subtitle = "Chat in invite-code teams, lock deliverables, and carry your dynamic QR attendance pass.",
        roleTarget = "participant",
        ctaLabel = "Open Student Workspace",
    ),
    MobileSlide(
        tag = "03 · ORGANIZER COMMAND",
        title = "Scan, Screen & Issue",
        subtitle = "Approve applicants, verify attendance passes via QR, broadcast alerts, and publish results.",
        roleTarget = "organizer",
        ctaLabel = "Try Organizer Demo",
    ),
    MobileSlide(
        tag = "04 · EVALUATOR STUDIO",
        title = "Blind 60-Point Rubric Judging",
        subtitle = "Grade assigned team deliverables across 6 criteria, shortlist finalists, or declare conflicts.",
        roleTarget = "evaluator",
        ctaLabel = "Try Evaluator Demo",
    ),
)

@Composable
fun OrinApp(
    theme: String,
    firebaseConfigured: Boolean = true,
    setTheme: (String) -> Unit,
) {
    val demoState by AndroidDemoStore.state.collectAsStateWithLifecycle()
    val activeDemoRole = demoState.activeRole
    if (activeDemoRole != null) {
        DemoWorkspace(
            role = activeDemoRole,
            theme = theme,
            setTheme = setTheme,
            logout = { AndroidDemoStore.exit() },
        )
        return
    }

    if (!firebaseConfigured) {
        UnconfiguredGateway()
        return
    }

    val app = remember {
        if (BuildConfig.USE_FIREBASE_EMULATORS) FirebaseApp.getInstance("orin-local-tests")
        else FirebaseApp.getInstance()
    }
    val auth = remember(app) { FirebaseAuth.getInstance(app) }
    val db = remember(app) { FirebaseFirestore.getInstance(app) }
    var uid by remember { mutableStateOf(auth.currentUser?.uid) }
    DisposableEffect(auth) {
        val listener = FirebaseAuth.AuthStateListener { uid = it.currentUser?.uid }
        auth.addAuthStateListener(listener)
        onDispose { auth.removeAuthStateListener(listener) }
    }
    val user = uid
    if (user == null) {
        Login(auth = auth, db = db)
        return
    }
    var role by remember(user) { mutableStateOf("") }
    var error by remember(user) { mutableStateOf("") }
    LaunchedEffect(user) {
        try {
            val token = checkNotNull(auth.currentUser).getIdToken(false).await()
            role = when (val claim = token.claims["role"] as? String) {
                "organizer" -> if (token.claims["email_verified"] == true) "organizer" else "participant"
                else -> claim ?: "participant"
            }
        } catch (failure: CancellationException) {
            throw failure
        } catch (failure: Exception) {
            error = failure.localizedMessage ?: "Unable to load your account"
        }
    }
    if (role !in listOf("participant", "organizer", "evaluator")) {
        Column(
            Modifier.safeDrawingPadding().padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                if (error.isNotEmpty()) error
                else if (role.isEmpty()) "Loading your workspace…"
                else "Governance and Admin consoles ($role) are hosted on ORIN Web (/college-admin/login or /admin/login).",
                style = MaterialTheme.typography.titleMedium,
            )
            Button(onClick = { auth.signOut() }) { Text("Sign out") }
        }
        return
    }
    val context = LocalContext.current
    val push = remember(context) { PushNotifications(context) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(user) {
        if (!BuildConfig.USE_FIREBASE_EMULATORS && push.isOptedIn(user)) {
            try {
                push.enable(user)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                // Retry on next session or settings toggle.
            }
        }
    }
    key(user, role) {
        Workspace(db = db, uid = user, role = role, theme = theme, setTheme = setTheme) {
            scope.launch {
                try {
                    push.disable(user)
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    // Best-effort token revocation before sign out.
                } finally {
                    auth.signOut()
                }
            }
        }
    }
}

@Composable
private fun ShowcaseSlidesPager() {
    val pagerState = rememberPagerState(pageCount = { MOBILE_SLIDES.size })
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        HorizontalPager(
            state = pagerState,
            contentPadding = PaddingValues(end = 16.dp),
            pageSpacing = 12.dp,
        ) { idx ->
            val slide = MOBILE_SLIDES[idx]
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(
                        Brush.linearGradient(
                            colors = listOf(Color(0xFF231750), Color(0xFF4C1D95), Color(0xFF0F766E)),
                        ),
                    )
                    .padding(20.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        slide.tag,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color(0xFFDDD6FE),
                    )
                    Text(
                        slide.title,
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White,
                    )
                    Text(
                        slide.subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFFE2E8F0),
                    )
                    Spacer(Modifier.height(4.dp))
                    Button(
                        onClick = { AndroidDemoStore.start(slide.roleTarget) },
                        colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF231750)),
                    ) {
                        Text(slide.ctaLabel, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.Center,
        ) {
            repeat(MOBILE_SLIDES.size) { dot ->
                val selected = pagerState.currentPage == dot
                Box(
                    modifier = Modifier
                        .padding(horizontal = 4.dp)
                        .height(6.dp)
                        .width(if (selected) 22.dp else 6.dp)
                        .clip(CircleShape)
                        .background(
                            if (selected) MaterialTheme.colorScheme.primary
                            else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.3f),
                        ),
                )
            }
        }
    }
}

@Composable
private fun UnconfiguredGateway() {
    Column(
        Modifier
            .safeDrawingPadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Spacer(Modifier.height(8.dp))
        Text("ORIN Mobile", style = MaterialTheme.typography.displaySmall, fontWeight = FontWeight.ExtraBold)
        Text("Campus events, round tracking, rubric judging, and verified credentials.", style = MaterialTheme.typography.titleMedium)

        ShowcaseSlidesPager()

        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Firebase Config Missing (google-services.json)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(
                    "Add android/app/google-services.json for live Firebase authentication, or explore Student, Organizer, and Evaluator modes below.",
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { AndroidDemoStore.start("participant") }, modifier = Modifier.fillMaxWidth()) {
                Text("Launch Student Demo")
            }
            OutlinedButton(onClick = { AndroidDemoStore.start("organizer") }, modifier = Modifier.fillMaxWidth()) {
                Text("Launch Organizer Demo")
            }
            OutlinedButton(onClick = { AndroidDemoStore.start("evaluator") }, modifier = Modifier.fillMaxWidth()) {
                Text("Launch Evaluator Demo")
            }
        }
    }
}

@Composable
fun Login(auth: FirebaseAuth, db: FirebaseFirestore? = null) {
    var createAccount by remember { mutableStateOf(false) }
    var fullName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    Column(
        Modifier
            .safeDrawingPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Spacer(Modifier.height(10.dp))
        Text("ORIN", style = MaterialTheme.typography.displayMedium, fontWeight = FontWeight.ExtraBold)
        Text("Your academic journey, connected.", style = MaterialTheme.typography.titleLarge)

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = !createAccount, onClick = { createAccount = false; error = "" }, label = { Text("Student Sign In") })
            FilterChip(selected = createAccount, onClick = { createAccount = true; error = "" }, label = { Text("Create Account") })
        }

        if (createAccount) {
            OutlinedTextField(
                value = fullName,
                onValueChange = { fullName = it },
                label = { Text("Full name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Email") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            modifier = Modifier
                .fillMaxWidth()
                .semantics { contentDescription = "Email address" },
        )

        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier
                .fillMaxWidth()
                .semantics { contentDescription = "Account password" },
        )

        Button(
            enabled = !busy && email.isNotBlank() && password.isNotBlank() && (!createAccount || fullName.isNotBlank()),
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                busy = true
                error = ""
                if (!createAccount) {
                    auth.signInWithEmailAndPassword(email.trim(), password).addOnCompleteListener {
                        busy = false
                        if (!it.isSuccessful) error = "Sign-in failed. Check your credentials and connection."
                    }
                } else {
                    scope.launch {
                        try {
                            val result = auth.createUserWithEmailAndPassword(email.trim(), password).await()
                            val createdUser = result.user
                            if (createdUser != null) {
                                val displayName = fullName.trim()
                                createdUser.updateProfile(
                                    UserProfileChangeRequest.Builder().setDisplayName(displayName).build(),
                                ).await()
                                db?.collection("users")?.document(createdUser.uid)?.set(
                                    mapOf(
                                        "uid" to createdUser.uid,
                                        "email" to (createdUser.email ?: email.trim()),
                                        "displayName" to displayName,
                                        "role" to "participant",
                                        "onboardingComplete" to false,
                                        "createdAt" to FieldValue.serverTimestamp(),
                                    ),
                                )?.await()
                                runCatching { createdUser.sendEmailVerification().await() }
                            }
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (ex: Exception) {
                            error = ex.localizedMessage ?: "Account creation failed."
                        } finally {
                            busy = false
                        }
                    }
                }
            },
        ) {
            Text(
                if (busy) (if (createAccount) "Creating account…" else "Signing in…")
                else if (createAccount) "Create account"
                else "Sign in",
            )
        }

        if (!createAccount) {
            TextButton(
                enabled = email.isNotBlank() && !busy,
                onClick = {
                    auth.sendPasswordResetEmail(email.trim()).addOnCompleteListener {
                        error = if (it.isSuccessful) "If your account exists, check your email." else "Unable to request reset."
                    }
                },
            ) { Text("Reset password") }
        }

        if (error.isNotEmpty()) Text(error, color = MaterialTheme.colorScheme.error)

        HorizontalDivider(Modifier.padding(vertical = 6.dp))
        ShowcaseSlidesPager()

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = { AndroidDemoStore.start("participant") }, modifier = Modifier.weight(1f)) {
                Text("Student", maxLines = 1)
            }
            OutlinedButton(onClick = { AndroidDemoStore.start("organizer") }, modifier = Modifier.weight(1f)) {
                Text("Organizer", maxLines = 1)
            }
            OutlinedButton(onClick = { AndroidDemoStore.start("evaluator") }, modifier = Modifier.weight(1f)) {
                Text("Evaluator", maxLines = 1)
            }
        }
        Text(
            "College Admin & Super Admin governance tools remain hosted on ORIN Web.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
