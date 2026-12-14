package app.orin

import app.orin.data.CachedPass
import app.orin.data.EventRef
import app.orin.data.MyRegistration
import app.orin.data.decodePasses
import app.orin.data.encodePasses
import app.orin.data.passesFrom
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PassCacheTest {
    private fun reg(id: String, status: String, title: String, start: String?) =
        MyRegistration(id = id, eventId = "e$id", status = status, events = EventRef(title, start))

    @Test
    fun onlyApprovedRegistrationsGetAPassSoonestFirst() {
        val passes = passesFrom(listOf(
            reg("1", "approved", "Later", "2026-12-20T10:00:00Z"),
            reg("2", "pending", "Not yet", "2026-12-16T10:00:00Z"),
            reg("3", "approved", "Sooner", "2026-12-18T10:00:00Z"),
        ))
        assertEquals(listOf("3", "1"), passes.map { it.registrationId })
    }

    @Test
    fun theCacheSurvivesAWriteAndReadAndIgnoresGarbage() {
        val list = listOf(CachedPass("r1", "HackNova 2027", "2026-12-13T09:00:00Z"))
        assertEquals(list, decodePasses(encodePasses(list)))
        assertTrue(decodePasses("not json").isEmpty())
        assertTrue(decodePasses(null).isEmpty())
    }
}
