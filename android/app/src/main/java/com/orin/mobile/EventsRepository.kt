package com.orin.mobile

import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

data class Event(val id: String, val title: String, val description: String, val status: String, val phase: String = "", val authoredRounds: Boolean = false)

class EventsRepository(private val db: FirebaseFirestore) {
    fun observeEvents(uid: String, isOrganizer: Boolean): Flow<List<Event>> = callbackFlow {
        val collection = db.collection("events")
        val query = if (isOrganizer) collection.whereEqualTo("organizerId", uid)
        else collection.whereIn("status", listOf("Published", "Active"))
        val subscription = query.addSnapshotListener { snapshot, failure ->
            if (failure != null) {
                close(failure)
            } else {
                trySend(snapshot?.documents.orEmpty().map { doc ->
                    Event(
                        id = doc.id,
                        title = doc.getString("title") ?: "Untitled event",
                        description = doc.getString("description").orEmpty(),
                        status = doc.getString("status").orEmpty(),
                        authoredRounds = doc.getLong("roundSchemaVersion") == 1L,
                        phase = (doc.get("rounds") as? List<*>)
                            ?.getOrNull((doc.getLong("currentRoundIndex") ?: 0L).toInt()) as? String ?: "",
                    )
                })
            }
        }
        awaitClose { subscription.remove() }
    }
}
