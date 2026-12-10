package com.orin.mobile

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

@Composable
fun OrinApp(theme: String, setTheme: (String) -> Unit) {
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
    if (user == null) { Login(auth); return }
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
    if (role != "participant" && role != "organizer") {
        Column(Modifier.safeDrawingPadding().padding(24.dp)) {
            Text(if (error.isNotEmpty()) error else if (role.isEmpty()) "Loading your workspace…" else "This account must use ORIN Web.")
            TextButton(onClick = { auth.signOut() }) { Text("Sign out") }
        }
        return
    }
    val context = LocalContext.current
    val push = remember(context) { PushNotifications(context) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(user) {
        if (!BuildConfig.USE_FIREBASE_EMULATORS && push.isOptedIn(user)) {
            try { push.enable(user) }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { /* The next session or settings action can retry registration. */ }
        }
    }
    key(user, role) {
        Workspace(db, user, role, theme, setTheme) {
            scope.launch {
                try { push.disable(user) }
                catch (cancelled: CancellationException) { throw cancelled }
                catch (_: Exception) { /* Local opt-in is removed before the network request. */ }
                finally { auth.signOut() }
            }
        }
    }
}
@Composable
fun Login(auth: FirebaseAuth) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    Column(Modifier.safeDrawingPadding().imePadding().padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Spacer(Modifier.height(32.dp))
        Text("ORIN", style = MaterialTheme.typography.displayMedium)
        Text("Your academic journey, connected.", style = MaterialTheme.typography.titleLarge)
        OutlinedTextField(email, { email = it }, label = { Text("Email") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Email address" })
        OutlinedTextField(password, { password = it }, label = { Text("Password") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Account password" })
        Button(enabled = !busy && email.isNotBlank() && password.isNotBlank(), modifier = Modifier.fillMaxWidth(), onClick = {
            busy = true; error = ""
            auth.signInWithEmailAndPassword(email.trim(), password).addOnCompleteListener { busy = false; if (!it.isSuccessful) error = "Sign-in failed. Check your credentials and connection." }
        }) { Text(if (busy) "Signing in…" else "Sign in") }
        TextButton(enabled = email.isNotBlank() && !busy, onClick = { auth.sendPasswordResetEmail(email.trim()).addOnCompleteListener { error = if (it.isSuccessful) "If your account exists, check your email." else "Unable to request reset." } }) { Text("Reset password") }
        if (error.isNotEmpty()) Text(error)
    }
}
