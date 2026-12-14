package app.orin.data

/** "12:47" for under an hour, "1:02:03" for longer, and "0:00" once time has run out. */
fun formatClock(totalSeconds: Long): String {
    val s = totalSeconds.coerceAtLeast(0)
    val h = s / 3600
    val m = (s % 3600) / 60
    val sec = s % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, sec) else "%d:%02d".format(m, sec)
}

/** A link someone pastes into a submission: empty is fine, anything else must be a web address. Returns null when it is not. */
fun cleanLink(text: String): String? {
    val t = text.trim()
    return if (t.isEmpty() || Regex("^https?://[^\\s]+\\.[^\\s]+$").matches(t)) t else null
}

/** The round that is open right now: started, not yet ended. With overlapping rounds, the one ending first. */
fun activeRound(rounds: List<RoundSummary>, now: java.time.OffsetDateTime): RoundSummary? {
    fun at(iso: String?) = iso?.let { runCatching { java.time.OffsetDateTime.parse(it) }.getOrNull() }
    return rounds.filter { r ->
        val end = at(r.endsAt) ?: return@filter false
        val start = at(r.startsAt)
        end.isAfter(now) && (start == null || !start.isAfter(now))
    }.minByOrNull { at(it.endsAt)!!.toEpochSecond() }
}
