package app.orin.data

private val SMALL_WORDS = setOf("of", "and", "the", "for", "in", "at")

/** Words in any order, or the initials of the name ("SSE" finds "Saveetha School of Engineering"). Blank query keeps everything. */
fun filterColleges(colleges: List<CollegeRow>, query: String): List<CollegeRow> {
    val q = query.trim().lowercase()
    if (q.isEmpty()) return colleges
    val words = q.split(Regex("\\s+"))
    return colleges.filter { c ->
        val text = (c.name + " " + (c.city ?: "")).lowercase()
        val initials = c.name.split(Regex("[^A-Za-z]+")).filter { it.isNotEmpty() && it.lowercase() !in SMALL_WORDS }.joinToString("") { it.first().lowercase() }
        words.all { text.contains(it) } || (words.size == 1 && initials.startsWith(q))
    }
}
