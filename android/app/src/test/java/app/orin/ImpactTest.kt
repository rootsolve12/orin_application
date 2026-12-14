package app.orin

import app.orin.data.EventSummary
import app.orin.data.impactReport
import app.orin.data.impactText
import app.orin.ui.isLive
import app.orin.ui.timeLeft
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.OffsetDateTime

class ImpactTest {
    @Test
    fun reportUsesRealCountsAndLeavesOutWhatItCannotWorkOut() {
        val free = impactReport(signUps = 40, approved = 30, checkedIn = 24, lastRoundEntries = 12, certificates = 12, paidCount = 0, fee = null)
        assertEquals("75%", free.first { it.label == "Approval rate" }.value)
        assertEquals("24 of 30 (80%)", free.first { it.label == "Attendance" }.value)
        assertTrue(free.none { it.label == "Fees collected" })
        val paid = impactReport(40, 30, 24, null, 0, 10, 199.0)
        assertEquals("₹1990 from 10 paid", paid.first { it.label == "Fees collected" }.value)
        assertTrue(paid.none { it.label == "Reached the last round" })
    }

    @Test
    fun nobodyApprovedIsNotAMadeUpPercentage() {
        val r = impactReport(0, 0, 0, null, 0, 0, null)
        assertEquals("n/a", r.first { it.label == "Approval rate" }.value)
        assertTrue(impactText("Demo", r).startsWith("Demo — impact report"))
    }

    private fun ev(status: String, start: String?, end: String?) = EventSummary(id = "e", title = "T", status = status, startsAt = start, endsAt = end)

    @Test
    fun liveMeansRunningNowNotJustPublished() {
        val now = OffsetDateTime.parse("2026-12-15T10:00:00Z")
        assertTrue(isLive(ev("published", "2026-12-15T09:00:00Z", "2026-12-15T12:00:00Z"), now))
        assertFalse(isLive(ev("published", "2026-12-16T09:00:00Z", "2026-12-16T12:00:00Z"), now))
        assertFalse(isLive(ev("published", "2026-12-14T09:00:00Z", "2026-12-14T12:00:00Z"), now))
        assertTrue(isLive(ev("in_progress", null, null), now))
        assertFalse(isLive(ev("in_progress", null, "2026-12-15T09:00:00Z"), now))
    }

    @Test
    fun timeLeftIsInPlainWords() {
        val now = OffsetDateTime.parse("2026-12-15T10:00:00Z")
        assertEquals("45 min left", timeLeft(ev("in_progress", null, "2026-12-15T10:45:00Z"), now))
        assertEquals("3 h left", timeLeft(ev("in_progress", null, "2026-12-15T13:00:00Z"), now))
        assertEquals("2 days left", timeLeft(ev("in_progress", null, "2026-12-17T10:00:00Z"), now))
        assertNull(timeLeft(ev("in_progress", null, "2026-12-15T09:00:00Z"), now))
    }
}
