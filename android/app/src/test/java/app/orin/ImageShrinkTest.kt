package app.orin

import app.orin.data.fitWithin
import app.orin.data.sampleSize
import org.junit.Assert.assertEquals
import org.junit.Test

class ImageShrinkTest {
    @Test fun smallImagesAreNotScaledUp() = assertEquals(800 to 600, fitWithin(800, 600))

    @Test fun longestSideIsCapped() {
        assertEquals(1920 to 1080, fitWithin(4000, 2250))
        assertEquals(1080 to 1920, fitWithin(2250, 4000))
    }

    @Test fun sampleSizeStaysAboveTheCap() {
        assertEquals(1, sampleSize(1920, 1080))
        assertEquals(2, sampleSize(4000, 3000))
        assertEquals(4, sampleSize(8000, 6000))
    }
}
