package com.tgg.maps.data

import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.IOException

class TggConnectClientTest {
    private lateinit var server: MockWebServer
    private var baseUrl = ""
    private val token = "test-token-1234567890"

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

    private fun client(tokenValue: String = token) =
        TggConnectClient(OkHttpClient(), { baseUrl }, { tokenValue })

    @Test
    fun healthReadsRelayStatusWithoutAuth() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"tgg-connect","auth_required":true}"""))
        val health = client().health()
        assertTrue(health.ok)
        assertEquals("tgg-connect", health.service)
        val request = server.takeRequest()
        assertEquals("/health", request.requestUrl?.encodedPath)
        assertNull(request.getHeader("Authorization"))
    }

    @Test
    fun overviewSendsBearerAndParsesAdaptersAndTasks() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"tgg-connect","auth_required":true}"""))
        server.enqueue(
            MockResponse().setBody(
                """{"ok":true,"adapters":[{"adapter_id":"freebuff","display_name":"FreeBuff","version":"1.0.0","status":"external","connected":false},{"adapter_id":"tgg-source","display_name":"TGG Source","version":"1.0.0","status":"active","connected":true}]}"""
            )
        )
        server.enqueue(
            MockResponse().setBody(
                """{"ok":true,"tasks":[{"id":"11111111-1111-1111-1111-111111111111","operation":"maps.trip.summary","status":"blocked","target_adapter":"tgg-connect"}]}"""
            )
        )
        val overview = client().overview()
        assertNull(overview.error)
        assertTrue(overview.registryVerified)
        assertTrue(overview.tasksVerified)
        assertFalse(overview.mapsAdapterReady)
        assertEquals(2, overview.adapters.size)
        assertEquals("freebuff", overview.adapters[0].id)
        assertEquals("FreeBuff", overview.adapters[0].name)
        assertFalse(overview.adapters[0].connected)
        assertTrue(overview.adapters[1].connected)
        assertEquals(1, overview.tasks.size)
        assertEquals("maps.trip.summary", overview.tasks[0].operation)
        assertEquals("tgg-connect", overview.tasks[0].targetAdapter)
        server.takeRequest()
        val adaptersRequest = server.takeRequest()
        assertEquals("/v1/adapters", adaptersRequest.requestUrl?.encodedPath)
        assertEquals("Bearer $token", adaptersRequest.getHeader("Authorization"))
        val tasksRequest = server.takeRequest()
        assertEquals("/v1/tasks", tasksRequest.requestUrl?.encodedPath)
        assertEquals("10", tasksRequest.requestUrl?.queryParameter("limit"))
        assertEquals("Bearer $token", tasksRequest.getHeader("Authorization"))
    }

    @Test
    fun overviewReportsAuthErrorWithoutLeakingToken() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"tgg-connect","auth_required":true}"""))
        server.enqueue(
            MockResponse().setResponseCode(401).setBody("""{"ok":false,"error":"connect_auth_required"}""")
        )
        val overview = client().overview()
        assertTrue(overview.health.ok)
        assertFalse(overview.registryVerified)
        assertFalse(overview.tasksVerified)
        assertNotNull(overview.error)
        assertTrue(overview.error!!.contains("HTTP 401: connect_auth_required"))
        assertFalse(overview.error!!.contains(token))
    }

    @Test
    fun overviewRequiresToken() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"tgg-connect","auth_required":true}"""))
        val overview = client(tokenValue = "").overview()
        assertEquals("Token required", overview.error)
        assertTrue(overview.health.ok)
        assertFalse(overview.registryVerified)
        assertEquals(1, server.requestCount)
        assertTrue(overview.adapters.isEmpty())
    }

    @Test
    fun wrongServiceNeverReceivesCredentials() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"ollama"}"""))
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"tgg-connect","auth_required":false}"""))
        val overview = client().overview()
        assertFalse(overview.health.ok)
        assertEquals(1, server.requestCount)
        try {
            client().sendTripSummary("synthetic test")
            throw AssertionError("Expected health failure")
        } catch (e: IOException) {
            assertTrue(e.message.orEmpty().contains("Relay not verified"))
        }
        assertEquals(2, server.requestCount)
        repeat(2) {
            val request = server.takeRequest()
            assertEquals("/health", request.requestUrl?.encodedPath)
            assertNull(request.getHeader("Authorization"))
        }
    }

    @Test
    fun taskScopeFailurePreservesRegistryEvidence() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"tgg-connect","auth_required":true}"""))
        server.enqueue(MockResponse().setBody("""{"ok":true,"adapters":[{"adapter_id":"tgg-maps-2027","capabilities":["maps.trip.summary"]}]}"""))
        server.enqueue(MockResponse().setResponseCode(403).setBody("""{"ok":false,"error":"scope_forbidden"}"""))
        val overview = client().overview()
        assertTrue(overview.health.ok)
        assertTrue(overview.registryVerified)
        assertTrue(overview.mapsAdapterReady)
        assertFalse(overview.tasksVerified)
        assertEquals("HTTP 403: scope_forbidden", overview.error)
    }

    @Test
    fun healthDoesNotFollowRedirects() = runTest {
        server.enqueue(MockResponse().setResponseCode(302).setHeader("Location", server.url("/unrelated")))
        val overview = client().overview()
        assertFalse(overview.health.ok)
        assertEquals(1, server.requestCount)
        assertNull(server.takeRequest().getHeader("Authorization"))
    }

    @Test
    fun sendTripSummaryPostsTaskEnvelope() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"tgg-connect","auth_required":true}"""))
        server.enqueue(MockResponse().setResponseCode(201).setBody("""{"ok":true,"task":{"id":"task-42"}}"""))
        val id = client().sendTripSummary("From Chester to Rock Hill, 22 km")
        assertEquals("task-42", id)
        val preflight = server.takeRequest()
        assertEquals("/health", preflight.requestUrl?.encodedPath)
        assertNull(preflight.getHeader("Authorization"))
        val request = server.takeRequest()
        assertEquals("POST", request.method)
        assertEquals("/v1/tasks", request.requestUrl?.encodedPath)
        assertEquals("Bearer $token", request.getHeader("Authorization"))
        val body = JSONObject(request.body.readUtf8())
        assertEquals("tgg.connect.task.v1", body.getString("schema"))
        assertNotNull(java.time.Instant.parse(body.getString("created_at")))
        assertEquals("tgg-maps-2027", body.getString("requested_by"))
        assertEquals("tgg-maps-android", body.getString("project_id"))
        assertEquals("maps.trip.summary", body.getString("operation"))
        assertEquals("tgg-maps-2027", body.getString("target_adapter"))
        assertEquals("From Chester to Rock Hill, 22 km", body.getJSONObject("inputs").getString("summary"))
        assertTrue(body.getJSONObject("approval").getBoolean("required"))
        assertEquals("operator", body.getJSONObject("approval").getString("policy"))
        assertTrue(body.getString("idempotency_key").startsWith("maps-"))
        assertTrue(body.getString("task_id").isNotBlank())
    }

    @Test
    fun sendTripSummaryThrowsServerError() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"service":"tgg-connect","auth_required":true}"""))
        server.enqueue(MockResponse().setResponseCode(403).setBody("""{"ok":false,"error":"scope_forbidden"}"""))
        var thrown: IOException? = null
        try {
            client().sendTripSummary("trip")
        } catch (e: IOException) {
            thrown = e
        }
        assertEquals("HTTP 403: scope_forbidden", thrown?.message)
    }
}
