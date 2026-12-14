package app.orin

import app.orin.data.CertWithEvent
import app.orin.data.EventSkills
import app.orin.data.buildPassport
import app.orin.data.levelFor
import org.junit.Assert.assertEquals
import org.junit.Test

class PassportTest {
    @Test fun levelsFollowCertifiedEventCount() {
        assertEquals("Claimed", levelFor(0))
        assertEquals("Verified", levelFor(1))
        assertEquals("Proficient", levelFor(3))
        assertEquals("Advanced", levelFor(4))
    }

    @Test fun claimedSkillStaysClaimedWithoutEvidence() {
        val p = buildPassport(listOf("Python"), emptyList())
        assertEquals("Claimed", p.single().level)
    }

    @Test fun evidenceMatchesCaseInsensitively() {
        val certs = listOf(CertWithEvent("2026-01-01", EventSkills("Hack", listOf("python"))))
        val p = buildPassport(listOf("Python"), certs).single()
        assertEquals("Verified", p.level)
        assertEquals(listOf("Hack"), p.evidence)
    }
}
