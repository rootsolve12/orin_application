package com.orin.mobile

data class RegistrationDetails(
    val name: String,
    val institution: String,
    val mobile: String,
    val consent: Boolean,
    val gender: String = "",
    val userType: String = "",
    val domain: String = "",
    val course: String = "",
    val specialization: String = "",
    val gradYear: String = "",
    val duration: String = "",
) {
    val canSubmit: Boolean
        get() = consent && listOf(name, institution, mobile).all { it.isNotBlank() && it.length <= 256 }

    val canAdvanceStep1: Boolean
        get() = name.trim().isNotBlank() && institution.trim().isNotBlank() && mobile.trim().length >= 8

    fun toRequestFields(): Map<String, String> {
        require(canSubmit) { "Complete the required fields and confirm consent." }
        val parts = name.trim().split(Regex("\\s+"), limit = 2)
        return buildMap {
            put("firstName", parts.first())
            put("lastName", parts.getOrElse(1) { "" })
            put("institute", institution.trim())
            put("mobile", mobile.trim())
            gender.trim().takeIf { it.isNotEmpty() }?.let { put("gender", it.take(256)) }
            userType.trim().takeIf { it.isNotEmpty() }?.let { put("userType", it.take(256)) }
            domain.trim().takeIf { it.isNotEmpty() }?.let { put("domain", it.take(256)) }
            course.trim().takeIf { it.isNotEmpty() }?.let { put("course", it.take(256)) }
            specialization.trim().takeIf { it.isNotEmpty() }?.let { put("specialization", it.take(256)) }
            gradYear.trim().takeIf { it.isNotEmpty() }?.let { put("gradYear", it.take(256)) }
            duration.trim().takeIf { it.isNotEmpty() }?.let { put("duration", it.take(256)) }
        }
    }
}
