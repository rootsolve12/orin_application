package app.orin

import app.orin.data.formatClock
import org.junit.Assert.assertEquals
import org.junit.Test

class ClockTest {
    @Test fun underAnHourShowsMinutesAndSeconds() = assertEquals("12:47", formatClock(767))

    @Test fun overAnHourShowsHours() = assertEquals("1:02:03", formatClock(3723))

    @Test fun timeRunningOutNeverGoesNegative() = assertEquals("0:00", formatClock(-5))

    @Test fun secondsArePadded() = assertEquals("0:09", formatClock(9))
}

class LinkTest {
    @Test fun emptyIsAllowed() = assertEquals("", app.orin.data.cleanLink("  "))

    @Test fun aWebAddressIsKept() = assertEquals("https://github.com/team/project", app.orin.data.cleanLink(" https://github.com/team/project "))

    @Test fun textThatIsNotAnAddressIsRefused() {
        assertEquals(null, app.orin.data.cleanLink("my repo"))
        assertEquals(null, app.orin.data.cleanLink("javascript:alert(1)"))
        assertEquals(null, app.orin.data.cleanLink("https://nodot"))
    }
}

class ActiveRoundTest {
    private fun round(id: String, start: String?, end: String?) = app.orin.data.RoundSummary(id = id, name = id, type = "submission", startsAt = start, endsAt = end)
    private val now = java.time.OffsetDateTime.parse("2026-12-15T10:00:00Z")

    @Test fun theOpenRoundIsTheOneRunningNow() {
        val rounds = listOf(
            round("ideas", "2026-12-13T09:00:00Z", "2026-12-14T09:00:00Z"),
            round("prototype", "2026-12-14T09:00:00Z", "2026-12-17T09:00:00Z"),
            round("final", "2026-12-18T09:00:00Z", "2026-12-19T09:00:00Z"),
        )
        assertEquals("prototype", app.orin.data.activeRound(rounds, now)?.id)
    }

    @Test fun noOpenRoundMeansNull() = assertEquals(null, app.orin.data.activeRound(listOf(round("done", "2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z")), now))

    @Test fun overlappingRoundsPickTheOneEndingFirst() {
        val rounds = listOf(round("b", null, "2026-12-16T00:00:00Z"), round("a", null, "2026-12-15T12:00:00Z"))
        assertEquals("a", app.orin.data.activeRound(rounds, now)?.id)
    }
}
