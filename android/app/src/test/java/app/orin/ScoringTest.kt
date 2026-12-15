package app.orin

import app.orin.data.QueueRow
import app.orin.data.RubricItem
import app.orin.data.isComplete
import app.orin.data.maxTotal
import app.orin.data.missingCount
import app.orin.data.parseScore
import app.orin.data.queueProgress
import app.orin.data.runningTotal
import app.orin.data.scoreText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScoringTest {
    private val rubric = listOf(RubricItem("Idea", 10.0), RubricItem("Build", 20.0))

    private fun row(status: String) = QueueRow("s", "r", "Round 1", "Entry", status)

    @Test fun maxTotalAddsEveryCriterion() = assertEquals(30.0, maxTotal(rubric), 0.001)

    @Test fun parseScoreAcceptsRange() {
        assertEquals(7.5, parseScore("7.5", 10.0)!!, 0.001)
        assertEquals(7.5, parseScore(" 7,5 ", 10.0)!!, 0.001)
        assertEquals(0.0, parseScore("0", 10.0)!!, 0.001)
    }

    @Test fun parseScoreRejectsBlankAndOutOfRange() {
        assertNull(parseScore("", 10.0))
        assertNull(parseScore("abc", 10.0))
        assertNull(parseScore("11", 10.0))
        assertNull(parseScore("-1", 10.0))
    }

    @Test fun runningTotalSkipsInvalid() {
        assertEquals(8.0, runningTotal(rubric, mapOf("Idea" to "8", "Build" to "99")), 0.001)
    }

    @Test fun completeNeedsEveryCriterion() {
        assertFalse(isComplete(rubric, mapOf("Idea" to "8")))
        assertTrue(isComplete(rubric, mapOf("Idea" to "8", "Build" to "20")))
        assertFalse(isComplete(emptyList(), emptyMap()))
        assertEquals(1, missingCount(rubric, mapOf("Idea" to "8")))
    }

    @Test fun queueProgressLeavesConflictsOut() {
        val p = queueProgress(listOf(row("done"), row("draft"), row("todo"), row("conflict")))
        assertEquals(1, p.done)
        assertEquals(3, p.total)
        assertEquals(1, p.drafts)
        assertEquals(1, p.conflicts)
        assertEquals(2, p.left)
    }

    @Test fun emptyQueueHasNoProgress() = assertEquals(0f, queueProgress(emptyList()).fraction, 0.001f)

    @Test fun scoreTextDropsTrailingZero() {
        assertEquals("8", scoreText(8.0))
        assertEquals("8.5", scoreText(8.5))
    }
}

class PassportLevelTest {
    @org.junit.Test fun stepsFollowLevels() {
        org.junit.Assert.assertEquals(0, app.orin.data.levelStep("Claimed"))
        org.junit.Assert.assertEquals(3, app.orin.data.levelStep("Advanced"))
    }

    @org.junit.Test fun hintsStopAtAdvanced() {
        org.junit.Assert.assertNotNull(app.orin.data.nextLevelHint(0))
        org.junit.Assert.assertNotNull(app.orin.data.nextLevelHint(3))
        org.junit.Assert.assertNull(app.orin.data.nextLevelHint(4))
    }
}
