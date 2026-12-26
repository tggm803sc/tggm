package com.tgg.maps.data

import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class StarAiClientTest {
    private lateinit var server: MockWebServer
    private var baseUrl = ""

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        baseUrl = server.url("/").toString().trimEnd('/')
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun probeReturnsTrueOnOk() = runTest {
        server.enqueue(MockResponse().setBody("""{"models":[]}"""))
        val client = StarAiClient(OkHttpClient(), { baseUrl }, { "llama3.2" })
        assertTrue(client.probe())
        val request = server.takeRequest()
        assertEquals("/api/tags", request.requestUrl?.encodedPath)
    }

    @Test
    fun probeReturnsFalseOnError() = runTest {
        server.enqueue(MockResponse().setResponseCode(500))
        val client = StarAiClient(OkHttpClient(), { baseUrl }, { "llama3.2" })
        assertFalse(client.probe())
    }

    @Test
    fun askParsesMessageContentFromOllama() = runTest {
        server.enqueue(
            MockResponse().setBody(
                """{"model":"llama3.2","message":{"role":"assistant","content":"Turn right on Main St."},"done":true}"""
            )
        )
        val client = StarAiClient(OkHttpClient(), { baseUrl + "/" }, { "llama3.2" })
        val reply = client.ask("How do I get there?", "Distance: 2 km")
        assertEquals("ollama", reply.source)
        assertEquals("Turn right on Main St.", reply.text)
        val request = server.takeRequest()
        assertEquals("POST", request.method)
        assertEquals("/api/chat", request.requestUrl?.encodedPath)
        val body = JSONObject(request.body.readUtf8())
        assertEquals("llama3.2", body.getString("model"))
        assertFalse(body.getBoolean("stream"))
        val messages = body.getJSONArray("messages")
        assertEquals("system", messages.getJSONObject(0).getString("role"))
        assertEquals("user", messages.getJSONObject(1).getString("role"))
        assertTrue(messages.getJSONObject(1).getString("content").contains("Distance: 2 km"))
    }

    @Test
    fun askFallsBackToLocalWhenOllamaUnreachable() = runTest {
        val client = StarAiClient(
            OkHttpClient(),
            { "http://127.0.0.1:1" },
            { "llama3.2" }
        )
        val reply = client.ask("take me to Chester High School")
        assertEquals("local", reply.source)
        assertTrue(reply.text.contains("Destination request: Chester High School"))
    }

    @Test
    fun localFallbackCoversOfflineAndRouteContext() {
        val client = StarAiClient(OkHttpClient(), { baseUrl }, { "llama3.2" })
        assertTrue(client.localFallback("How do offline maps work?", "").contains("Offline maps"))
        assertTrue(client.localFallback("voice directions", "").contains("Voice directions"))
        assertTrue(client.localFallback("tgg connect status", "").contains("TGG Connect"))
        val routeAnswer = client.localFallback("route eta", "Distance: 4.2 km\nETA: 7 min")
        assertTrue(routeAnswer.contains("Distance: 4.2 km"))
        assertTrue(routeAnswer.contains("ETA: 7 min"))
        assertTrue(client.localFallback("hello", "").contains("Ollama is not reachable"))
    }
}
