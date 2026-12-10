package com.orin.mobile

import org.json.JSONObject

class RegistrationRepository(private val api: OrinApiClient = OrinApiClient()) {
    suspend fun register(eventId: String, details: Map<String, String>) {
        require(eventId.matches(Regex("[A-Za-z0-9_-]{1,128}")))
        api.post(
            "/api/firebase-registrations/$eventId",
            JSONObject().put("consent", true).put("registrationData", JSONObject(details)),
        )
    }
    suspend fun cancel(eventId: String) {
        require(eventId.matches(Regex("[A-Za-z0-9_-]{1,128}")))
        api.post("/api/firebase-registrations/$eventId/cancel", JSONObject())
    }
}
