package app.orin.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.orin.data.CollegeRow
import app.orin.data.OrinApi
import kotlinx.coroutines.launch

private enum class Step { SIGN_IN, SIGN_UP, SIGNUP_CODE, LOGIN_CODE, RESET_EMAIL, RESET_CODE, RESET_PASSWORD }

private val Violet = Color(0xFF7A5AF0)

/** Sign in and create account on one screen, with Google, email and password, and one-time codes. */
@Composable
fun AuthScreen(api: OrinApi, onGoogle: () -> Unit, onDone: () -> Unit) {
    var step by remember { mutableStateOf(Step.SIGN_IN) }
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var terms by remember { mutableStateOf(false) }
    var age by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    fun run(block: suspend () -> Unit) {
        busy = true; error = null
        scope.launch {
            try { block() } catch (e: Exception) { error = friendly(e) }
            busy = false
        }
    }
    fun go(next: Step) { step = next; error = null; code = "" }

    val top = step == Step.SIGN_IN || step == Step.SIGN_UP
    Column(
        Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(34.dp).clip(RoundedCornerShape(10.dp)).background(Violet), contentAlignment = Alignment.Center) {
                Box(Modifier.size(14.dp).clip(CircleShape).background(Color.White))
            }
            Text("orin", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = Violet, modifier = Modifier.padding(start = 10.dp))
        }
        Text(
            when (step) {
                Step.SIGN_IN, Step.LOGIN_CODE -> "Welcome back"
                Step.SIGN_UP, Step.SIGNUP_CODE -> "Create your account"
                else -> "Reset your password"
            },
            style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 28.dp),
        )
        Text(
            when (step) {
                Step.SIGN_IN -> "Sign in to see your events."
                Step.SIGN_UP -> "Find events, register and follow every round."
                Step.SIGNUP_CODE -> "We sent a code to $email. Enter it to finish."
                Step.LOGIN_CODE -> "Enter the code we emailed to $email."
                Step.RESET_EMAIL -> "We will email you a code."
                Step.RESET_CODE -> "Enter the code we emailed to $email."
                Step.RESET_PASSWORD -> "Choose a new password."
            },
            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f),
            modifier = Modifier.padding(top = 4.dp, bottom = 20.dp),
        )

        if (top) {
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.primaryContainer).padding(4.dp)) {
                listOf(Step.SIGN_IN to "Sign in", Step.SIGN_UP to "Create account").forEach { (s, label) ->
                    val on = step == s
                    Box(
                        Modifier.weight(1f).clip(RoundedCornerShape(9.dp)).background(if (on) Color.White else Color.Transparent).padding(vertical = 2.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        TextButton(onClick = { go(s) }, enabled = !busy) {
                            Text(label, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, color = if (on) Violet else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f))
                        }
                    }
                }
            }
            OutlinedButton(
                onClick = onGoogle, enabled = !busy, shape = RoundedCornerShape(12.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth().height(52.dp).padding(top = 12.dp),
            ) { Text("Continue with Google", fontWeight = FontWeight.Medium, color = MaterialTheme.colorScheme.onSurface) }
            Row(Modifier.fillMaxWidth().padding(vertical = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                HorizontalDivider(Modifier.weight(1f))
                Text("or", Modifier.padding(horizontal = 12.dp), style = MaterialTheme.typography.bodySmall)
                HorizontalDivider(Modifier.weight(1f))
            }
        }

        val shape = RoundedCornerShape(12.dp)
        if (step == Step.SIGN_UP) {
            OutlinedTextField(name, { name = it }, label = { Text("Full name") }, singleLine = true, shape = shape, modifier = Modifier.fillMaxWidth())
        }
        if (step == Step.SIGN_IN || step == Step.SIGN_UP || step == Step.RESET_EMAIL) {
            OutlinedTextField(
                email, { email = it }, label = { Text("Email") }, singleLine = true, shape = shape,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                modifier = Modifier.fillMaxWidth().padding(top = if (step == Step.SIGN_UP) 12.dp else 0.dp),
            )
        }
        if (step == Step.SIGN_IN || step == Step.SIGN_UP) {
            OutlinedTextField(
                password, { password = it }, label = { Text(if (step == Step.SIGN_UP) "Password (8+ characters)" else "Password") }, singleLine = true, shape = shape,
                visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
            )
        }
        if (step == Step.SIGNUP_CODE || step == Step.LOGIN_CODE || step == Step.RESET_CODE) {
            OutlinedTextField(
                code, { code = it.filter { c -> c.isDigit() }.take(8) }, label = { Text("Code from your email") }, singleLine = true, shape = shape,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword), modifier = Modifier.fillMaxWidth(),
            )
        }
        if (step == Step.RESET_PASSWORD) {
            OutlinedTextField(
                password, { password = it }, label = { Text("New password (8+ characters)") }, singleLine = true, shape = shape,
                visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (step == Step.SIGN_UP) {
            Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Checkbox(terms, { terms = it })
                Text("I accept the Terms and the Privacy policy.", style = MaterialTheme.typography.bodySmall)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(age, { age = it })
                Text("I am 16 years old or older.", style = MaterialTheme.typography.bodySmall)
            }
        }
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp)) }

        val ready = when (step) {
            Step.SIGN_IN -> email.isNotBlank() && password.isNotEmpty()
            Step.SIGN_UP -> name.trim().length >= 2 && email.isNotBlank() && password.length >= 8 && terms && age
            Step.SIGNUP_CODE, Step.LOGIN_CODE, Step.RESET_CODE -> code.length >= 6
            Step.RESET_EMAIL -> email.isNotBlank()
            Step.RESET_PASSWORD -> password.length >= 8
        }
        val label = when (step) {
            Step.SIGN_IN -> "Sign in"
            Step.SIGN_UP -> "Create account"
            Step.SIGNUP_CODE, Step.LOGIN_CODE, Step.RESET_CODE -> "Verify code"
            Step.RESET_EMAIL -> "Email me a code"
            Step.RESET_PASSWORD -> "Save password"
        }
        Button(
            enabled = !busy && ready, shape = RoundedCornerShape(12.dp),
            colors = ButtonDefaults.buttonColors(containerColor = Violet),
            modifier = Modifier.fillMaxWidth().height(52.dp).padding(top = 12.dp),
            onClick = {
                run {
                    when (step) {
                        Step.SIGN_IN -> { api.signIn(email, password); onDone() }
                        Step.SIGN_UP -> { api.signUp(name, email, password); if (api.signedIn) onDone() else go(Step.SIGNUP_CODE) }
                        Step.SIGNUP_CODE -> { api.verifySignupCode(email, code); onDone() }
                        Step.LOGIN_CODE -> { api.signInWithCode(email, code); onDone() }
                        Step.RESET_EMAIL -> { api.requestPasswordCode(email); go(Step.RESET_CODE) }
                        Step.RESET_CODE -> { api.verifyPasswordCode(email, code); go(Step.RESET_PASSWORD) }
                        Step.RESET_PASSWORD -> { api.setNewPassword(password); onDone() }
                    }
                }
            },
        ) {
            if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp) else Text(label, fontWeight = FontWeight.SemiBold)
        }

        if (step == Step.SIGN_IN) {
            TextButton(enabled = !busy && email.isNotBlank(), onClick = { run { api.requestSignInCode(email); go(Step.LOGIN_CODE) } }) { Text("Email me a code instead") }
            TextButton(onClick = { go(Step.RESET_EMAIL) }) { Text("Forgot password?") }
        }
        if (step == Step.SIGNUP_CODE || step == Step.LOGIN_CODE || step == Step.RESET_EMAIL || step == Step.RESET_CODE) {
            TextButton(onClick = { go(if (step == Step.SIGNUP_CODE) Step.SIGN_UP else Step.SIGN_IN) }) { Text("Back") }
        }
    }
}

/** Asked once after an account is created, and for anyone who signed in with Google for the first time. */
@Composable
fun OnboardingScreen(api: OrinApi, onDone: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var colleges by remember { mutableStateOf<List<CollegeRow>?>(null) }
    var college by remember { mutableStateOf<CollegeRow?>(null) }
    var notListed by remember { mutableStateOf(false) }
    var open by remember { mutableStateOf(false) }
    var consent by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        api.profileGate()?.fullName?.let { name = it }
        colleges = runCatching { api.colleges() }.getOrDefault(emptyList())
    }
    val shape = RoundedCornerShape(12.dp)
    Column(Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState()).padding(24.dp), verticalArrangement = Arrangement.Center) {
        Text("Set up your profile", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
        Text("Tell us who you are and where you study.", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 4.dp, bottom = 20.dp))
        OutlinedTextField(name, { name = it }, label = { Text("Full name") }, singleLine = true, shape = shape, modifier = Modifier.fillMaxWidth())
        Box(Modifier.fillMaxWidth().padding(top = 12.dp)) {
            OutlinedButton(onClick = { open = true }, shape = shape, modifier = Modifier.fillMaxWidth().height(56.dp)) {
                Text(
                    when {
                        notListed -> "My college isn’t listed"
                        college != null -> college!!.name
                        colleges == null -> "Loading colleges…"
                        else -> "Choose your college"
                    },
                    modifier = Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurface,
                )
            }
            DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                colleges.orEmpty().forEach { c ->
                    DropdownMenuItem(
                        text = { Text(c.name + (c.city?.let { ", $it" } ?: "")) },
                        onClick = { college = c; notListed = false; open = false },
                    )
                }
                DropdownMenuItem(text = { Text("My college isn’t listed") }, onClick = { college = null; notListed = true; open = false })
            }
        }
        Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Checkbox(consent, { consent = it })
            Text("I accept the Terms and Privacy policy, and I am 16 or older.", style = MaterialTheme.typography.bodySmall)
        }
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
        Button(
            enabled = !busy && name.trim().length >= 2 && (college != null || notListed) && consent,
            shape = shape, colors = ButtonDefaults.buttonColors(containerColor = Violet),
            modifier = Modifier.fillMaxWidth().height(52.dp).padding(top = 12.dp),
            onClick = {
                busy = true; error = null
                scope.launch {
                    try { api.completeOnboarding(name, college?.id); onDone() } catch (e: Exception) { error = friendly(e) }
                    busy = false
                }
            },
        ) { Text(if (busy) "Saving…" else "Continue", fontWeight = FontWeight.SemiBold) }
    }
}

/** Decides where a signed-in person goes: profile setup first if they have not done it. */
@Composable
fun GateScreen(api: OrinApi, onOnboard: () -> Unit, onHome: () -> Unit) {
    LaunchedEffect(Unit) {
        val needs = runCatching { api.needsOnboarding() }.getOrDefault(false)
        if (needs) onOnboard() else onHome()
    }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
}
