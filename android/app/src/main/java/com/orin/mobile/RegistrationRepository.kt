package com.orin.mobile

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import java.net.HttpURLConnection
import java.net.URI
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONObject

class RegistrationRepository(
    private val auth: FirebaseAuth = if (BuildConfig.USE_FIREBASE_EMULATORS) {
        FirebaseAuth.getInstance(FirebaseApp.getInstance("orin-local-tests"))
    } else FirebaseAuth.getInstance()
) {
    suspend fun register(eventId: String, details: Map<String, String>) {
        require(eventId.matches(Regex("[A-Za-z0-9_-]{1,128}")))
        val token = checkNotNull(auth.currentUser?.getIdToken(false)?.await()?.token) {
            "Sign in to register."
        }
        val baseUrl = if (BuildConfig.USE_FIREBASE_EMULATORS) "http://10.0.2.2:5000" else BuildConfig.ORIN_API_URL
        check(BuildConfig.USE_FIREBASE_EMULATORS || baseUrl.startsWith("https://")) { "Registration service is unavailable." }
        withContext(Dispatchers.IO) {
            val url = URI(baseUrl).resolve("/api/firebase-registrations/$eventId").toURL()
            val connection = url.openConnection() as HttpURLConnection
            try {
                connection.requestMethod = "POST"
                connection.connectTimeout = 15_000
                connection.readTimeout = 15_000
                connection.instanceFollowRedirects = false
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.setRequestProperty("Authorization", "Bearer $token")
                val body = JSONObject()
                    .put("consent", true)
                    .put("registrationData", JSONObject(details))
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                if (connection.responseCode !in 200..299) {
                    val response = connection.errorStream?.bufferedReader()?.use { it.readText() }
                    val message = response?.let {
                        runCatching { JSONObject(it).optString("message") }.getOrNull()
                    }
                    error(message?.takeIf { it.isNotBlank() } ?: "Registration failed.")
                }
            } finally {
                connection.disconnect()
            }
        }
    }
}
