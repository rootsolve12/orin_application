package com.orin.mobile

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ScheduleTest {
    private val zone = ZoneId.of("America/Los_Angeles")

    @Test
    fun keepsDateOnlyEntriesOnTheirPublishedDayAndIgnoresUndatedEvents() {
        val event = Event("saved", "Hackathon", "", "Published", date = "2027-02-01")
        val undated = event.copy(id = "undated", date = "")
        val unrelated = event.copy(id = "unrelated")
        val entries = scheduleEntries(listOf(event, undated, unrelated), emptySet(), setOf("saved", "undated"), zone)
        assertEquals(listOf("saved"), entries.map { it.event.id })
        assertEquals(LocalDate.of(2027, 2, 1), entries.single().date)
        assertNull(entries.single().timeMs)
    }

    @Test
    fun showsActualRoundDeadlinesWithoutDuplicatingSubmissionOrRegistrationDates() {
        val event = Event(
            id = "joined",
            title = "Hackathon",
            description = "",
            status = "In Progress",
            date = "2027-02-02",
            startTime = "09:00",
            registrationDeadline = "2027-01-31",
            submissionDeadline = "2027-02-02",
            rounds = listOf(
                EventRound(name = "Prototype", type = "Submission", deadline = "2027-02-03T02:00:00Z"),
            ),
        )
        val entries = scheduleEntries(listOf(event), setOf("joined"), setOf("joined"), zone)
        assertEquals(listOf("Event date", "Prototype deadline"), entries.map { it.label })
        assertEquals(LocalDate.of(2027, 2, 2), entries.last().date)
        assertEquals(Instant.parse("2027-02-02T17:00:00Z").toEpochMilli(), entries.first().timeMs)
    }
}
