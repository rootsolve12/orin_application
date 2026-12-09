package com.orin.mobile

data class RegistrationDetails(
    val name: String,
    val institution: String,
    val mobile: String,
    val consent: Boolean,
) {
    val canSubmit: Boolean
        get() = consent && listOf(name, institution, mobile).all { it.isNotBlank() && it.length <= 256 }

    fun toRequestFields(): Map<String, String> {
        require(canSubmit) { "Complete the required fields and confirm consent." }
        val parts = name.trim().split(Regex("\\s+"), limit = 2)
        return mapOf(
            "firstName" to parts.first(),
            "lastName" to parts.getOrElse(1) { "" },
            "institute" to institution.trim(),
            "mobile" to mobile.trim(),
        )
    }
}
