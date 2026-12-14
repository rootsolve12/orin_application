package app.orin

import app.orin.data.CompareEvent
import app.orin.data.JourneyBucket
import app.orin.data.JourneyEvent
import app.orin.data.RewardItem
import app.orin.data.compareRows
import app.orin.data.journeyBucket
import app.orin.data.scheduleClash
import app.orin.data.teamSizeLabel
import java.time.OffsetDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class JourneyTest {
    private val now = OffsetDateTime.parse("2026-06-10T12:00:00Z")

    private fun ev(start: String?, end: String?, status: String = "published") = JourneyEvent("E", start, end, status)

    @Test fun withdrawnAndRejectedAreCancelled() {
        assertEquals(JourneyBucket.Cancelled, journeyBucket("withdrawn", ev("2026-07-01T10:00:00Z", null), now))
        assertEquals(JourneyBucket.Cancelled, journeyBucket("rejected", ev("2026-07-01T10:00:00Z", null), now))
    }

    @Test fun datesPlaceTheRegistration() {
        assertEquals(JourneyBucket.Upcoming, journeyBucket("approved", ev("2026-07-01T10:00:00Z", "2026-07-02T10:00:00Z"), now))
        assertEquals(JourneyBucket.Active, journeyBucket("approved", ev("2026-06-09T10:00:00Z", "2026-06-12T10:00:00Z"), now))
        assertEquals(JourneyBucket.Completed, journeyBucket("approved", ev("2026-06-01T10:00:00Z", "2026-06-02T10:00:00Z"), now))
        assertEquals(JourneyBucket.Completed, journeyBucket("approved", ev("2026-07-01T10:00:00Z", null, "completed"), now))
    }

    @Test fun teamSizeReadsNaturally() {
        assertEquals("Solo", teamSizeLabel(1, 1))
        assertEquals("Solo or up to 4", teamSizeLabel(1, 4))
        assertEquals("Teams of 3", teamSizeLabel(3, 3))
        assertEquals("2–5", teamSizeLabel(2, 5))
    }

    @Test fun compareMarksOnlyDifferingRows() {
        val a = CompareEvent("a", "A", teamMax = 4, capacity = 100, rewards = listOf(RewardItem("Cash", amount = "5000")))
        val b = CompareEvent("b", "B", teamMax = 4, capacity = null)
        val rows = compareRows(listOf(a, b)).associateBy { it.label }
        assertTrue(rows.getValue("Capacity").differs)
        assertEquals("None listed", rows.getValue("Rewards").values[1])
        assertEquals("Cash · 5000", rows.getValue("Rewards").values[0])
        assertEquals(false, rows.getValue("Team size").differs)
    }

    @Test fun clashFindsOverlapAndIgnoresSelf() {
        val x = CompareEvent("x", "X", startsAt = "2026-06-10T10:00:00Z", endsAt = "2026-06-10T14:00:00Z")
        val y = CompareEvent("y", "Y", startsAt = "2026-06-10T13:00:00Z", endsAt = "2026-06-10T16:00:00Z")
        val z = CompareEvent("z", "Z", startsAt = "2026-06-11T13:00:00Z", endsAt = "2026-06-11T16:00:00Z")
        assertNotNull(scheduleClash(x, listOf(y)))
        assertNull(scheduleClash(x, listOf(z)))
        assertNull(scheduleClash(x, listOf(x)))
    }
}
