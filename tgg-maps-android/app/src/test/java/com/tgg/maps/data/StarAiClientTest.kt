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
    fun inspectDiscoversModelsAndChecksSelectedTag() = runTest {
        server.enqueue(MockResponse().setBody("""{"models":[{"name":"qwen2.5:0.5b"},{"model":"llama3.2:latest"},{"name":"qwen2.5:0.5b"}]}"""))
        val client = StarAiClient(OkHttpClient(), { baseUrl }, { "llama3.2" })
        val probe = client.inspect(baseUrl + "/")
        assertTrue(probe.reachable)
        assertEquals(baseUrl, probe.endpoint)
        assertEquals(listOf("llama3.2:latest", "qwen2.5:0.5b"), probe.models)
        assertTrue(probe.statusFor("llama3.2").contains("Selected model available"))
        assertTrue(probe.statusFor("not-installed").contains("not installed"))
    }

    @Test
    fun inspectRejectsNonOllamaResponse() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"tgg-connect"}"""))
        val client = StarAiClient(OkHttpClient(), { baseUrl })
        val probe = client.inspect()
        assertFalse(probe.reachable)
        assertTrue(probe.error.orEmpty().contains("valid Ollama model list"))
    }

    @Test
    fun inspectDistinguishesHttpFailureAndEmptyModelList() = runTest {
        server.enqueue(MockResponse().setResponseCode(403))
        server.enqueue(MockResponse().setBody("""{"models":[]}"""))
        val client = StarAiClient(OkHttpClient(), { baseUrl })
        assertTrue(client.inspect().error.orEmpty().contains("HTTP 403"))
        val empty = client.inspect()
        assertTrue(empty.reachable)
        assertTrue(empty.statusFor("llama3.2").contains("No local models"))
    }

    @Test
    fun askParsesMessageContentFromOllama() = runTest {
        server.enqueue(
            MockResponse().setBody(
                """{"model":"llama3.2","message":{"role":"assistant","content":"Turn right on Main St."},"done":true}"""
            )
        )
        val client = StarAiClient(OkHttpClient(), { baseUrl + "/" }, { "llama3.2" })
        val reply = client.ask("How do I get there?", "Distance: 2 km", shareContext = true)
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
    fun modelReplyTestUsesOnlyFixedPromptAndBoundedOutput() = runTest {
        server.enqueue(MockResponse().setBody("""{"message":{"content":"TGG OK"}}"""))
        val client = StarAiClient(OkHttpClient(), { baseUrl }, { "llama3.2:latest" })
        val result = client.testModelReply()
        assertTrue(result.ok)
        assertTrue(result.status().contains("No trip data"))
        assertEquals("llama3.2:latest", result.model)
        val request = server.takeRequest()
        assertEquals("POST", request.method)
        assertEquals("/api/chat", request.requestUrl?.encodedPath)
        val body = JSONObject(request.body.readUtf8())
        assertEquals("llama3.2:latest", body.getString("model"))
        assertEquals(8, body.getJSONObject("options").getInt("num_predict"))
        assertFalse(body.getBoolean("stream"))
        assertEquals("Reply with: TGG OK", body.getJSONArray("messages").getJSONObject(1).getString("content"))
        assertFalse(body.toString().contains("Trip context"))
    }

    @Test
    fun ordinaryQuestionDoesNotSendTripContextWithoutOptIn() = runTest {
        server.enqueue(MockResponse().setBody("""{"message":{"content":"Hello"}}"""))
        val client = StarAiClient(OkHttpClient(), { baseUrl })
        val localContext = "Current position: 1.2345, 6.7890\nDestination: Private fixture"
        assertEquals("ollama", client.ask("Hello", localContext).source)
        val body = JSONObject(server.takeRequest().body.readUtf8())
        assertEquals("Hello", body.getJSONArray("messages").getJSONObject(1).getString("content"))
        assertFalse(body.toString().contains("1.2345"))
        assertFalse(body.toString().contains("Private fixture"))
    }

    @Test
    fun modelErrorsDistinguishHttpAndMissingReplyWithoutRawResponseDisclosure() = runTest {
        server.enqueue(MockResponse().setResponseCode(404).setBody("""{"error":"private server payload"}"""))
        server.enqueue(MockResponse().setBody("""{"message":{"content":""}}"""))
        server.enqueue(MockResponse().setBody("not-json"))
        val client = StarAiClient(OkHttpClient(), { baseUrl })
        val missing = client.testModelReply()
        assertFalse(missing.ok)
        assertTrue(missing.status().contains("HTTP 404"))
        assertFalse(missing.status().contains("private server payload"))
        server.takeRequest()
        val empty = client.ask("route", "Distance: 2 km")
        assertEquals("local", empty.source)
        assertTrue(empty.text.contains("empty model reply"))
        assertTrue(empty.text.contains("Distance: 2 km"))
        assertFalse(server.takeRequest().body.readUtf8().contains("Distance: 2 km"))
        val invalid = client.testModelReply()
        assertFalse(invalid.ok)
        assertTrue(invalid.status().contains("invalid model reply"))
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
        assertTrue(client.localFallback("hello", "").contains("Star AI is answering offline"))
    }
}
