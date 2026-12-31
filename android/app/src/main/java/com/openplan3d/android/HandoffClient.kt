package com.openplan3d.android

import com.google.gson.JsonParser
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets

data class HandoffResult(val code: String, val reuseUntil: String?)

class HandoffException(message: String, val status: Int? = null) : Exception(message)

/**
 * Posts the generated "OpenPlan3D JSON" to the web editor's `/api/handoffs` endpoint. The web
 * stores it in its inbox and the editor opens it with `?import=CODE`. A native app has no
 * browser Origin, so the endpoint's CORS allow-list is not involved; the request is plain HTTPS.
 */
object HandoffClient {
    const val DEFAULT_BASE_URL = "https://app.openplan3d.com"

    fun upload(json: String, baseUrl: String = DEFAULT_BASE_URL): HandoffResult {
        val connection = (URL("${baseUrl.trimEnd('/')}/api/handoffs").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 30_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Accept", "application/json")
        }
        try {
            val bytes = json.toByteArray(StandardCharsets.UTF_8)
            connection.setFixedLengthStreamingMode(bytes.size)
            connection.outputStream.use { it.write(bytes) }

            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() } ?: ""
            if (status !in 200..299) {
                val message = runCatching {
                    JsonParser.parseString(body).asJsonObject.get("error")?.asString
                }.getOrNull()
                throw HandoffException(message ?: "HTTP $status", status)
            }
            val code = runCatching {
                JsonParser.parseString(body).asJsonObject.get("code")?.asString
            }.getOrNull()?.uppercase() ?: throw HandoffException("The handoff response had no code.", status)
            if (!Regex("^[A-Z2-9]{4,32}$").matches(code)) throw HandoffException("The handoff response had an invalid code.", status)
            val reuseUntil = runCatching {
                JsonParser.parseString(body).asJsonObject.get("reuseUntil")?.asString
            }.getOrNull()
            return HandoffResult(code, reuseUntil)
        } catch (error: HandoffException) {
            throw error
        } catch (error: IOException) {
            throw HandoffException(error.message ?: "Network error")
        } finally {
            connection.disconnect()
        }
    }

    fun editorUrl(baseUrl: String, code: String): String = "${baseUrl.trimEnd('/')}/editor?import=$code"
}
