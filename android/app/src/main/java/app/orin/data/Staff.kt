package app.orin.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.serializer

@Serializable private data class EventLink(@SerialName("event_id") val eventId: String)

@Serializable
private data class RegRaw(
    val id: String,
    @SerialName("event_id") val eventId: String = "",
    @SerialName("user_id") val userId: String,
    @SerialName("team_id") val teamId: String? = null,
    val status: String,
    @SerialName("checked_in_at") val checkedInAt: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable private data class Person(val id: String, @SerialName("full_name") val fullName: String? = null, val headline: String? = null)
@Serializable private data class TeamLite(val id: String, val name: String)

data class OrgReg(val id: String, val userId: String, val teamId: String?, val name: String, val headline: String?, val team: String?, val status: String, val checkedInAt: String?, val createdAt: String?)

@Serializable private data class OrganizerRaw(@SerialName("user_id") val userId: String, @SerialName("is_owner") val isOwner: Boolean = false)
data class OrgPerson(val userId: String, val name: String, val note: String?)

@Serializable private data class JudgeRaw(@SerialName("user_id") val userId: String, val status: String = "invited")

@Serializable private data class SubRaw(val id: String, @SerialName("registration_id") val registrationId: String, val content: String? = null, @SerialName("submitted_at") val submittedAt: String? = null)
@Serializable private data class ScoreRaw(@SerialName("submission_id") val submissionId: String, val total: Double = 0.0)
@Serializable private data class OutcomeRaw(@SerialName("registration_id") val registrationId: String, val outcome: String)

data class RoundEntry(val registrationId: String, val name: String, val content: String?, val score: Double?, val outcome: String)

@Serializable
data class CertRow(
    val id: String,
    @SerialName("user_id") val userId: String,
    val kind: String,
    val title: String,
    @SerialName("verification_code") val code: String = "",
    @SerialName("issued_at") val issuedAt: String? = null,
)

data class OrgCert(val cert: CertRow, val name: String)


@Serializable
data class QuizQ(
    val id: String = "",
    @SerialName("round_id") val roundId: String = "",
    val position: Int = 0,
    val prompt: String,
    val options: List<String> = emptyList(),
    @SerialName("correct_index") val correctIndex: Int = 0,
    val marks: Int = 1,
)

@Serializable private data class IdRow(val id: String)
@Serializable private data class RoundRef(@SerialName("round_id") val roundId: String)
@Serializable private data class CollegeOnly(@SerialName("college_id") val collegeId: String? = null)

private const val EVENT_FULL = "id,title,summary,category,mode,venue,starts_at,ends_at,status,team_min,team_max,capacity,registration_closes_at,about_text,fee_amount,fee_currency,banner_url,theme_tracks,details,gallery,contacts,rewards,about_host,skills,created_by,college_id"

/** Organizer-side reads and writes. The database decides who may do what; these only carry the calls. */
class StaffApi(private val api: OrinApi) {
    private val j get() = api.codec
    private inline fun <reified T> parse(text: String): List<T> = j.decodeFromString(ListSerializer(serializer<T>()), text)
    private fun inList(ids: Collection<String>) = "in.(${ids.joinToString(",")})"

    suspend fun uploadEventImage(eventId: String, bytes: ByteArray): String = api.uploadEventImage(eventId, bytes)

    // ---- Events I run ----
    suspend fun organized(): List<EventSummary> {
        val uid = api.userId ?: return emptyList()
        val ids = parse<EventLink>(api.rawGet("event_organizers", "select" to "event_id", "user_id" to "eq.$uid")).map { it.eventId }
        if (ids.isEmpty()) return emptyList()
        return parse(api.rawGet("events", "select" to EVENT_FULL, "id" to inList(ids), "order" to "updated_at.desc"))
    }

    suspend fun rounds(eventId: String): List<RoundSummary> = api.rounds(eventId)

    suspend fun organizedEvent(id: String): EventSummary? = parse<EventSummary>(api.rawGet("events", "select" to EVENT_FULL, "id" to "eq.$id")).firstOrNull()

    suspend fun regCounts(eventIds: List<String>): Map<String, Map<String, Int>> {
        if (eventIds.isEmpty()) return emptyMap()
        val rows = parse<RegRaw>(api.rawGet("registrations", "select" to "id,event_id,user_id,status", "event_id" to inList(eventIds)))
        return rows.groupBy { it.eventId }.mapValues { (_, v) -> v.groupingBy { it.status }.eachCount() }
    }

    suspend fun transition(eventId: String, to: String, note: String? = null) {
        api.rawRpc("transition_event_status", buildJsonObject { put("p_event", eventId); put("p_to", to); if (note != null) put("p_note", note) }.toString())
    }

    suspend fun duplicate(eventId: String): String = api.rawRpc("duplicate_event", buildJsonObject { put("p_event", eventId) }.toString()).trim('"')

    /** Creates a draft at the organizer's own college, or updates the event when [id] is given. */
    suspend fun saveEvent(id: String?, patch: JsonObject): String {
        if (id != null) {
            api.rawPatch("events", patch.toString(), "id" to "eq.$id")
            return id
        }
        val uid = api.userId ?: throw ApiException("Sign in first.")
        val college = parse<CollegeOnly>(api.rawGet("profiles", "select" to "college_id", "id" to "eq.$uid")).firstOrNull()?.collegeId
            ?: throw ApiException("Your account isn’t linked to a college yet, so it can’t host events.")
        val body = JsonObject(patch + ("college_id" to JsonPrimitive(college)))
        return parse<IdRow>(api.rawPost("events", body.toString())).first().id
    }

    suspend fun saveRounds(eventId: String, rounds: JsonArray) {
        api.rawRpc("save_rounds", buildJsonObject { put("p_event", eventId); put("p_rounds", rounds) }.toString())
    }

    // ---- Sign-ups ----
    suspend fun registrations(eventId: String): List<OrgReg> {
        val regs = parse<RegRaw>(api.rawGet("registrations", "select" to "id,event_id,user_id,team_id,status,checked_in_at,created_at", "event_id" to "eq.$eventId", "order" to "created_at"))
        if (regs.isEmpty()) return emptyList()
        val people = parse<Person>(api.rawGet("profiles", "select" to "id,full_name,headline", "id" to inList(regs.map { it.userId }.distinct()))).associateBy { it.id }
        val teamIds = regs.mapNotNull { it.teamId }.distinct()
        val teams = if (teamIds.isEmpty()) emptyMap() else parse<TeamLite>(api.rawGet("teams", "select" to "id,name", "id" to inList(teamIds))).associate { it.id to it.name }
        return regs.map { r -> OrgReg(r.id, r.userId, r.teamId, people[r.userId]?.fullName?.ifBlank { null } ?: "Unnamed", people[r.userId]?.headline, r.teamId?.let { teams[it] }, r.status, r.checkedInAt, r.createdAt) }
    }

    suspend fun setRegStatus(ids: List<String>, status: String) {
        if (ids.isEmpty()) return
        api.rawPatch("registrations", buildJsonObject { put("status", status) }.toString(), "id" to inList(ids))
    }

    // ---- Co-organizers, judges ----
    suspend fun coOrganizers(eventId: String): List<OrgPerson> {
        val rows = parse<OrganizerRaw>(api.rawGet("event_organizers", "select" to "user_id,is_owner", "event_id" to "eq.$eventId"))
        if (rows.isEmpty()) return emptyList()
        val names = parse<Person>(api.rawGet("profiles", "select" to "id,full_name", "id" to inList(rows.map { it.userId }))).associate { it.id to it.fullName }
        return rows.map { OrgPerson(it.userId, names[it.userId]?.ifBlank { null } ?: "Organizer", if (it.isOwner) "Owner" else "Co-organizer") }
    }

    suspend fun addCoOrganizer(eventId: String, email: String) {
        api.rawRpc("add_co_organizer", buildJsonObject { put("p_event", eventId); put("p_email", email.trim()) }.toString())
    }

    suspend fun removeCoOrganizer(eventId: String, userId: String) {
        api.rawDelete("event_organizers", "event_id" to "eq.$eventId", "user_id" to "eq.$userId")
    }

    suspend fun judges(eventId: String): List<OrgPerson> {
        val rows = parse<JudgeRaw>(api.rawGet("event_judges", "select" to "user_id,status", "event_id" to "eq.$eventId"))
        if (rows.isEmpty()) return emptyList()
        val names = parse<Person>(api.rawGet("profiles", "select" to "id,full_name", "id" to inList(rows.map { it.userId }))).associate { it.id to it.fullName }
        return rows.map { OrgPerson(it.userId, names[it.userId]?.ifBlank { null } ?: "Evaluator", it.status.replaceFirstChar { c -> c.uppercase() }) }
    }

    suspend fun inviteJudge(eventId: String, email: String) {
        api.rawRpc("invite_judge", buildJsonObject { put("p_event", eventId); put("p_email", email.trim()) }.toString())
    }

    suspend fun removeJudge(eventId: String, userId: String) {
        api.rawDelete("event_judges", "event_id" to "eq.$eventId", "user_id" to "eq.$userId")
    }

    // ---- News ----
    suspend fun announce(eventId: String, title: String, body: String, urgent: Boolean): Int {
        val text = api.rawRpc("broadcast_announcement", buildJsonObject { put("p_event", eventId); put("p_title", title.trim()); put("p_body", body.trim()); put("p_urgent", urgent) }.toString())
        return text.trim().toIntOrNull() ?: 0
    }

    suspend fun deleteAnnouncement(id: String) {
        api.rawDelete("announcements", "id" to "eq.$id")
    }

    // ---- Rounds and shortlisting ----
    suspend fun roundEntries(roundId: String): List<RoundEntry> {
        val subs = parse<SubRaw>(api.rawGet("submissions", "select" to "id,registration_id,content,submitted_at", "round_id" to "eq.$roundId"))
        val outcomes = parse<OutcomeRaw>(api.rawGet("round_outcomes", "select" to "registration_id,outcome", "round_id" to "eq.$roundId")).associate { it.registrationId to it.outcome }
        if (subs.isEmpty()) return emptyList()
        val scores = parse<ScoreRaw>(api.rawGet("scores", "select" to "submission_id,total", "submission_id" to inList(subs.map { it.id }))).groupBy { it.submissionId }
        val regs = parse<RegRaw>(api.rawGet("registrations", "select" to "id,user_id,status", "id" to inList(subs.map { it.registrationId }))).associateBy { it.id }
        val people = parse<Person>(api.rawGet("profiles", "select" to "id,full_name", "id" to inList(regs.values.map { it.userId }.distinct()))).associateBy { it.id }
        return subs.map { s ->
            val name = regs[s.registrationId]?.userId?.let { people[it]?.fullName } ?: "Participant"
            val total = scores[s.id]?.map { it.total }?.average()?.takeIf { !it.isNaN() }
            RoundEntry(s.registrationId, name.ifBlank { "Participant" }, s.content, total, outcomes[s.registrationId] ?: "pending")
        }.sortedByDescending { it.score ?: -1.0 }
    }

    suspend fun setOutcomes(roundId: String, advanced: List<String>, eliminated: List<String>) {
        api.rawRpc("set_round_outcomes", buildJsonObject {
            put("p_round", roundId)
            put("p_advanced", JsonArray(advanced.map { JsonPrimitive(it) }))
            put("p_eliminated", JsonArray(eliminated.map { JsonPrimitive(it) }))
        }.toString())
    }

    suspend fun submissionCounts(roundIds: List<String>): Map<String, Int> {
        if (roundIds.isEmpty()) return emptyMap()
        return parse<RoundRef>(api.rawGet("submissions", "select" to "round_id", "round_id" to inList(roundIds))).groupingBy { it.roundId }.eachCount()
    }

    // ---- Quiz questions ----
    suspend fun quizQuestions(roundId: String): List<QuizQ> = parse(api.rawGet("quiz_questions", "select" to "id,round_id,position,prompt,options,correct_index,marks", "round_id" to "eq.$roundId", "order" to "position"))

    suspend fun addQuizQuestion(roundId: String, position: Int, prompt: String, options: List<String>, correct: Int, marks: Int) {
        api.rawPost("quiz_questions", buildJsonObject {
            put("round_id", roundId); put("position", position); put("prompt", prompt.trim())
            put("options", JsonArray(options.map { JsonPrimitive(it.trim()) })); put("correct_index", correct); put("marks", marks)
        }.toString())
    }

    suspend fun deleteQuizQuestion(id: String) {
        api.rawDelete("quiz_questions", "id" to "eq.$id")
    }

    // ---- Certificates ----
    suspend fun certificates(eventId: String): List<OrgCert> {
        val rows = parse<CertRow>(api.rawGet("certificates", "select" to "id,user_id,kind,title,verification_code,issued_at", "event_id" to "eq.$eventId", "order" to "issued_at.desc"))
        if (rows.isEmpty()) return emptyList()
        val people = parse<Person>(api.rawGet("profiles", "select" to "id,full_name", "id" to inList(rows.map { it.userId }.distinct()))).associateBy { it.id }
        return rows.map { OrgCert(it, people[it.userId]?.fullName?.ifBlank { null } ?: "Participant") }
    }

    suspend fun issue(eventId: String, items: List<Triple<String, String, String>>) {
        val uid = api.userId ?: throw ApiException("Sign in first.")
        val body = JsonArray(items.map { (user, kind, title) ->
            buildJsonObject { put("event_id", eventId); put("user_id", user); put("kind", kind); put("title", title); put("issued_by", uid) }
        })
        api.rawUpsert("certificates", body.toString(), "on_conflict" to "event_id,user_id,kind")
    }

    suspend fun revoke(certificateId: String, reason: String) {
        api.rawRpc("revoke_certificate", buildJsonObject { put("p_certificate", certificateId); put("p_reason", reason.trim()) }.toString())
    }

    fun obj(vararg pairs: Pair<String, JsonElement>): JsonObject = JsonObject(mapOf(*pairs))

    // ---- Generic reads and writes for the college and platform screens ----
    private fun args(vararg a: Pair<String, Any?>): String = buildJsonObject {
        a.forEach { (k, v) -> when (v) { null -> put(k, JsonNull); is Boolean -> put(k, v); is Number -> put(k, v); is List<*> -> put(k, JsonArray(v.map { JsonPrimitive(it.toString()) })); else -> put(k, v.toString()) } }
    }.toString()

    suspend fun rows(path: String, vararg q: Pair<String, String>): List<JsonObject> = j.decodeFromString(ListSerializer(JsonObject.serializer()), api.rawGet(path, *q))

    suspend fun rpcRows(name: String, vararg a: Pair<String, Any?>): List<JsonObject> =
        when (val el = j.parseToJsonElement(api.rawRpc(name, args(*a)))) {
            is JsonArray -> el.mapNotNull { it as? JsonObject }
            is JsonObject -> listOf(el)
            else -> emptyList()
        }

    suspend fun rpc(name: String, vararg a: Pair<String, Any?>) { api.rawRpc(name, args(*a)) }
    suspend fun insert(path: String, vararg a: Pair<String, Any?>) { api.rawPost(path, args(*a)) }
    suspend fun update(path: String, patch: Array<Pair<String, Any?>>, vararg q: Pair<String, String>) { api.rawPatch(path, args(*patch), *q) }
    suspend fun upsert(path: String, conflict: String, vararg a: Pair<String, Any?>) { api.rawUpsert(path, args(*a), "on_conflict" to conflict) }
    suspend fun delete(path: String, vararg q: Pair<String, String>) { api.rawDelete(path, *q) }
    suspend fun myCollegeId(): String? {
        val uid = api.userId ?: return null
        return parse<CollegeOnly>(api.rawGet("profiles", "select" to "college_id", "id" to "eq.$uid")).firstOrNull()?.collegeId
    }

}
