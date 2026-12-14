package app.orin

import app.orin.data.MentorRequestRow
import app.orin.data.countLastWeek
import app.orin.data.recentMentorAnswers
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Test

class RecapTest {
    private val now = Instant.parse("2026-12-12T12:00:00Z")

    @Test fun countsOnlyTheLastSevenDays() {
        val dates = listOf("2026-12-11T10:00:00+00:00", "2026-12-06T13:00:00+00:00", "2026-12-04T10:00:00+00:00", "2026-12-20T10:00:00+00:00")
        assertEquals(2, countLastWeek(dates, now))
    }

    @Test fun skipsMissingAndUnreadableValues() {
        assertEquals(0, countLastWeek(listOf(null, "not a date"), now))
    }

    @Test fun keepsMentorAnswersFromTheLastTwoWeeks() {
        fun req(id: String, answer: String?, at: String?) = MentorRequestRow(id, id, "m", "answered", answer, at)
        val r = recentMentorAnswers(listOf(req("old", "a", "2026-11-20T00:00:00+00:00"), req("new", "a", "2026-12-10T00:00:00+00:00"), req("none", null, null)), now)
        assertEquals(listOf("new"), r.map { it.id })
    }
}
