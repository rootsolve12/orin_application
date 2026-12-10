package com.orin.mobile

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.storage.FirebaseStorage
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONObject

class OrinApiException(val statusCode: Int, message: String) : IOException(message)

object OrinFirebase {
    fun app(): FirebaseApp =
        if (BuildConfig.USE_FIREBASE_EMULATORS) FirebaseApp.getInstance("orin-local-tests")
        else FirebaseApp.getInstance()

    fun auth(): FirebaseAuth = FirebaseAuth.getInstance(app())
    fun db(): FirebaseFirestore = FirebaseFirestore.getInstance(app())
    fun storage(): FirebaseStorage = FirebaseStorage.getInstance(app())
}

class OrinApiClient {
    private val auth: FirebaseAuth = OrinFirebase.auth()

    private fun resolveOrigin(): String {
        val baseUrl = if (BuildConfig.USE_FIREBASE_EMULATORS) "http://10.0.2.2:5000" else BuildConfig.ORIN_API_URL
        if (baseUrl.isBlank()) throw IllegalStateException("ORIN API URL is not configured in this build.")
        val isLocalDebugLoopback = BuildConfig.DEBUG && (
            baseUrl.startsWith("http://127.0.0.1") ||
                baseUrl.startsWith("http://localhost") ||
                baseUrl.startsWith("http://10.0.2.2")
            )
        check(BuildConfig.USE_FIREBASE_EMULATORS || baseUrl.startsWith("https://") || isLocalDebugLoopback) {
            "ORIN API endpoint must use HTTPS."
        }
        return baseUrl.trimEnd('/')
    }

    suspend fun get(path: String, authenticated: Boolean = false): JSONObject {
        val token = if (authenticated) {
            val user = auth.currentUser ?: throw OrinApiException(401, "Sign in to continue.")
            user.getIdToken(false).await().token ?: ""
        } else null
        return request("GET", path, null, token)
    }

    suspend fun post(path: String, body: JSONObject): JSONObject {
        val user = auth.currentUser ?: throw OrinApiException(401, "Sign in to continue.")
        val token = user.getIdToken(false).await().token ?: ""
        return request("POST", path, body.toString(), token)
    }

    suspend fun postRawText(path: String, body: JSONObject = JSONObject()): String {
        val user = auth.currentUser ?: throw OrinApiException(401, "Sign in to continue.")
        val token = user.getIdToken(false).await().token ?: ""
        val origin = resolveOrigin()
        return withContext(Dispatchers.IO) {
            val connection = URL("$origin$path").openConnection() as HttpURLConnection
            connection.requestMethod = "POST"
            connection.connectTimeout = 15_000
            connection.readTimeout = 20_000
            connection.doOutput = true
            connection.setRequestProperty("Authorization", "Bearer $token")
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader()?.readText().orEmpty()
            if (status !in 200..299) {
                val message = runCatching { JSONObject(text).optString("message") }.getOrNull().orEmpty()
                throw OrinApiException(status, message.ifBlank { "Request failed ($status)." })
            }
            text
        }
    }

    private suspend fun request(method: String, path: String, payload: String?, token: String?): JSONObject {
        val origin = resolveOrigin()
        return withContext(Dispatchers.IO) {
            val connection = URL("$origin$path").openConnection() as HttpURLConnection
            connection.requestMethod = method
            connection.connectTimeout = 15_000
            connection.readTimeout = 20_000
            if (token != null) connection.setRequestProperty("Authorization", "Bearer $token")
            if (payload != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader()?.readText().orEmpty()
            if (status !in 200..299) {
                val message = runCatching { JSONObject(text).optString("message") }.getOrNull().orEmpty()
                throw OrinApiException(status, message.ifBlank { "Unable to complete request ($status)." })
            }
            if (text.isBlank()) JSONObject() else JSONObject(text)
        }
    }
}
