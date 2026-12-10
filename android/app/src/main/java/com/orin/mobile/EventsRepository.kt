package com.orin.mobile

import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

class EventsRepository(private val db: FirebaseFirestore) {
    fun observeEvents(uid: String, isOrganizer: Boolean): Flow<List<Event>> = callbackFlow {
        val collection = db.collection("events")
        val query = if (isOrganizer) collection.whereEqualTo("organizerId", uid)
        else collection.whereIn("status", listOf("Published", "Active", "In Progress"))
        val subscription = query.addSnapshotListener { snapshot, failure ->
            if (failure != null) {
                close(failure)
            } else {
                trySend(snapshot?.documents.orEmpty().map { doc ->
                    val rawRounds = doc.get("rounds") as? List<*>
                    val rounds = normalizeRounds(rawRounds)
                    val roundIdx = (doc.getLong("currentRoundIndex") ?: 0L).toInt()
                    val tags = when (val rawTags = doc.get("tags")) {
                        is List<*> -> rawTags.filterIsInstance<String>()
                        is String -> rawTags.split(',').map { it.trim() }.filter { it.isNotEmpty() }
                        else -> emptyList()
                    }
                    Event(
                        id = doc.id,
                        title = doc.getString("title") ?: "Untitled event",
                        description = doc.getString("description").orEmpty(),
                        status = doc.getString("status").orEmpty(),
                        category = doc.getString("category").orEmpty(),
                        mode = doc.getString("mode").orEmpty(),
                        location = doc.getString("location").orEmpty(),
                        date = doc.getString("date").orEmpty(),
                        registrationDeadline = doc.getString("registrationDeadline").orEmpty(),
                        isTeamEvent = doc.getBoolean("isTeamEvent") == true,
                        maxCapacity = doc.getLong("maxCapacity") ?: 0L,
                        registeredCount = doc.getLong("registeredCount") ?: 0L,
                        currentRoundIndex = roundIdx,
                        rounds = rounds,
                        tags = tags,
                        phase = extractPhase(rounds, roundIdx),
                    )
                })
            }
        }
        awaitClose { subscription.remove() }
    }
}
