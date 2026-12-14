package app.orin

import app.orin.data.YEAR_OPTIONS
import org.junit.Assert.assertEquals
import org.junit.Test

class YearsTest {
    /** The profiles.year_of_study column only accepts these values, so the app must offer exactly these. */
    @Test
    fun offersExactlyWhatTheDatabaseAccepts() {
        assertEquals(setOf("1", "2", "3", "4", "5", "postgraduate", "phd", "alumni"), YEAR_OPTIONS.map { it.first }.toSet())
        assertEquals(YEAR_OPTIONS.size, YEAR_OPTIONS.map { it.second }.toSet().size)
    }
}
