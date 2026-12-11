package com.orin.mobile

import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import java.text.SimpleDateFormat
import java.util.Locale
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

private fun formatAnyDate(raw: Any?): String = when (raw) {
    is String -> raw.take(16)
    is Timestamp -> SimpleDateFormat("yyyy-MM-dd", Locale.US).format(raw.toDate())
    else -> ""
}

fun DocumentSnapshot.safeLong(field: String, default: Long? = null): Long? = when (val v = get(field)) {
    is Number -> v.toLong()
    is String -> v.trim().toLongOrNull() ?: v.trim().toDoubleOrNull()?.toLong() ?: default
    else -> default
}

fun DocumentSnapshot.safeBool(field: String, default: Boolean = false): Boolean = when (val v = get(field)) {
    is Boolean -> v
    is String -> v.equals("true", ignoreCase = true)
    is Number -> v.toLong() != 0L
    else -> default
}

fun DocumentSnapshot.safeStr(field: String, default: String = ""): String = when (val v = get(field)) {
    is String -> v
    is Number, is Boolean -> v.toString()
    else -> default
}

private fun extractMillis(raw: Any?): Long = when (raw) {
    is Timestamp -> raw.toDate().time
    is String -> parseDateMillis(raw) ?: 0L
    else -> 0L
}

fun DocumentSnapshot.toOrinEvent(subcollectionRounds: List<Map<String, Any?>> = emptyList()): Event {
    val rawRounds = get("rounds") as? List<*>
    val rounds = normalizeRounds(rawRounds, subcollectionRounds)
    val roundIdx = (safeLong("currentRoundIndex", 0L) ?: 0L).toInt()
    val tags = when (val rawTags = get("tags")) {
        is List<*> -> rawTags.filterIsInstance<String>().map { it.trim() }.filter { it.isNotEmpty() }
        is String -> rawTags.split(',').map { it.trim() }.filter { it.isNotEmpty() }
        else -> emptyList()
    }
    val theme = get("themeAndTracks") as? Map<*, *>
    val tracks = ((theme?.get("tracks") ?: get("tracks")) as? List<*>)?.mapNotNull { entry ->
        val m = entry as? Map<*, *> ?: return@mapNotNull null
        val t = (m["name"] ?: m["title"])?.toString()?.trim().orEmpty()
        val d = m["description"]?.toString()?.trim().orEmpty()
        if (t.isBlank() && d.isBlank()) null else EventTrack(t.ifBlank { "Track" }, d)
    }.orEmpty()
    val contacts = (get("contacts") as? List<*>)?.mapNotNull { entry ->
        val m = entry as? Map<*, *> ?: return@mapNotNull null
        val n = m["name"]?.toString()?.trim().orEmpty()
        val r = m["role"]?.toString()?.trim().orEmpty()
        val e = m["email"]?.toString()?.trim().orEmpty()
        val p = m["phone"]?.toString()?.trim().orEmpty()
        if (n.isBlank() && e.isBlank() && p.isBlank()) null else EventContact(n, r, e, p)
    }.orEmpty()
    val faqs = (get("faqs") as? List<*>)?.mapNotNull { entry ->
        val m = entry as? Map<*, *> ?: return@mapNotNull null
        val q = (m["q"] ?: m["question"])?.toString()?.trim().orEmpty()
        val a = (m["a"] ?: m["answer"])?.toString()?.trim().orEmpty()
        if (q.isBlank() && a.isBlank()) null else EventFaq(q, a)
    }.orEmpty()
    val resources = (get("resources") as? List<*>)?.mapNotNull { entry ->
        val m = entry as? Map<*, *> ?: return@mapNotNull null
        val t = m["title"]?.toString()?.trim().orEmpty()
        val u = m["url"]?.toString()?.trim().orEmpty()
        if (t.isBlank() || !u.startsWith("https://")) null else EventResource(t, u)
    }.orEmpty()
    val feeType = safeStr("registrationFeeType")
    val feeAmt = get("registrationFeeAmount")?.toString().orEmpty()
    val feeLabel = when {
        feeType.equals("Paid", ignoreCase = true) && feeAmt.isNotBlank() && feeAmt != "0" -> "₹$feeAmt"
        feeType.isNotBlank() -> feeType
        else -> "Free"
    }
    val rewardsSummary = when (val rawRewards = get("rewards")) {
        is List<*> -> rawRewards.mapNotNull { item ->
            val map = item as? Map<*, *> ?: return@mapNotNull null
            val pos = map["position"]?.toString().orEmpty()
            val prize = map["prize"]?.toString().orEmpty()
            listOf(pos, prize).filter { it.isNotBlank() }.joinToString(": ")
        }.joinToString(" · ")
        is String -> rawRewards
        else -> ""
    }
    return Event(
        id = id,
        title = safeStr("title").trim().ifEmpty { "Untitled event" },
        description = safeStr("aboutText", safeStr("description")),
        status = safeStr("status").ifEmpty { "Published" },
        category = safeStr("category"),
        mode = safeStr("mode"),
        location = safeStr("location"),
        hallDetails = safeStr("hallDetails"),
        date = formatAnyDate(get("date")),
        startTime = safeStr("startTime"),
        endDate = formatAnyDate(get("endDate")),
        endTime = safeStr("endTime"),
        registrationDeadline = formatAnyDate(get("registrationDeadline")),
        submissionDeadline = formatAnyDate(get("submissionDeadline")),
        difficulty = safeStr("difficulty"),
        eligibility = safeStr("eligibility"),
        organizerId = safeStr("organizerId"),
        organizerName = safeStr("organizerName"),
        hostingCollege = safeStr("hostingCollege").ifEmpty { safeStr("institutionScope") },
        hostDepartment = safeStr("hostDepartment"),
        aboutHost = safeStr("aboutHost"),
        feeLabel = feeLabel,
        waitlistEnabled = safeBool("waitlistEnabled"),
        isTeamEvent = safeBool("isTeamEvent"),
        minTeamSize = safeLong("minTeamSize", 1L) ?: 1L,
        maxTeamSize = safeLong("maxTeamSize", 4L) ?: 4L,
        maxCapacity = safeLong("maxCapacity", 0L) ?: 0L,
        registeredCount = safeLong("registeredCount", 0L) ?: 0L,
        currentRoundIndex = roundIdx,
        rounds = rounds,
        tags = tags,
        tracks = tracks,
        contacts = contacts,
        faqs = faqs,
        resources = resources,
        detailsText = safeStr("details").ifEmpty { safeStr("rules") },
        assessmentGuidelines = safeStr("assessmentGuidelines"),
        rewardsSummary = rewardsSummary,
        phase = extractPhase(rounds, roundIdx),
        viewsCount = safeLong("viewCount") ?: safeLong("viewsCount", 0L) ?: 0L,
        resultsPublished = get("resultsPublishedAt") != null,
        createdAtMs = extractMillis(get("createdAt")),
    )
}

class EventsRepository(private val db: FirebaseFirestore) {
    fun observeEvents(uid: String, isOrganizer: Boolean): Flow<List<Event>> = callbackFlow {
        val collection = db.collection("events")
        if (!isOrganizer) {
            val query = collection.whereIn("status", listOf("Active", "Published", "Registration Closed", "In Progress", "Completed"))
            val subscription = query.addSnapshotListener { snapshot, failure ->
                if (failure != null) {
                    close(failure)
                } else {
                    val mapped = snapshot?.documents.orEmpty().mapNotNull { doc ->
                        runCatching { doc.toOrinEvent() }.getOrNull()
                    }.sortedByDescending { it.createdAtMs }
                    trySend(mapped)
                }
            }
            awaitClose { subscription.remove() }
        } else {
            var primaryDocs = emptyList<DocumentSnapshot>()
            var coDocs = emptyList<DocumentSnapshot>()
            fun emitMerged() {
                val merged = LinkedHashMap<String, Event>()
                primaryDocs.forEach { doc -> runCatching { doc.toOrinEvent() }.getOrNull()?.let { merged[doc.id] = it } }
                coDocs.forEach { doc -> if (!merged.containsKey(doc.id)) runCatching { doc.toOrinEvent() }.getOrNull()?.let { merged[doc.id] = it } }
                trySend(merged.values.sortedByDescending { it.createdAtMs })
            }
            val sub1: ListenerRegistration = collection.whereEqualTo("organizerId", uid)
                .addSnapshotListener { snap, err ->
                    if (err != null) close(err)
                    else {
                        primaryDocs = snap?.documents.orEmpty()
                        emitMerged()
                    }
                }
            val sub2: ListenerRegistration = collection.whereArrayContains("coOrganizerIds", uid)
                .addSnapshotListener { snap, err ->
                    if (err == null && snap != null) {
                        coDocs = snap.documents
                        emitMerged()
                    }
                }
            awaitClose { sub1.remove(); sub2.remove() }
        }
    }

    suspend fun fetchEventRounds(eventId: String): List<Map<String, Any?>> =
        runCatching {
            val snap = db.collection("events").document(eventId).collection("rounds").orderBy("order").get().await()
            snap.documents.map { doc -> doc.data.orEmpty() + ("id" to doc.id) }
        }.getOrDefault(emptyList())
}
