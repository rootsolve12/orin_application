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
        assertFalse(rounds[0].submissionRequired)

        assertEquals("Prototype Sprint", rounds[1].name)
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
        assertTrue(event.isSubmissionOpen)
    }

    @Test
    fun demoStoreSupportsBookmarkRegistrationAndOrganizerDecisions() {
        AndroidDemoStore.reset()
        AndroidDemoStore.start("participant")

        val initial = AndroidDemoStore.state.value
        assertEquals("participant", initial.activeRole)
        assertTrue(initial.events.isNotEmpty())

        AndroidDemoStore.toggleBookmark("evt-algo-sprint")
        assertTrue("evt-algo-sprint" in AndroidDemoStore.state.value.savedEventIds)

        AndroidDemoStore.registerStudent("evt-design-assembly", "Aarav Sharma", "IIT Madras")
        val reg = AndroidDemoStore.state.value.registrations.find {
            it.eventId == "evt-design-assembly" && it.uid == "demo-student-1"
        }
        assertEquals("Pending", reg?.status)

        AndroidDemoStore.updateRegistrationDecision("evt-design-assembly", "demo-student-1", "Approved")
        val updated = AndroidDemoStore.state.value.registrations.find {
            it.eventId == "evt-design-assembly" && it.uid == "demo-student-1"
        }
        assertEquals("Approved", updated?.status)

        AndroidDemoStore.submitEvaluation("assign-1", listOf(9, 8, 9, 8, 9, 8), "Strong prototype.", shortlisted = true)
        val evaluated = AndroidDemoStore.state.value.evaluationAssignments.first { it.id == "assign-1" }
        assertEquals("Shortlisted", evaluated.status)
        assertEquals(51, evaluated.totalScore)

        val issued = AndroidDemoStore.issueDemoCredentials("evt-design-assembly")
        assertEquals(1, issued)
        AndroidDemoStore.publishDemoResults("evt-design-assembly")
        assertTrue("evt-design-assembly" in AndroidDemoStore.state.value.resultsPublishedEvents)
        AndroidDemoStore.exit()
    }
}
