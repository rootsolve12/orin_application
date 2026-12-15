package app.orin.data

import android.content.Context
import app.orin.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException

class ApiException(message: String, val code: Int = 0) : Exception(message)

/** Talks to Supabase (GoTrue + PostgREST) over HTTPS. Every rule is enforced server-side by RLS. */
class OrinApi(context: Context) {

    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false; encodeDefaults = true }
    private val http = OkHttpClient()
    private val prefs = context.getSharedPreferences("orin_session", Context.MODE_PRIVATE)
    private val base = BuildConfig.SUPABASE_URL.trimEnd('/')
    private val jsonType = "application/json".toMediaType()

    private var session: SessionTokens? = prefs.getString("session", null)?.let {
        runCatching { json.decodeFromString(SessionTokens.serializer(), it) }.getOrNull()
    }

    val userId: String? get() = session?.user?.id
    val email: String? get() = session?.user?.email
    val signedIn: Boolean get() = session != null

    private fun store(s: SessionTokens?) {
        session = s
        prefs.edit().apply {
            if (s == null) remove("session") else putString("session", json.encodeToString(SessionTokens.serializer(), s))
        }.apply()
    }

    private fun request(url: String, body: String? = null, auth: Boolean = true, patch: Boolean = false, returning: Boolean = false, delete: Boolean = false, put: Boolean = false, upsert: Boolean = false): Request {
        val b = Request.Builder().url(url).header("apikey", BuildConfig.SUPABASE_KEY)
        val token = if (auth) session?.accessToken else null
        b.header("Authorization", "Bearer ${token ?: BuildConfig.SUPABASE_KEY}")
        if (returning) b.header("Prefer", "return=representation")
        if (upsert) b.header("Prefer", "resolution=merge-duplicates")
        if (delete) b.delete() else if (body != null && put) b.put(body.toRequestBody(jsonType)) else if (body != null && patch) b.patch(body.toRequestBody(jsonType)) else if (body != null) b.post(body.toRequestBody(jsonType)) else b.get()
        return b.build()
    }

    private fun execute(req: Request): String {
        try {
            http.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) {
                    val msg = runCatching { json.decodeFromString(ApiError.serializer(), text).text() }.getOrDefault("Request failed (${res.code})")
                    throw ApiException(msg, res.code)
                }
                return text
            }
        } catch (e: IOException) {
            throw ApiException("No connection. Check your internet and try again.")
        }
    }

    private suspend fun call(build: () -> Request): String = withContext(Dispatchers.IO) {
        try {
            execute(build())
        } catch (e: ApiException) {
            if (e.code == 401 && refresh()) execute(build()) else throw e
        }
    }

    private fun refresh(): Boolean {
        val current = session ?: return false
        return try {
            val text = execute(
                request("$base/auth/v1/token?grant_type=refresh_token", json.encodeToString(RefreshBody.serializer(), RefreshBody(current.refreshToken)), auth = false),
            )
            store(json.decodeFromString(SessionTokens.serializer(), text))
            true
        } catch (e: ApiException) {
            // Only a refused refresh ends the session. A dropped connection (code 0) or a server error keeps it.
            if (e.code in 400..403) {
                store(null)
                onSessionLost?.invoke()
            }
            false
        }
    }

    /** Called when the server refuses to renew the sign-in, so the app can return to the sign-in screen. */
    var onSessionLost: (() -> Unit)? = null

    suspend fun signIn(email: String, password: String) {
        val text = withContext(Dispatchers.IO) {
            execute(request("$base/auth/v1/token?grant_type=password", json.encodeToString(SignInBody.serializer(), SignInBody(email.trim(), password)), auth = false))
        }
        store(json.decodeFromString(SessionTokens.serializer(), text))
    }

    /** Emails a one-time sign-in code to an existing account. Accounts are created through [signUp]. */
    suspend fun requestSignInCode(email: String) {
        withContext(Dispatchers.IO) {
            execute(request("$base/auth/v1/otp", json.encodeToString(OtpRequestBody.serializer(), OtpRequestBody(email.trim())), auth = false))
        }
    }

    suspend fun signInWithCode(email: String, code: String) {
        val text = withContext(Dispatchers.IO) {
            execute(request("$base/auth/v1/verify", json.encodeToString(OtpVerifyBody.serializer(), OtpVerifyBody(email.trim(), code.replace(" ", ""))), auth = false))
        }
        store(json.decodeFromString(SessionTokens.serializer(), text))
    }

    /** Emails a password-reset code. */
    suspend fun requestPasswordCode(email: String) {
        withContext(Dispatchers.IO) {
            execute(request("$base/auth/v1/recover", json.encodeToString(RecoverBody.serializer(), RecoverBody(email.trim())), auth = false))
        }
    }

    /** Checks the reset code, which signs the person in so they can then choose a new password. */
    suspend fun verifyPasswordCode(email: String, code: String) {
        val text = withContext(Dispatchers.IO) {
            execute(request("$base/auth/v1/verify", json.encodeToString(OtpVerifyBody.serializer(), OtpVerifyBody(email.trim(), code.replace(" ", ""), "recovery")), auth = false))
        }
        store(json.decodeFromString(SessionTokens.serializer(), text))
    }

    suspend fun setNewPassword(password: String) {
        call { request("$base/auth/v1/user", json.encodeToString(NewPasswordBody.serializer(), NewPasswordBody(password)), put = true) }
    }

    /** Creates an account. Supabase emails a code; [verifySignupCode] finishes it. */
    suspend fun signUp(fullName: String, email: String, password: String) {
        val text = withContext(Dispatchers.IO) {
            execute(request("$base/auth/v1/signup", json.encodeToString(SignUpBody.serializer(), SignUpBody(email.trim(), password, SignUpMeta(fullName.trim()))), auth = false))
        }
        // With email confirmation on there is no session yet. If the project auto-confirms, the reply is a session.
        runCatching { json.decodeFromString(SessionTokens.serializer(), text) }.getOrNull()?.let { store(it) }
    }

    suspend fun verifySignupCode(email: String, code: String) {
        val text = withContext(Dispatchers.IO) {
            execute(request("$base/auth/v1/verify", json.encodeToString(OtpVerifyBody.serializer(), OtpVerifyBody(email.trim(), code.replace(" ", ""), "signup")), auth = false))
        }
        store(json.decodeFromString(SessionTokens.serializer(), text))
    }

    /**
     * Google sign-in through Supabase in the phone's browser, using PKCE. The browser returns to
     * app.orin://auth-callback?code=..., which MainActivity hands to [completeOAuth].
     */
    fun googleAuthUrl(): String {
        val bytes = ByteArray(48).also { java.security.SecureRandom().nextBytes(it) }
        val verifier = android.util.Base64.encodeToString(bytes, android.util.Base64.URL_SAFE or android.util.Base64.NO_PADDING or android.util.Base64.NO_WRAP)
        prefs.edit().putString("pkce_verifier", verifier).apply()
        val digest = java.security.MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII))
        val challenge = android.util.Base64.encodeToString(digest, android.util.Base64.URL_SAFE or android.util.Base64.NO_PADDING or android.util.Base64.NO_WRAP)
        return "$base/auth/v1/authorize".toHttpUrl().newBuilder()
            .addQueryParameter("provider", "google")
            .addQueryParameter("redirect_to", REDIRECT)
            .addQueryParameter("code_challenge", challenge)
            .addQueryParameter("code_challenge_method", "s256")
            .build().toString()
    }

    suspend fun completeOAuth(code: String) {
        val verifier = prefs.getString("pkce_verifier", null) ?: throw ApiException("Google sign-in expired. Start again.")
        val text = withContext(Dispatchers.IO) {
            execute(request("$base/auth/v1/token?grant_type=pkce", json.encodeToString(PkceBody.serializer(), PkceBody(code, verifier)), auth = false))
        }
        prefs.edit().remove("pkce_verifier").apply()
        store(json.decodeFromString(SessionTokens.serializer(), text))
    }

    /** True when the signed-in person still has to choose a name and college. */
    suspend fun needsOnboarding(): Boolean {
        val uid = userId ?: return false
        val text = call { request(rest("profiles", "select" to "onboarded_at,full_name,college_id", "id" to "eq.$uid")) }
        val row = json.decodeFromString(ListSerializer(ProfileGate.serializer()), text).firstOrNull()
        return row != null && row.onboardedAt == null
    }

    suspend fun profileGate(): ProfileGate? {
        val uid = userId ?: return null
        val text = call { request(rest("profiles", "select" to "onboarded_at,full_name,college_id", "id" to "eq.$uid")) }
        return json.decodeFromString(ListSerializer(ProfileGate.serializer()), text).firstOrNull()
    }

    suspend fun mentorRequests(): List<MentorRequestRow> {
        val text = call { request(rest("mentor_requests", "select" to "id,topic,message,status,answer,answered_at,created_at", "order" to "created_at.desc")) }
        return json.decodeFromString(ListSerializer(MentorRequestRow.serializer()), text)
    }

    suspend fun askMentor(topic: String, message: String) {
        val college = profileGate()?.collegeId ?: throw ApiException("Add your college to your profile first.")
        call { request("$base/rest/v1/mentor_requests", json.encodeToString(NewMentorRequest.serializer(), NewMentorRequest(college, topic.trim(), message.trim()))) }
    }

    suspend fun closeMentorRequest(id: String) {
        call { request("$base/rest/v1/rpc/mentor_close", "{\"p_request\":\"$id\"}") }
    }

    suspend fun colleges(): List<CollegeRow> {
        val text = call { request(rest("colleges", "select" to "id,name,city", "order" to "name")) }
        return json.decodeFromString(ListSerializer(CollegeRow.serializer()), text)
    }

    suspend fun departments(collegeId: String): List<DepartmentRow> {
        val text = call { request(rest("departments", "select" to "id,name", "college_id" to "eq.$collegeId", "order" to "name")) }
        return json.decodeFromString(ListSerializer(DepartmentRow.serializer()), text)
    }

    suspend fun completeOnboarding(fullName: String, collegeId: String?, departmentId: String? = null, yearOfStudy: String? = null) {
        val uid = userId ?: throw ApiException("Sign in first.")
        call { request("$base/rest/v1/rpc/accept_terms", "{}") }
        call {
            request(
                rest("profiles", "id" to "eq.$uid"),
                json.encodeToString(OnboardPatch.serializer(), OnboardPatch(fullName.trim(), collegeId, java.time.Instant.now().toString(), departmentId, yearOfStudy)),
                patch = true,
            )
        }
    }

    suspend fun profileEdit(): ProfileEditRow? {
        val uid = userId ?: return null
        val text = call { request(rest("profiles", "select" to "full_name,headline,bio,college_id", "id" to "eq.$uid")) }
        return json.decodeFromString(ListSerializer(ProfileEditRow.serializer()), text).firstOrNull()
    }

    suspend fun saveProfileText(headline: String, bio: String) {
        val uid = userId ?: throw ApiException("Sign in first.")
        call { request(rest("profiles", "id" to "eq.$uid"), json.encodeToString(ProfileTextPatch.serializer(), ProfileTextPatch(headline.trim(), bio.trim())), patch = true) }
    }

    /** Students only; the database checks the role and that the college is active. */
    suspend fun changeCollege(collegeId: String) {
        call { request("$base/rest/v1/rpc/change_my_college", json.encodeToString(ChangeCollegeBody.serializer(), ChangeCollegeBody(collegeId))) }
    }

    fun signOut() = store(null)

    private fun rest(path: String, vararg query: Pair<String, String>): String {
        val url = "$base/rest/v1/$path".toHttpUrl().newBuilder().apply { query.forEach { (k, v) -> addQueryParameter(k, v) } }.build()
        return url.toString()
    }

    suspend fun events(search: String): List<EventSummary> {
        val q = mutableListOf(
            "select" to "id,title,summary,category,mode,venue,starts_at,ends_at,status,team_max,fee_amount,fee_currency,banner_url,skills",
            "status" to "in.(published,registration_closed,in_progress)",
            "order" to "starts_at.asc.nullslast",
            "limit" to "60",
        )
        if (search.isNotBlank()) q += "title" to "ilike.*${search.trim().replace(Regex("[%_,()*]"), " ")}*"
        val text = call { request(rest("events", *q.toTypedArray())) }
        return json.decodeFromString(ListSerializer(EventSummary.serializer()), text)
    }

    suspend fun event(id: String): EventSummary? {
        val text = call {
            request(rest("events", "select" to "id,title,summary,category,mode,venue,starts_at,ends_at,status,team_min,team_max,capacity,registration_closes_at,about_text,fee_amount,fee_currency,banner_url,theme_tracks,details,gallery,contacts,rewards,about_host,skills,created_by,college_id", "id" to "eq.$id"))
        }
        return json.decodeFromString(ListSerializer(EventSummary.serializer()), text).firstOrNull()
    }

    /** Asks the server to open a payment order. The server, not the phone, later confirms the payment. */
    suspend fun createPayment(registrationId: String): PaymentOrder {
        val text = call { request("$base/functions/v1/create-payment", """{"registration_id":"$registrationId"}""") }
        return json.decodeFromString(PaymentOrder.serializer(), text)
    }

    /** Gives the place up. The database refuses once the event no longer allows it. */
    suspend fun withdraw(eventId: String) {
        call { request("$base/rest/v1/rpc/withdraw_registration", """{"p_event":"$eventId"}""") }
    }

    suspend fun reportEvent(eventId: String, reason: String) {
        val uid = userId ?: throw ApiException("Sign in first.")
        call { request(rest("event_flags"), json.encodeToString(FlagBody.serializer(), FlagBody(eventId, uid, reason.trim()))) }
    }

    suspend fun hostProfile(id: String): HostProfile? {
        val text = call { request(rest("profiles", "select" to "id,full_name,headline,bio,college_id", "id" to "eq.$id")) }
        return json.decodeFromString(ListSerializer(HostProfile.serializer()), text).firstOrNull()
    }

    suspend fun collegeName(id: String): String? {
        val text = call { request(rest("colleges", "select" to "id,name", "id" to "eq.$id")) }
        return json.decodeFromString(ListSerializer(CollegeName.serializer()), text).firstOrNull()?.name
    }

    suspend fun hostEvents(userId: String): List<EventSummary> {
        val text = call {
            request(rest("events", "select" to "id,title,summary,category,mode,venue,starts_at,ends_at,status,team_max,fee_amount,fee_currency,banner_url", "created_by" to "eq.$userId", "status" to "in.(published,registration_closed,in_progress,completed)", "order" to "starts_at.desc.nullslast"))
        }
        return json.decodeFromString(ListSerializer(EventSummary.serializer()), text)
    }

    suspend fun myRegistrations(): List<MyRegistration> {
        val uid = userId ?: return emptyList()
        val text = call {
            request(
                rest(
                    "registrations",
                    "select" to "id,event_id,status,checked_in_at,team_id,created_at,payment_status,events(title,starts_at,venue)",
                    "user_id" to "eq.$uid",
                    "status" to "neq.withdrawn",
                    "order" to "created_at.desc",
                ),
            )
        }
        return json.decodeFromString(ListSerializer(MyRegistration.serializer()), text)
    }

    suspend fun registerSolo(eventId: String) {
        call { request("$base/rest/v1/rpc/register_solo", json.encodeToString(RegisterSoloBody.serializer(), RegisterSoloBody(eventId))) }
    }

    suspend fun registerNewTeam(eventId: String, teamName: String) {
        call { request("$base/rest/v1/rpc/register_new_team", json.encodeToString(RegisterTeamBody.serializer(), RegisterTeamBody(eventId, teamName.trim()))) }
    }

    suspend fun registerJoinTeam(code: String) {
        call { request("$base/rest/v1/rpc/register_join_team", json.encodeToString(JoinTeamBody.serializer(), JoinTeamBody(code.trim()))) }
    }

    suspend fun rounds(eventId: String): List<RoundSummary> {
        val text = call {
            request(rest("rounds", "select" to "id,name,type,starts_at,ends_at,instructions", "event_id" to "eq.$eventId", "order" to "position.asc"))
        }
        return json.decodeFromString(ListSerializer(RoundSummary.serializer()), text)
    }

    suspend fun notifications(): List<AppNotification> {
        val uid = userId ?: return emptyList()
        val text = call {
            request(rest("notifications", "select" to "id,title,body,read_at,created_at,type,link", "user_id" to "eq.$uid", "order" to "created_at.desc", "limit" to "80"))
        }
        return json.decodeFromString(ListSerializer(AppNotification.serializer()), text)
    }

    suspend fun markAllRead() {
        val uid = userId ?: return
        val now = java.time.Instant.now().toString()
        call {
            request(rest("notifications", "user_id" to "eq.$uid", "read_at" to "is.null"), json.encodeToString(ReadPatch.serializer(), ReadPatch(now)), patch = true)
        }
    }

    suspend fun submissions(registrationId: String): List<SubmissionRow> {
        val text = call { request(rest("submissions", "select" to "id,round_id,content,files", "registration_id" to "eq.$registrationId")) }
        return json.decodeFromString(ListSerializer(SubmissionRow.serializer()), text)
    }

    suspend fun saveSubmission(registrationId: String, roundId: String, existingId: String?, content: String, link: String = "") {
        val links = if (link.isBlank()) emptyList() else listOf(link.trim())
        if (existingId != null) {
            call { request(rest("submissions", "id" to "eq.$existingId"), json.encodeToString(SubmissionPatch.serializer(), SubmissionPatch(content, links)), patch = true) }
        } else {
            call { request(rest("submissions"), json.encodeToString(NewSubmission.serializer(), NewSubmission(roundId, registrationId, content, links))) }
        }
    }

    suspend fun certificates(): List<CertificateRow> {
        val uid = userId ?: return emptyList()
        val text = call {
            request(rest("certificates", "select" to "id,kind,title,verification_code,issued_at", "user_id" to "eq.$uid", "order" to "issued_at.desc"))
        }
        return json.decodeFromString(ListSerializer(CertificateRow.serializer()), text)
    }

    suspend fun platformStatus(): PlatformStatus {
        val text = call { request("$base/rest/v1/rpc/platform_status", "{}") }
        return json.decodeFromString(PlatformStatus.serializer(), text)
    }

    /** The signed-in person's role and suspension, or null when it cannot be read. */
    suspend fun account(): AccountRow? {
        val uid = userId ?: return null
        val text = call { request(rest("profiles", "select" to "role,suspended_at,suspended_reason", "id" to "eq.$uid")) }
        return json.decodeFromString(ListSerializer(AccountRow.serializer()), text).firstOrNull()
    }

    suspend fun isOrganizer(): Boolean {
        val uid = userId ?: return false
        val text = call { request(rest("profiles", "select" to "role", "id" to "eq.$uid")) }
        val role = json.decodeFromString(ListSerializer(RoleRow.serializer()), text).firstOrNull()?.role
        return role == "organizer" || role == "college_admin" || role == "super_admin"
    }

    suspend fun checkIn(registrationId: String): CheckInResult {
        val text = call { request("$base/rest/v1/rpc/check_in", json.encodeToString(CheckInBody.serializer(), CheckInBody(registrationId))) }
        return json.decodeFromString(ListSerializer(CheckInResult.serializer()), text).first()
    }

    suspend fun judging(): List<JudgeAssignment> {
        val uid = userId ?: return emptyList()
        val text = call {
            request(rest("event_judges", "select" to "event_id,status,events(title,starts_at,venue)", "user_id" to "eq.$uid", "status" to "neq.declined"))
        }
        return json.decodeFromString(ListSerializer(JudgeAssignment.serializer()), text)
    }

    suspend fun respondInvite(eventId: String, accept: Boolean) {
        call { request("$base/rest/v1/rpc/respond_judge_invite", json.encodeToString(RespondInviteBody.serializer(), RespondInviteBody(eventId, accept))) }
    }

    suspend fun judgeQueue(eventId: String): List<QueueRow> {
        val text = call { request("$base/rest/v1/rpc/judge_queue", json.encodeToString(QueueBody.serializer(), QueueBody(eventId))) }
        return json.decodeFromString(ListSerializer(QueueRow.serializer()), text)
    }

    suspend fun rubric(roundId: String): List<RubricItem> {
        val text = call { request(rest("rounds", "select" to "rubric", "id" to "eq.$roundId")) }
        return json.decodeFromString(ListSerializer(RubricRow.serializer()), text).firstOrNull()?.rubric.orEmpty()
    }

    suspend fun submissionContent(id: String): String? {
        val text = call { request(rest("submissions", "select" to "content", "id" to "eq.$id")) }
        return json.decodeFromString(ListSerializer(SubmissionBody.serializer()), text).firstOrNull()?.content
    }

    suspend fun submitEvaluation(submissionId: String, criteria: Map<String, Double>, comment: String) {
        call {
            request("$base/rest/v1/rpc/submit_evaluation", json.encodeToString(EvaluationBody.serializer(), EvaluationBody(submissionId, criteria, comment.ifBlank { null })))
        }
    }

    /** The entry as a judge sees it: the written answer and any links, never a name. */
    suspend fun entryContent(id: String): EntryContent {
        val text = call { request(rest("submissions", "select" to "content,links", "id" to "eq.$id")) }
        return json.decodeFromString(ListSerializer(EntryContent.serializer()), text).firstOrNull() ?: EntryContent()
    }

    /** My saved draft for an entry, or my final score when I already submitted. Null when neither exists. */
    suspend fun myScoreSheet(submissionId: String): ScoreSheet? {
        val uid = userId ?: return null
        val final = call { request(rest("scores", "select" to "criteria,comment", "submission_id" to "eq.$submissionId", "judge_id" to "eq.$uid")) }
        json.decodeFromString(ListSerializer(ScoreSheet.serializer()), final).firstOrNull()?.let { return it }
        val draft = call { request(rest("score_drafts", "select" to "criteria,comment", "submission_id" to "eq.$submissionId", "judge_id" to "eq.$uid")) }
        return json.decodeFromString(ListSerializer(ScoreSheet.serializer()), draft).firstOrNull()
    }

    suspend fun saveScoreDraft(submissionId: String, criteria: Map<String, Double>, comment: String) {
        val uid = userId ?: throw ApiException("Sign in again to save.")
        val body = DraftBody(submissionId, uid, criteria, comment.ifBlank { null }, java.time.Instant.now().toString())
        call { request(rest("score_drafts", "on_conflict" to "submission_id,judge_id"), json.encodeToString(DraftBody.serializer(), body), upsert = true) }
    }

    suspend fun declareConflict(submissionId: String, reason: String) {
        call { request("$base/rest/v1/rpc/declare_conflict", json.encodeToString(ConflictBody.serializer(), ConflictBody(submissionId, reason.trim()))) }
    }

    suspend fun isCollegeAdmin(): Boolean {
        val uid = userId ?: return false
        val text = call { request(rest("profiles", "select" to "role", "id" to "eq.$uid")) }
        return json.decodeFromString(ListSerializer(RoleOnly.serializer()), text).firstOrNull()?.role == "college_admin"
    }

    suspend fun pendingEvents(): List<PendingEvent> {
        val text = call { request(rest("events", "select" to "id,title,summary,starts_at", "status" to "eq.pending_approval", "order" to "updated_at.desc")) }
        return json.decodeFromString(ListSerializer(PendingEvent.serializer()), text)
    }

    suspend fun pendingOrganizerRequests(): List<OrgRequest> {
        val text = call { request(rest("organizer_requests", "select" to "id,club_name,reason,created_at", "status" to "eq.pending", "order" to "created_at.desc")) }
        return json.decodeFromString(ListSerializer(OrgRequest.serializer()), text)
    }

    suspend fun reviewOrganizerRequest(id: String, approve: Boolean) {
        call { request("$base/rest/v1/rpc/review_organizer_request", json.encodeToString(ReviewRequestBody.serializer(), ReviewRequestBody(id, approve))) }
    }

    suspend fun transitionEvent(id: String, to: String) {
        call { request("$base/rest/v1/rpc/transition_event_status", json.encodeToString(TransitionBody.serializer(), TransitionBody(id, to))) }
    }

    suspend fun passport(): List<PassportSkill> {
        val uid = userId ?: return emptyList()
        val prof = call { request(rest("profiles", "select" to "skills", "id" to "eq.$uid")) }
        val claimed = json.decodeFromString(ListSerializer(ProfileSkills.serializer()), prof).firstOrNull()?.skills.orEmpty()
        val certs = call { request(rest("certificates", "select" to "issued_at,events(title,skills)", "user_id" to "eq.$uid")) }
        return buildPassport(claimed, json.decodeFromString(ListSerializer(CertWithEvent.serializer()), certs))
    }

    suspend fun circles(): List<CircleRow> {
        val text = call { request(rest("circles", "select" to "id,name,description", "order" to "name.asc")) }
        return json.decodeFromString(ListSerializer(CircleRow.serializer()), text)
    }

    suspend fun myCircleIds(): Set<String> {
        val uid = userId ?: return emptySet()
        val text = call { request(rest("circle_members", "select" to "circle_id", "user_id" to "eq.$uid")) }
        return json.decodeFromString(ListSerializer(CircleMemberRow.serializer()), text).map { it.circleId }.toSet()
    }

    suspend fun joinCircle(id: String) {
        call { request(rest("circle_members"), json.encodeToString(JoinCircleBody.serializer(), JoinCircleBody(id))) }
    }

    suspend fun leaveCircle(id: String) {
        val uid = userId ?: throw ApiException("Sign in first.")
        call { request(rest("circle_members", "circle_id" to "eq.$id", "user_id" to "eq.$uid"), delete = true) }
    }

    suspend fun circlePosts(circleId: String): List<CirclePostRow> {
        val text = call { request(rest("circle_posts", "select" to "id,kind,title,body,created_at,circle_votes(count),circle_replies(count)", "circle_id" to "eq.$circleId", "order" to "created_at.desc", "limit" to "50")) }
        return json.decodeFromString(ListSerializer(CirclePostRow.serializer()), text)
    }

    /** Post ids in this list that the signed-in user has upvoted. */
    suspend fun myVotes(): Set<String> {
        val uid = userId ?: return emptySet()
        val text = call { request(rest("circle_votes", "select" to "post_id", "user_id" to "eq.$uid")) }
        return json.decodeFromString(ListSerializer(VoteRow.serializer()), text).map { it.postId }.toSet()
    }

    suspend fun setVote(postId: String, on: Boolean) {
        val uid = userId ?: return
        if (on) call { request(rest("circle_votes"), json.encodeToString(NewVoteBody.serializer(), NewVoteBody(postId))) }
        else call { request(rest("circle_votes", "post_id" to "eq.$postId", "user_id" to "eq.$uid"), delete = true) }
    }

    suspend fun replies(postId: String): List<ReplyRow> {
        val text = call { request(rest("circle_replies", "select" to "id,body,created_at,profiles(full_name)", "post_id" to "eq.$postId", "order" to "created_at.asc")) }
        return json.decodeFromString(ListSerializer(ReplyRow.serializer()), text)
    }

    suspend fun addReply(postId: String, body: String) {
        call { request(rest("circle_replies"), json.encodeToString(NewReplyBody.serializer(), NewReplyBody(postId, body.trim()))) }
    }

    suspend fun createPost(circleId: String, title: String, body: String, kind: String = "discussion") {
        call { request(rest("circle_posts"), json.encodeToString(NewPostBody.serializer(), NewPostBody(circleId, kind, title.trim(), body.trim()))) }
    }

    suspend fun tickets(): List<TicketRow> {
        val uid = userId ?: return emptyList()
        val text = call { request(rest("support_tickets", "select" to "id,subject,status,category", "user_id" to "eq.$uid", "order" to "updated_at.desc")) }
        return json.decodeFromString(ListSerializer(TicketRow.serializer()), text)
    }

    suspend fun ticketMessages(ticketId: String): List<MessageRow> {
        val text = call { request(rest("support_messages", "select" to "id,body,is_staff,created_at", "ticket_id" to "eq.$ticketId", "order" to "created_at.asc")) }
        return json.decodeFromString(ListSerializer(MessageRow.serializer()), text)
    }

    suspend fun createTicket(subject: String, category: String, body: String) {
        val text = call {
            request(rest("support_tickets"), json.encodeToString(NewTicketBody.serializer(), NewTicketBody(subject.trim(), category)), returning = true)
        }
        val id = json.decodeFromString(ListSerializer(IdOnly.serializer()), text).first().id
        replyTicket(id, body)
    }

    suspend fun replyTicket(ticketId: String, body: String) {
        call { request(rest("support_messages"), json.encodeToString(NewMessageBody.serializer(), NewMessageBody(ticketId, body.trim()))) }
    }

    suspend fun quizStart(roundId: String): QuizPayload {
        val text = call { request("$base/rest/v1/rpc/quiz_start", json.encodeToString(QuizStartBody.serializer(), QuizStartBody(roundId))) }
        return json.decodeFromString(QuizPayload.serializer(), text)
    }

    suspend fun quizSave(attemptId: String, questionId: String, choice: Int?) {
        call { request("$base/rest/v1/rpc/quiz_save", json.encodeToString(QuizSaveBody.serializer(), QuizSaveBody(attemptId, questionId, choice))) }
    }

    suspend fun quizSubmit(attemptId: String): QuizPayload {
        val text = call { request("$base/rest/v1/rpc/quiz_submit", json.encodeToString(QuizSubmitBody.serializer(), QuizSubmitBody(attemptId))) }
        return json.decodeFromString(QuizPayload.serializer(), text)
    }

    suspend fun announcements(eventId: String): List<AnnouncementRow> {
        val text = call { request(rest("announcements", "select" to "id,title,body,created_at", "event_id" to "eq.$eventId", "order" to "created_at.desc", "limit" to "20")) }
        return json.decodeFromString(ListSerializer(AnnouncementRow.serializer()), text)
    }

    suspend fun teamTasks(teamId: String): List<TeamTaskRow> {
        val text = call { request(rest("team_tasks", "select" to "id,title,status,priority", "team_id" to "eq.$teamId", "order" to "created_at.asc")) }
        return json.decodeFromString(ListSerializer(TeamTaskRow.serializer()), text)
    }

    suspend fun addTeamTask(teamId: String, title: String) {
        call { request(rest("team_tasks"), json.encodeToString(NewTaskBody.serializer(), NewTaskBody(teamId, title.trim()))) }
    }

    suspend fun setTeamTaskStatus(id: String, status: String) {
        call { request(rest("team_tasks", "id" to "eq.$id"), json.encodeToString(TaskStatusPatch.serializer(), TaskStatusPatch(status)), patch = true) }
    }

    suspend fun generalChannel(teamId: String): ChannelRow? {
        val text = call { request(rest("team_channels", "select" to "id,name", "team_id" to "eq.$teamId", "name" to "eq.general", "limit" to "1")) }
        return json.decodeFromString(ListSerializer(ChannelRow.serializer()), text).firstOrNull()
    }

    suspend fun teamMessages(channelId: String): List<TeamMessageRow> {
        val text = call { request(rest("team_messages", "select" to "id,body,created_at,profiles(full_name)", "channel_id" to "eq.$channelId", "order" to "created_at.asc", "limit" to "100")) }
        return json.decodeFromString(ListSerializer(TeamMessageRow.serializer()), text)
    }

    suspend fun sendTeamMessage(teamId: String, channelId: String, body: String) {
        call { request(rest("team_messages"), json.encodeToString(NewTeamMessageBody.serializer(), NewTeamMessageBody(teamId, channelId, body.trim()))) }
    }

    /** Uploads one file to the private submissions bucket, then records it on the submission (creating it if needed). */
    suspend fun attachSubmissionFile(registrationId: String, roundId: String, existing: SubmissionRow?, fileName: String, mime: String, bytes: ByteArray) {
        if (bytes.size > MAX_UPLOAD_BYTES) throw ApiException("That file is over 25 MB.")
        val safe = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").take(100).ifBlank { "file" }
        val path = "$registrationId/$roundId/${System.currentTimeMillis()}-$safe"
        withContext(Dispatchers.IO) {
            val send = {
                val b = Request.Builder().url("$base/storage/v1/object/submissions/$path")
                    .header("apikey", BuildConfig.SUPABASE_KEY)
                    .header("Authorization", "Bearer ${session?.accessToken ?: BuildConfig.SUPABASE_KEY}")
                    .post(bytes.toRequestBody(mime.toMediaType()))
                    .build()
                execute(b)
            }
            try { send() } catch (e: ApiException) { if (e.code == 401 && refresh()) send() else throw e }
        }
        val files = (existing?.files ?: emptyList()) + SubmittedFile(fileName, path, bytes.size.toLong(), "submissions")
        if (existing != null) {
            call { request(rest("submissions", "id" to "eq.${existing.id}"), json.encodeToString(FilesPatch.serializer(), FilesPatch(files)), patch = true) }
        } else {
            call { request(rest("submissions"), json.encodeToString(NewSubmissionFiles.serializer(), NewSubmissionFiles(roundId, registrationId, files))) }
        }
    }

    /** Notification categories this person has muted (the database default is none). */
    suspend fun mutedCategories(): List<String> {
        val uid = userId ?: return emptyList()
        val text = call { request(rest("notification_preferences", "select" to "muted", "user_id" to "eq.$uid")) }
        return json.decodeFromString(ListSerializer(MutedRow.serializer()), text).firstOrNull()?.muted ?: emptyList()
    }

    suspend fun setMuted(muted: List<String>) {
        val uid = userId ?: throw ApiException("Sign in first.")
        call { request(rest("notification_preferences"), json.encodeToString(MutedBody.serializer(), MutedBody(uid, muted)), upsert = true) }
    }

    // ---- Portfolio, people and achievements.

    /** A portfolio as the caller may see it; null when its owner keeps it private. */
    suspend fun portfolio(userId: String): PortfolioData? {
        val text = call { request("$base/rest/v1/rpc/public_portfolio", json.encodeToString(PortfolioBody.serializer(), PortfolioBody(userId))) }
        if (text.isBlank() || text.trim() == "null") return null
        return json.decodeFromString(PortfolioData.serializer(), text)
    }

    suspend fun recordPortfolioView(userId: String) {
        call { request("$base/rest/v1/rpc/record_portfolio_view", json.encodeToString(PortfolioBody.serializer(), PortfolioBody(userId))) }
    }

    suspend fun searchPeople(query: String): List<PersonHit> {
        val text = call { request("$base/rest/v1/rpc/search_people", json.encodeToString(SearchPeopleBody.serializer(), SearchPeopleBody(query.trim()))) }
        return json.decodeFromString(ListSerializer(PersonHit.serializer()), text)
    }

    suspend fun myAchievements(): List<AchievementRow> {
        val uid = userId ?: return emptyList()
        val text = call { request(rest("achievements", "select" to "id,title,kind,issuer,achieved_on,link,details,status,review_note", "user_id" to "eq.$uid", "order" to "created_at.desc")) }
        return json.decodeFromString(ListSerializer(AchievementRow.serializer()), text)
    }

    suspend fun addAchievement(a: NewAchievement) {
        call { request(rest("achievements"), json.encodeToString(NewAchievement.serializer(), a)) }
    }

    suspend fun deleteAchievement(id: String) {
        call { request(rest("achievements", "id" to "eq.$id"), delete = true) }
    }

    suspend fun markRead(id: String) {
        val now = java.time.Instant.now().toString()
        call { request(rest("notifications", "id" to "eq.$id"), json.encodeToString(ReadPatch.serializer(), ReadPatch(now)), patch = true) }
    }

    // ---- Journey, results, compare and role requests.

    suspend fun journey(): List<JourneyReg> {
        val uid = userId ?: return emptyList()
        val text = call {
            request(rest("registrations", "select" to "id,event_id,status,team_id,checked_in_at,created_at,payment_status,events(title,starts_at,ends_at,status)", "user_id" to "eq.$uid", "order" to "created_at.desc"))
        }
        return json.decodeFromString(ListSerializer(JourneyReg.serializer()), text)
    }

    suspend fun teamNames(ids: List<String>): Map<String, String> {
        if (ids.isEmpty()) return emptyMap()
        val text = call { request(rest("teams", "select" to "id,name", "id" to "in.(${ids.joinToString(",")})")) }
        return json.decodeFromString(ListSerializer(TeamName.serializer()), text).associate { it.id to it.name }
    }

    suspend fun leaderboard(eventId: String): List<LeaderRow> {
        val text = call { request("$base/rest/v1/rpc/event_leaderboard", json.encodeToString(LeaderboardBody.serializer(), LeaderboardBody(eventId))) }
        return json.decodeFromString(ListSerializer(LeaderRow.serializer()), text)
    }

    suspend fun compareEvents(ids: List<String>): List<CompareEvent> {
        if (ids.isEmpty()) return emptyList()
        val text = call {
            request(rest("events", "select" to "id,title,mode,venue,starts_at,ends_at,team_min,team_max,capacity,rewards,registration_closes_at,theme_tracks", "id" to "in.(${ids.joinToString(",")})"))
        }
        val byId = json.decodeFromString(ListSerializer(CompareEvent.serializer()), text).associateBy { it.id }
        return ids.mapNotNull { byId[it] }
    }

    suspend fun myOrganizerRequests(): List<RoleRequestRow> {
        val uid = userId ?: return emptyList()
        val text = call { request(rest("organizer_requests", "select" to "status,created_at,review_note", "user_id" to "eq.$uid", "order" to "created_at.desc")) }
        return json.decodeFromString(ListSerializer(RoleRequestRow.serializer()), text)
    }

    suspend fun requestOrganizer(collegeId: String, clubName: String, reason: String) {
        val uid = userId ?: throw ApiException("Sign in first.")
        val body = NewOrganizerRequest(uid, collegeId, clubName.trim(), reason.trim().ifBlank { null })
        call { request(rest("organizer_requests"), json.encodeToString(NewOrganizerRequest.serializer(), body)) }
    }

    suspend fun myCollegeAdminRequests(): List<RoleRequestRow> {
        val uid = userId ?: return emptyList()
        val text = call { request(rest("college_admin_requests", "select" to "status,created_at,review_note", "user_id" to "eq.$uid", "order" to "created_at.desc")) }
        return json.decodeFromString(ListSerializer(RoleRequestRow.serializer()), text)
    }

    suspend fun requestCollegeAdmin(collegeId: String?, name: String, city: String, designation: String, proofUrl: String) {
        val uid = userId ?: throw ApiException("Sign in first.")
        val body = NewCollegeAdminRequest(uid, collegeId, name.trim(), city.trim().ifBlank { null }, designation.trim(), proofUrl.trim().ifBlank { null })
        call { request(rest("college_admin_requests"), json.encodeToString(NewCollegeAdminRequest.serializer(), body)) }
    }

    // ---- Projects.

    suspend fun projects(): List<ProjectRow> {
        val text = call { request(rest("projects", "select" to "id,name,pitch,description,track,skills,repo_url,event_id,team_id", "order" to "updated_at.desc")) }
        return json.decodeFromString(ListSerializer(ProjectRow.serializer()), text)
    }

    suspend fun project(id: String): ProjectRow? {
        val text = call { request(rest("projects", "select" to "id,name,pitch,description,track,skills,repo_url,event_id,team_id", "id" to "eq.$id")) }
        return json.decodeFromString(ListSerializer(ProjectRow.serializer()), text).firstOrNull()
    }

    suspend fun createProject(name: String, pitch: String, description: String, track: String, skills: List<String>, teamId: String?): ProjectRow {
        val uid = userId ?: throw ApiException("Sign in first.")
        val body = NewProject(uid, name.trim(), pitch.trim().ifBlank { null }, description.trim().ifBlank { null }, track.trim().ifBlank { null }, skills, teamId)
        val text = call { request(rest("projects"), json.encodeToString(NewProject.serializer(), body), returning = true) }
        return json.decodeFromString(ListSerializer(ProjectRow.serializer()), text).first()
    }

    suspend fun updateProject(id: String, p: ProjectPatch) {
        call { request(rest("projects", "id" to "eq.$id"), json.encodeToString(ProjectPatch.serializer(), p), patch = true) }
    }

    suspend fun projectFiles(id: String): List<ProjectFileRow> {
        val text = call { request(rest("project_files", "select" to "id,name,path,size_bytes,mime", "project_id" to "eq.$id", "order" to "created_at.desc")) }
        return json.decodeFromString(ListSerializer(ProjectFileRow.serializer()), text)
    }

    /** Uploads an event banner to the public event-media bucket and returns its public link. Only the event's organizers may. */
    suspend fun uploadEventImage(eventId: String, bytes: ByteArray): String {
        if (bytes.size > MAX_IMAGE_BYTES) throw ApiException("That photo is over 5 MB even after shrinking.")
        val path = "$eventId/${java.util.UUID.randomUUID()}.jpg"
        withContext(Dispatchers.IO) {
            val send = {
                val b = Request.Builder().url("$base/storage/v1/object/event-media/$path")
                    .header("apikey", BuildConfig.SUPABASE_KEY)
                    .header("Authorization", "Bearer ${session?.accessToken ?: BuildConfig.SUPABASE_KEY}")
                    .post(bytes.toRequestBody("image/jpeg".toMediaType()))
                    .build()
                execute(b)
            }
            try { send() } catch (e: ApiException) { if (e.code == 401 && refresh()) send() else throw e }
        }
        return "$base/storage/v1/object/public/event-media/$path"
    }

    suspend fun uploadProjectFile(projectId: String, fileName: String, mime: String, bytes: ByteArray) {
        val uid = userId ?: throw ApiException("Sign in first.")
        if (bytes.size > MAX_UPLOAD_BYTES) throw ApiException("That file is over 25 MB.")
        val safe = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").takeLast(120).ifBlank { "file" }
        val path = "$projectId/${java.util.UUID.randomUUID()}-$safe"
        withContext(Dispatchers.IO) {
            val send = {
                val b = Request.Builder().url("$base/storage/v1/object/project-files/$path")
                    .header("apikey", BuildConfig.SUPABASE_KEY)
                    .header("Authorization", "Bearer ${session?.accessToken ?: BuildConfig.SUPABASE_KEY}")
                    .post(bytes.toRequestBody(mime.toMediaType()))
                    .build()
                execute(b)
            }
            try { send() } catch (e: ApiException) { if (e.code == 401 && refresh()) send() else throw e }
        }
        val row = NewProjectFile(projectId, fileName.take(200), path, bytes.size.toLong(), mime, uid)
        try {
            call { request(rest("project_files"), json.encodeToString(NewProjectFile.serializer(), row)) }
        } catch (e: ApiException) {
            runCatching { call { request("$base/storage/v1/object/project-files/$path", delete = true) } }
            throw e
        }
    }

    suspend fun deleteProjectFile(file: ProjectFileRow) {
        call { request(rest("project_files", "id" to "eq.${file.id}"), delete = true) }
        runCatching { call { request("$base/storage/v1/object/project-files/${file.path}", delete = true) } }
    }

    /** Uploads a file to the team's private bucket and records it so every teammate sees it. */
    suspend fun uploadTeamFile(teamId: String, fileName: String, mime: String, bytes: ByteArray) {
        val uid = userId ?: throw ApiException("Sign in first.")
        if (bytes.size > 50 * 1024 * 1024) throw ApiException("That file is over 50 MB.")
        val safe = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").takeLast(120).ifBlank { "file" }
        val path = "$teamId/${java.util.UUID.randomUUID()}-$safe"
        withContext(Dispatchers.IO) {
            val send = {
                val b = Request.Builder().url("$base/storage/v1/object/team-files/$path")
                    .header("apikey", BuildConfig.SUPABASE_KEY)
                    .header("Authorization", "Bearer ${session?.accessToken ?: BuildConfig.SUPABASE_KEY}")
                    .post(bytes.toRequestBody(mime.toMediaType()))
                    .build()
                execute(b)
            }
            try { send() } catch (e: ApiException) { if (e.code == 401 && refresh()) send() else throw e }
        }
        val body = kotlinx.serialization.json.buildJsonObject {
            put("team_id", kotlinx.serialization.json.JsonPrimitive(teamId))
            put("name", kotlinx.serialization.json.JsonPrimitive(fileName.take(200)))
            put("path", kotlinx.serialization.json.JsonPrimitive(path))
            put("size_bytes", kotlinx.serialization.json.JsonPrimitive(bytes.size.toLong()))
            put("mime", kotlinx.serialization.json.JsonPrimitive(mime))
            put("uploaded_by", kotlinx.serialization.json.JsonPrimitive(uid))
        }.toString()
        try {
            call { request(rest("team_files"), body) }
        } catch (e: ApiException) {
            runCatching { call { request("$base/storage/v1/object/team-files/$path", delete = true) } }
            throw e
        }
    }

    suspend fun deleteTeamFile(id: String, path: String) {
        call { request(rest("team_files", "id" to "eq.$id"), delete = true) }
        runCatching { call { request("$base/storage/v1/object/team-files/$path", delete = true) } }
    }

    suspend fun teamFileUrl(path: String): String {
        val text = call { request("$base/storage/v1/object/sign/team-files/$path", json.encodeToString(SignedUrlBody.serializer(), SignedUrlBody())) }
        val rel = json.decodeFromString(SignedUrlReply.serializer(), text).signedURL
        return "$base/storage/v1" + if (rel.startsWith("/")) rel else "/$rel"
    }

    /** A link that opens a project file for two minutes. */
    suspend fun projectFileUrl(path: String): String {
        val text = call { request("$base/storage/v1/object/sign/project-files/$path", json.encodeToString(SignedUrlBody.serializer(), SignedUrlBody())) }
        val rel = json.decodeFromString(SignedUrlReply.serializer(), text).signedURL
        return "$base/storage/v1" + if (rel.startsWith("/")) rel else "/$rel"
    }

    suspend fun projectVersions(id: String): List<ProjectVersionRow> {
        val text = call { request(rest("project_versions", "select" to "id,number,label,created_at,submitted_round_id", "project_id" to "eq.$id", "order" to "number.desc")) }
        return json.decodeFromString(ListSerializer(ProjectVersionRow.serializer()), text)
    }

    suspend fun saveVersion(projectId: String, label: String) {
        call { request("$base/rest/v1/rpc/save_project_version", json.encodeToString(SaveVersionBody.serializer(), SaveVersionBody(projectId, label.trim()))) }
    }

    suspend fun restoreVersion(versionId: String) {
        call { request("$base/rest/v1/rpc/restore_project_version", json.encodeToString(RestoreVersionBody.serializer(), RestoreVersionBody(versionId))) }
    }

    suspend fun submitProject(projectId: String, roundId: String) {
        call { request("$base/rest/v1/rpc/submit_project", json.encodeToString(SubmitProjectBody.serializer(), SubmitProjectBody(projectId, roundId))) }
    }

    // ---- Saved and recently viewed events, and the account-data rights.

    /** Event ids the signed-in person has saved, newest first. */
    suspend fun watchlistIds(): List<String> {
        val uid = userId ?: return emptyList()
        val text = call { request(rest("watchlist", "select" to "event_id", "user_id" to "eq.$uid", "order" to "created_at.desc")) }
        return json.decodeFromString(ListSerializer(EventIdRow.serializer()), text).map { it.eventId }
    }

    suspend fun setWatching(eventId: String, on: Boolean) {
        val uid = userId ?: throw ApiException("Sign in first.")
        if (on) {
            call { request(rest("watchlist"), json.encodeToString(WatchBody.serializer(), WatchBody(uid, eventId))) }
        } else {
            call { request(rest("watchlist", "user_id" to "eq.$uid", "event_id" to "eq.$eventId"), delete = true) }
        }
    }

    suspend fun recentIds(): List<String> {
        val uid = userId ?: return emptyList()
        val text = call { request(rest("recently_viewed", "select" to "event_id", "user_id" to "eq.$uid", "order" to "viewed_at.desc", "limit" to "20")) }
        return json.decodeFromString(ListSerializer(EventIdRow.serializer()), text).map { it.eventId }
    }

    /** Counts a view and keeps the 20 most recent. The database decides whether the person may see the event. */
    suspend fun trackView(eventId: String) {
        call { request("$base/rest/v1/rpc/track_event_view", json.encodeToString(TrackViewBody.serializer(), TrackViewBody(eventId))) }
    }

    /** Events by id, in the order given. Events the person cannot see are simply left out by row-level security. */
    suspend fun eventsByIds(ids: List<String>): List<EventSummary> {
        if (ids.isEmpty()) return emptyList()
        val text = call {
            request(rest("events", "select" to "id,title,summary,category,mode,venue,starts_at,ends_at,status,team_max,fee_amount,fee_currency,banner_url", "id" to "in.(${ids.joinToString(",")})"))
        }
        val byId = json.decodeFromString(ListSerializer(EventSummary.serializer()), text).associateBy { it.id }
        return ids.mapNotNull { byId[it] }
    }

    /** Everything the platform holds about this person, as JSON text. */
    suspend fun exportMyData(): String = call { request("$base/rest/v1/rpc/export_my_data", "{}") }

    /** Deletes the account on the server, then clears the local session. */
    suspend fun deleteMyAccount() {
        call { request("$base/rest/v1/rpc/delete_my_account", "{}") }
        store(null)
    }

    // Plain pass-throughs for the organizer, college and platform screens. Every rule is still enforced by RLS.
    internal val codec: Json get() = json
    internal suspend fun rawGet(path: String, vararg query: Pair<String, String>): String = call { request(rest(path, *query)) }
    internal suspend fun rawPost(path: String, body: String, vararg query: Pair<String, String>): String = call { request(rest(path, *query), body, returning = true) }
    internal suspend fun rawUpsert(path: String, body: String, vararg query: Pair<String, String>): String = call { request(rest(path, *query), body, upsert = true) }
    internal suspend fun rawPatch(path: String, body: String, vararg query: Pair<String, String>): String = call { request(rest(path, *query), body, patch = true, returning = true) }
    internal suspend fun rawDelete(path: String, vararg query: Pair<String, String>): String = call { request(rest(path, *query), delete = true) }
    internal suspend fun rawRpc(name: String, body: String = "{}"): String = call { request("$base/rest/v1/rpc/$name", body) }

    companion object {
        const val MAX_UPLOAD_BYTES = 25 * 1024 * 1024
        const val REDIRECT = "app.orin://auth-callback"
    }
}
