package com.orin.mobile

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OrinModelsAndDemoTest {
    @Test
    fun normalizesLegacyStringsAndStructuredRoundMaps() {
        val raw = listOf(
            "Registration",
            mapOf(
                "name" to "Prototype Sprint",
                "type" to "Submission",
                "submissionRequired" to true,
                "deadline" to "2027-02-01",
            ),
            mapOf("name" to "Demo Day", "type" to "Pitch"),
        )
        val rounds = normalizeRounds(raw)
        assertEquals(3, rounds.size)
        assertEquals("Registration", rounds[0].name)
        assertEquals("round-1", rounds[0].id)
        assertFalse(rounds[0].submissionRequired)

        assertEquals("Prototype Sprint", rounds[1].name)
        assertEquals("round-2", rounds[1].id)
        assertTrue(rounds[1].submissionRequired)
        assertEquals("2027-02-01", rounds[1].deadline)
        assertEquals("Submission", extractPhase(rounds, 1))

        assertEquals("Demo Day", extractPhase(rounds, 2))
        val event = Event(
            id = "evt-1",
            title = "Hackathon",
            description = "",
            status = "Published",
            currentRoundIndex = 1,
            rounds = rounds,
            phase = extractPhase(rounds, 1),
        )
        assertTrue(event.isSubmissionOpen(1_700_000_000_000L))
    }

    @Test
    fun eventDefaultsAndPermissionsRespectDeadlinesAndModes() {
        val closedEvent = Event(
            id = "evt-closed",
            title = "Past Summit",
            description = "Ended",
            status = "Published",
            registrationDeadline = "2020-01-01",
            maxCapacity = 10,
            registeredCount = 10,
            waitlistEnabled = false,
        )
        assertFalse(closedEvent.isRegistrationOpen())
        assertTrue(closedEvent.isFullWithoutWaitlist)
        assertEquals("Registration Closed", deriveDisplayStatus(closedEvent))

        val onlineRestricted = Event(
            id = "evt-campus",
            title = "Campus Fair",
            description = "Campus only",
            status = "Published",
            eligibility = "In-Campus (Restricted to Hosting College)",
        )
        assertTrue(onlineRestricted.isCampusRestricted)
        assertEquals("Free", onlineRestricted.feeLabel)
    }

    @Test
    fun webRoutesMapOrganizerEvaluatorAndVerifyTargets() {
        assertTrue(OrinWebRoutes.organizerEvent("evt123").endsWith("/organizer/events/evt123"))
        assertTrue(OrinWebRoutes.verifyCertificate("ORIN-123").endsWith("/verify/ORIN-123"))
        assertTrue(OrinWebRoutes.evaluatorStudio().endsWith("/evaluator"))
    }
}
