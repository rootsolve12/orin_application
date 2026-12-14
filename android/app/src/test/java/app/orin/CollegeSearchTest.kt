package app.orin

import app.orin.data.CollegeRow
import app.orin.data.filterColleges
import org.junit.Assert.assertEquals
import org.junit.Test

class CollegeSearchTest {
    private val list = listOf(
        CollegeRow("1", "Saveetha School of Engineering", "Chennai"),
        CollegeRow("2", "Anna University", "Chennai"),
    )

    @Test fun blankKeepsEverything() = assertEquals(2, filterColleges(list, "  ").size)

    @Test fun wordsMatchInAnyOrder() = assertEquals(listOf("1"), filterColleges(list, "engineering saveetha").map { it.id })

    @Test fun initialsMatch() = assertEquals(listOf("1"), filterColleges(list, "sse").map { it.id })
}
