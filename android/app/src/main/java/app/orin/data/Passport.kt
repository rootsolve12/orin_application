package app.orin.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class EventSkills(val title: String, val skills: List<String> = emptyList())

@Serializable
data class CertWithEvent(
    @SerialName("issued_at") val issuedAt: String,
    val events: EventSkills? = null,
)

@Serializable
data class ProfileSkills(val skills: List<String> = emptyList(), val headline: String? = null, @SerialName("full_name") val fullName: String = "")

data class PassportSkill(val skill: String, val level: String, val evidence: List<String>)

/** Same rule as the web: the level comes only from how many certified events exercised the skill. */
fun levelFor(count: Int): String = when {
    count == 0 -> "Claimed"
    count == 1 -> "Verified"
    count < 4 -> "Proficient"
    else -> "Advanced"
}

fun buildPassport(claimed: List<String>, certs: List<CertWithEvent>): List<PassportSkill> {
    fun key(s: String) = s.trim().lowercase()
    val names = linkedMapOf<String, String>()
    claimed.filter { it.isNotBlank() }.forEach { names.putIfAbsent(key(it), it.trim()) }
    certs.forEach { c -> c.events?.skills?.filter { it.isNotBlank() }?.forEach { names.putIfAbsent(key(it), it.trim()) } }
    return names.map { (k, skill) ->
        val evidence = certs.filter { c -> c.events?.skills?.any { key(it) == k } == true }
            .sortedByDescending { it.issuedAt }
            .mapNotNull { it.events?.title }
        PassportSkill(skill, levelFor(evidence.size), evidence)
    }.sortedWith(compareByDescending<PassportSkill> { it.evidence.size }.thenBy { it.skill })
}
