package app.orin.data

import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

/** What the phone keeps so an entry pass still opens with no internet: just the registration and the event name. */
@Serializable
data class CachedPass(val registrationId: String, val title: String, val startsAt: String? = null)

private val cacheJson = Json { ignoreUnknownKeys = true }

fun encodePasses(list: List<CachedPass>): String = cacheJson.encodeToString(ListSerializer(CachedPass.serializer()), list)

/** A cache that cannot be read is treated as empty, never as an error. */
fun decodePasses(text: String?): List<CachedPass> =
    if (text.isNullOrBlank()) emptyList() else runCatching { cacheJson.decodeFromString(ListSerializer(CachedPass.serializer()), text) }.getOrDefault(emptyList())

/** Only approved registrations get a pass, soonest event first. */
fun passesFrom(regs: List<MyRegistration>): List<CachedPass> =
    regs.filter { it.status == "approved" }
        .map { CachedPass(it.id, it.events?.title ?: "Event", it.events?.startsAt) }
        .sortedBy { it.startsAt ?: "9999" }
