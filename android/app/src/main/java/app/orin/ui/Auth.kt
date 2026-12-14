package app.orin.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import app.orin.data.CollegeRow
import app.orin.data.DepartmentRow
import app.orin.data.OrinApi
import app.orin.data.YEAR_OPTIONS
import app.orin.data.filterColleges
import kotlinx.coroutines.launch

private enum class Step { SIGN_IN, SIGN_UP, SIGNUP_CODE, LOGIN_CODE, RESET_EMAIL, RESET_PASSWORD }

private val EMAIL = KeyboardOptions(keyboardType = KeyboardType.Email)
private val PASSWORD = KeyboardOptions(keyboardType = KeyboardType.Password)
private val NUMBER = KeyboardOptions(keyboardType = KeyboardType.NumberPassword)

/** Sign in, create an account, one-time codes and password reset, one step at a time. */
@Composable
fun AuthScreen(api: OrinApi, onGoogle: () -> Unit, onDone: () -> Unit, startAtSignUp: Boolean = false, onLegal: () -> Unit = {}) {
    var step by remember { mutableStateOf(if (startAtSignUp) Step.SIGN_UP else Step.SIGN_IN) }
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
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
    fun go(next: Step) { step = next; error = null; code = ""; confirm = "" }
    fun back() = when (step) {
        Step.SIGNUP_CODE -> go(Step.SIGN_UP)
        Step.RESET_PASSWORD -> go(Step.RESET_EMAIL)
        else -> go(Step.SIGN_IN)
    }
    BackHandler(enabled = step != Step.SIGN_IN) { back() }

    val ready = when (step) {
        Step.SIGN_IN -> email.isNotBlank() && password.isNotEmpty()
        Step.SIGN_UP -> name.trim().length >= 2 && email.isNotBlank() && password.length >= 8 && age
        Step.SIGNUP_CODE, Step.LOGIN_CODE -> code.length >= 6
        Step.RESET_EMAIL -> email.isNotBlank()
        Step.RESET_PASSWORD -> code.length >= 6 && password.length >= 8 && password == confirm
    }
    val action = when (step) {
        Step.SIGN_IN -> "Sign in"
        Step.SIGN_UP -> "Create account"
        Step.SIGNUP_CODE, Step.LOGIN_CODE -> "Verify"
        Step.RESET_EMAIL -> "Email me a code"
        Step.RESET_PASSWORD -> "Save password"
    }
    fun submit() = run {
        when (step) {
            Step.SIGN_IN -> { api.signIn(email, password); onDone() }
            Step.SIGN_UP -> { api.signUp(name, email, password); if (api.signedIn) onDone() else go(Step.SIGNUP_CODE) }
            Step.SIGNUP_CODE -> { api.verifySignupCode(email, code); onDone() }
            Step.LOGIN_CODE -> { api.signInWithCode(email, code); onDone() }
            Step.RESET_EMAIL -> { api.requestPasswordCode(email); go(Step.RESET_PASSWORD) }
            Step.RESET_PASSWORD -> { api.verifyPasswordCode(email, code); api.setNewPassword(password); onDone() }
        }
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        when (step) {
            Step.SIGN_IN -> {}
            Step.SIGN_UP -> AuthTopBar("Create account", onBack = ::back)
            Step.SIGNUP_CODE, Step.LOGIN_CODE -> AuthTopBar("Check your email", onBack = ::back)
            Step.RESET_EMAIL, Step.RESET_PASSWORD -> AuthTopBar("Reset password", onBack = ::back)
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
            if (step == Step.SIGN_IN) Column(Modifier.padding(top = 28.dp, bottom = 22.dp)) { OrinLogo() }
            when (step) {
                Step.SIGN_IN -> AuthHeading("Welcome back", "Sign in to see your events and rounds.")
                Step.SIGN_UP -> AuthHeading("Create your account", "Find events, register, and follow each round.")
                Step.SIGNUP_CODE -> AuthHeading("Enter the code", "We sent a code to finish creating your account.")
                Step.LOGIN_CODE -> AuthHeading("Enter the code", "We emailed a sign-in code to $email.")
                Step.RESET_EMAIL -> AuthHeading("Forgot your password?", "We will email you a code to reset it.")
                Step.RESET_PASSWORD -> AuthHeading("Choose a new password", "Pick a password you have not used before.")
            }

            if (step == Step.SIGN_IN || step == Step.SIGN_UP) {
                PillOutlined("Continue with Google", onGoogle, enabled = !busy, leading = { Text("G", fontWeight = FontWeight.Bold, color = Color(0xFF4285F4)) })
                if (step == Step.SIGN_IN) {
                    Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                        HorizontalDivider(Modifier.weight(1f))
                        Text("or", Modifier.padding(horizontal = 12.dp), style = MaterialTheme.typography.bodySmall, color = mutedColor())
                        HorizontalDivider(Modifier.weight(1f))
                    }
                } else Column(Modifier.padding(top = 18.dp)) {}
            }

            if (step == Step.SIGN_UP) LabeledField("Full name", name, { name = it }, "Your name")
            if (step == Step.SIGN_IN || step == Step.SIGN_UP || step == Step.RESET_EMAIL) LabeledField("Email", email, { email = it }, "you@college.edu", keyboard = EMAIL)
            if (step == Step.SIGN_IN) LabeledField("Password", password, { password = it }, "Your password", password = true, keyboard = PASSWORD)
            if (step == Step.SIGN_UP) {
                LabeledField("Password", password, { password = it }, "Choose a password", password = true, keyboard = PASSWORD)
                Text("At least 8 characters.", style = MaterialTheme.typography.bodySmall, color = mutedColor(), modifier = Modifier.padding(bottom = 14.dp))
            }
            if (step == Step.SIGNUP_CODE || step == Step.LOGIN_CODE || step == Step.RESET_PASSWORD) {
                LabeledField("Code", code, { code = it.filter { c -> c.isDigit() }.take(8) }, "Code from the email", keyboard = NUMBER)
            }
            if (step == Step.RESET_PASSWORD) {
                LabeledField("New password", password, { password = it }, "New password", password = true, keyboard = PASSWORD)
                LabeledField("Confirm new password", confirm, { confirm = it }, "Repeat it", password = true, keyboard = PASSWORD, isError = confirm.isNotEmpty() && confirm != password)
                if (confirm.isNotEmpty() && confirm != password) Text("The two passwords do not match.", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(bottom = 10.dp))
            }

            if (step == Step.SIGN_IN) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = { go(Step.RESET_EMAIL) }) { Text("Forgot password?", fontWeight = FontWeight.SemiBold, color = AuthViolet) }
                }
            }
            if (step == Step.SIGN_UP) {
                Row(Modifier.fillMaxWidth().padding(top = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("I am 16 years old or older.", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                    Switch(age, { age = it }, colors = SwitchDefaults.colors(checkedTrackColor = AuthViolet))
                }
                Row(Modifier.padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("By creating an account you accept the ", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    Text("Terms", style = MaterialTheme.typography.bodySmall, color = AuthViolet, textDecoration = TextDecoration.Underline, modifier = Modifier.clickable(onClick = onLegal))
                    Text(" and ", style = MaterialTheme.typography.bodySmall, color = mutedColor())
                    Text("Privacy policy", style = MaterialTheme.typography.bodySmall, color = AuthViolet, textDecoration = TextDecoration.Underline, modifier = Modifier.clickable(onClick = onLegal))
                }
            }
            if (step == Step.SIGNUP_CODE) {
                Text("Use a different email", color = AuthViolet, textDecoration = TextDecoration.Underline, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.clickable { go(Step.SIGN_UP) }.padding(vertical = 4.dp))
            }
            error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 10.dp)) }

            if (step == Step.SIGN_IN) {
                Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    PillButton(action, { submit() }, enabled = ready, busy = busy)
                    PillOutlined("Email me a code instead", { run { api.requestSignInCode(email); go(Step.LOGIN_CODE) } }, enabled = !busy && email.isNotBlank())
                }
                Row(Modifier.fillMaxWidth().padding(vertical = 18.dp), horizontalArrangement = Arrangement.Center) {
                    Text("New to Orin? ", style = MaterialTheme.typography.bodyMedium)
                    Text("Create an account", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = AuthViolet, modifier = Modifier.clickable { go(Step.SIGN_UP) })
                }
            }
        }
        if (step != Step.SIGN_IN) {
            Column(Modifier.padding(horizontal = 20.dp, vertical = 14.dp)) { PillButton(action, { submit() }, enabled = ready, busy = busy) }
        }
    }
}

/** Asked once after an account is created, and for anyone who signed in with Google for the first time. */
@Composable
fun OnboardingScreen(api: OrinApi, onDone: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var colleges by remember { mutableStateOf<List<CollegeRow>?>(null) }
    var query by remember { mutableStateOf("") }
    var college by remember { mutableStateOf<CollegeRow?>(null) }
    var notListed by remember { mutableStateOf(false) }
    var departments by remember { mutableStateOf<List<DepartmentRow>>(emptyList()) }
    var department by remember { mutableStateOf<String?>(null) }
    var year by remember { mutableStateOf<String?>(null) }
    var consent by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        api.profileGate()?.fullName?.let { name = it }
        colleges = runCatching { api.colleges() }.getOrDefault(emptyList())
    }
    LaunchedEffect(college?.id) {
        department = null
        departments = college?.let { c -> runCatching { api.departments(c.id) }.getOrDefault(emptyList()) } ?: emptyList()
    }
    val matches = if (college == null && !notListed && query.isNotBlank()) filterColleges(colleges.orEmpty(), query).take(6) else emptyList()
    val ready = name.trim().length >= 2 && (college != null || notListed) && consent

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        AuthTopBar("Set up", onBack = null)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
            AuthHeading("Set up your profile", "Tell us who you are and where you study.")
            LabeledField("Full name", name, { name = it }, "Your name")
            LabeledField(
                "College", query, { query = it; college = null; notListed = false },
                if (colleges == null) "Loading colleges…" else "Type to search, e.g. Saveetha or IIT Madras",
            )
            if (matches.isNotEmpty()) {
                Column(
                    Modifier.fillMaxWidth().padding(bottom = 10.dp)
                        .background(MaterialTheme.colorScheme.surface, RoundedCornerShape(14.dp))
                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp)),
                ) {
                    matches.forEachIndexed { i, c ->
                        if (i > 0) HorizontalDivider()
                        Column(Modifier.fillMaxWidth().clickable { college = c; query = c.name }.padding(horizontal = 16.dp, vertical = 12.dp)) {
                            Text(c.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                            c.city?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = mutedColor()) }
                        }
                    }
                }
            }
            if (query.isNotBlank() && college == null && !notListed && matches.isEmpty() && colleges != null) {
                Text("No college matches that. Try fewer words.", style = MaterialTheme.typography.bodySmall, color = mutedColor(), modifier = Modifier.padding(bottom = 8.dp))
            }
            Row(Modifier.padding(bottom = 14.dp)) {
                Text(
                    if (notListed) "Marked as not listed. You can pick your college later from your profile." else "You can set this once. Not listed? ",
                    style = MaterialTheme.typography.bodySmall, color = mutedColor(),
                )
                if (!notListed) Text(
                    "My college isn’t listed yet", style = MaterialTheme.typography.bodySmall, color = AuthViolet, textDecoration = TextDecoration.Underline,
                    modifier = Modifier.clickable { notListed = true; college = null; query = "" },
                )
            }
            if (departments.isNotEmpty()) PickField("Department", department, "Not set", departments.map { it.id to it.name }) { department = it }
            PickField("Year of study", year, "Not set", YEAR_OPTIONS) { year = it }
            Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("I am 16 or older and accept the Terms and Privacy policy.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f).padding(end = 12.dp))
                Switch(consent, { consent = it }, colors = SwitchDefaults.colors(checkedTrackColor = AuthViolet))
            }
            error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 10.dp)) }
        }
        Column(Modifier.padding(horizontal = 20.dp, vertical = 14.dp)) {
            PillButton("Continue", {
                busy = true; error = null
                scope.launch {
                    try { api.completeOnboarding(name, college?.id, department, year); onDone() } catch (e: Exception) { error = friendly(e) }
                    busy = false
                }
            }, enabled = ready, busy = busy)
        }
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
