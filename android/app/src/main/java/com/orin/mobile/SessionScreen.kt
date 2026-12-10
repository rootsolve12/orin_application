package com.orin.mobile

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.UserProfileChangeRequest
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

@Composable
fun OrinApp(
    theme: String,
    setTheme: (String) -> Unit,
) {
    val auth = remember { OrinFirebase.auth() }
    val db = remember { OrinFirebase.db() }
    val uriHandler = LocalUriHandler.current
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
            val current = checkNotNull(auth.currentUser)
            val token = current.getIdToken(false).await()
            val rawClaim = token.claims["role"] as? String
            role = when (rawClaim) {
                "super_admin" -> "admin"
                "organizer" -> if (token.claims["email_verified"] == true) "organizer" else "participant"
                else -> rawClaim ?: "participant"
            }
            val userRef = db.collection("users").document(current.uid)
            val snapshot = userRef.get().await()
            if (!snapshot.exists()) {
                userRef.set(
                    mapOf(
                        "uid" to current.uid,
                        "email" to (current.email ?: ""),
                        "displayName" to (current.displayName ?: current.email?.substringBefore('@') ?: "ORIN User"),
                        "role" to "participant",
                        "onboardingComplete" to false,
                        "createdAt" to FieldValue.serverTimestamp(),
                    ),
                ).await()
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
                else "Institutional & Super Admin consoles ($role) are hosted on ORIN Web.",
                style = MaterialTheme.typography.titleMedium,
            )
            if (role == "institution" || role == "admin") {
                Button(
                    onClick = {
                        val url = if (role == "admin") OrinWebRoutes.adminLogin() else OrinWebRoutes.collegeAdminLogin()
                        runCatching { uriHandler.openUri(url) }
                    },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text("Open ORIN Governance Web") }
            }
            OutlinedButton(onClick = { auth.signOut() }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                Text("Sign out")
            }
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Login(auth: FirebaseAuth, db: FirebaseFirestore? = null) {
    var createAccount by remember { mutableStateOf(false) }
    var fullName by remember { mutableStateOf("") }
    var institution by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val uriHandler = LocalUriHandler.current

    Column(
        Modifier
            .fillMaxSize()
            .safeDrawingPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Box(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(
                    Brush.linearGradient(
                        listOf(Color(0xFF231750), Color(0xFF5B21B6), Color(0xFF0F766E)),
                    ),
                )
                .padding(24.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Color.White.copy(alpha = 0.16f),
                ) {
                    Text(
                        "ORIN",
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold,
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    )
                }
                Text(
                    "Your academic journey, connected.",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White,
                )
                Text(
                    "Discover competitions, manage round submissions, collaborate with your team, and verify credentials.",
                    style = MaterialTheme.typography.bodySmall,
                    color = Color(0xFFE2E8F0),
                )
            }
        }

        Card(
            Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        ) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                FlowRow(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    FilterChip(
                        selected = !createAccount,
                        onClick = { createAccount = false; error = "" },
                        label = { Text("Student Sign In") },
                    )
                    FilterChip(
                        selected = createAccount,
                        onClick = { createAccount = true; error = "" },
                        label = { Text("Create Account") },
                    )
                }

                if (createAccount) {
                    OutlinedTextField(
                        value = fullName,
                        onValueChange = { fullName = it },
                        label = { Text("Full name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = institution,
                        onValueChange = { institution = it },
                        label = { Text("College / Institution") },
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
                    onClick = {
                        busy = true
                        error = ""
                        scope.launch {
                            try {
                                if (createAccount) {
                                    val result = auth.createUserWithEmailAndPassword(email.trim(), password).await()
                                    val newUser = result.user
                                    if (newUser != null) {
                                        newUser.updateProfile(UserProfileChangeRequest.Builder().setDisplayName(fullName.trim()).build()).await()
                                        db?.collection("users")?.document(newUser.uid)?.set(
                                            mapOf(
                                                "uid" to newUser.uid,
                                                "email" to email.trim(),
                                                "displayName" to fullName.trim(),
                                                "institution" to institution.trim(),
                                                "role" to "participant",
                                                "onboardingComplete" to institution.trim().isNotEmpty(),
                                                "createdAt" to FieldValue.serverTimestamp(),
                                            ),
                                        )?.await()
                                        runCatching { newUser.sendEmailVerification().await() }
                                    }
                                } else {
                                    auth.signInWithEmailAndPassword(email.trim(), password).await()
                                }
                            } catch (cancelled: CancellationException) {
                                throw cancelled
                            } catch (failure: Exception) {
                                error = failure.localizedMessage ?: "Authentication failed"
                            } finally {
                                busy = false
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    shape = RoundedCornerShape(14.dp),
                ) {
                    Text(
                        if (busy) "Connecting…" else if (createAccount) "Create Account" else "Sign in",
                        fontWeight = FontWeight.Bold,
                    )
                }

                if (!createAccount) {
                    TextButton(
                        enabled = !busy && email.isNotBlank(),
                        onClick = {
                            busy = true
                            scope.launch {
                                try {
                                    auth.sendPasswordResetEmail(email.trim()).await()
                                    error = "Password reset link sent to ${email.trim()}."
                                } catch (e: Exception) {
                                    error = e.localizedMessage ?: "Unable to send reset email."
                                } finally {
                                    busy = false
                                }
                            }
                        },
                    ) { Text("Reset password") }
                }

                if (error.isNotEmpty()) {
                    Text(error, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        Card(
            Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)),
        ) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    "Authority & Web Consoles",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    "Organizers can sign in above for mobile QR check-ins & announcements. Full event authoring, approvals, judging, and college governance run on ORIN Web.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = { runCatching { uriHandler.openUri(OrinWebRoutes.privacyPolicy()) } }) { Text("Privacy") }
                    TextButton(onClick = { runCatching { uriHandler.openUri(OrinWebRoutes.termsOfService()) } }) { Text("Terms") }
                }
            }
        }
    }
}
