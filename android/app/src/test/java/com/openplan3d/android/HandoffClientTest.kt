package com.openplan3d.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.net.InetAddress
import java.net.ServerSocket

class HandoffClientTest {
    /** One HTTP reply for the single POST the client makes; no external test server dependency. */
    private class TinyServer(private val status: Int, private val responseBody: String) : AutoCloseable {
        private val socket = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        private val served = Thread {
            try {
                socket.accept().use { client ->
                    client.soTimeout = 5000
                    val input = client.getInputStream().bufferedReader(Charsets.UTF_8)
                    input.readLine()
                    var contentLength = 0
                    while (true) {
                        val line = input.readLine() ?: break
                        if (line.isEmpty()) break
                        if (line.lowercase().startsWith("content-length:")) {
                            contentLength = line.substringAfter(':').trim().toInt()
                        }
                        if (line.lowercase().startsWith("content-type:")) {
                            receivedContentType = line.substringAfter(':').trim()
                        }
                    }
                    val chars = CharArray(contentLength)
                    var read = 0
                    while (read < contentLength) {
                        val count = input.read(chars, read, contentLength - read)
                        if (count < 0) break
                        read += count
                    }
                    receivedBody = String(chars, 0, read)
                    val bytes = responseBody.toByteArray(Charsets.UTF_8)
                    val reason = when (status) {
                        201 -> "Created"
                        422 -> "Unprocessable Entity"
                        else -> "OK"
                    }
                    val head = "HTTP/1.1 $status $reason\r\nContent-Type: application/json\r\n" +
                        "Content-Length: ${bytes.size}\r\nConnection: close\r\n\r\n"
                    val output = client.getOutputStream()
                    output.write(head.toByteArray(Charsets.US_ASCII))
                    output.write(bytes)
                    output.flush()
                }
            } catch (_: Exception) {
                // The client may close before the test server finishes; the assertions report the result.
            }
        }

        @Volatile
        var receivedBody: String = ""

        @Volatile
        var receivedContentType: String? = null

        val baseUrl: String get() = "http://127.0.0.1:${socket.localPort}"

        init {
            served.start()
        }

        override fun close() {
            socket.close()
            served.join(2000)
        }
    }

    @Test
    fun postsTheRoomPlanJsonAndReadsTheHandoffCode() {
        TinyServer(201, """{"code":"abcd2345","reuseUntil":"2026-12-31T00:00:00.000Z"}""").use { server ->
            val result = HandoffClient.upload("""{"openplanPrepared":true}""", server.baseUrl)
            assertEquals("ABCD2345", result.code)
            assertEquals("2026-12-31T00:00:00.000Z", result.reuseUntil)
            assertEquals("""{"openplanPrepared":true}""", server.receivedBody)
            assertEquals("application/json", server.receivedContentType)
            assertEquals("${server.baseUrl}/editor?import=ABCD2345", HandoffClient.editorUrl(server.baseUrl, "ABCD2345"))
        }
    }

    @Test
    fun reportsTheServerMessageForARefusedUpload() {
        TinyServer(422, """{"error":"This capture cannot be shared. Check it using Export Editable Plan (JSON)."}""").use { server ->
            val error = assertThrows(HandoffException::class.java) { HandoffClient.upload("{}", server.baseUrl) }
            assertEquals("This capture cannot be shared. Check it using Export Editable Plan (JSON).", error.message)
            assertEquals(422, error.status)
        }
    }

    @Test
    fun refusesAResponseWithoutAValidCode() {
        TinyServer(201, """{"code":"abc"}""").use { server ->
            assertThrows(HandoffException::class.java) { HandoffClient.upload("{}", server.baseUrl) }
        }
    }
}
