package com.orin.mobile

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class RegistrationDetailsTest {
    @Test
    fun normalizesFieldsForTheSharedRegistrationApi() {
        val details = RegistrationDetails(" Alex  Example ", " Test Institute ", " 00123456 ", true)
        assertEquals(
            mapOf(
                "firstName" to "Alex",
                "lastName" to "Example",
                "institute" to "Test Institute",
                "mobile" to "00123456",
            ),
            details.toRequestFields(),
        )
    }

    @Test
    fun requiresConsentAndNonBlankRequiredFields() {
        assertFalse(RegistrationDetails("Alex", "Test Institute", "00123456", false).canSubmit)
        assertFalse(RegistrationDetails("Alex", "  ", "00123456", true).canSubmit)
    }
}
