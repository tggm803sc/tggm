package com.tgg.maps.data

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.time.Instant
import java.util.UUID
import java.util.concurrent.TimeUnit

data class ConnectHealth(val ok: Boolean, val service: String, val message: String)
data class ConnectAdapter(
    val id: String,
    val name: String,
    val status: String,
    val connected: Boolean,
    val capabilities: Set<String> = emptySet(),
)
data class ConnectTask(val id: String, val operation: String, val status: String, val targetAdapter: String)
data class ConnectOverview(
    val health: ConnectHealth,
    val adapters: List<ConnectAdapter>,
    val tasks: List<ConnectTask>,
    val error: String? = null,
    val registryVerified: Boolean = false,
    val tasksVerified: Boolean = false,
) {
    val mapsAdapterReady: Boolean
        get() = registryVerified && adapters.any {
            it.id == TggConnectClient.defaultTargetAdapter && "maps.trip.summary" in it.capabilities
        }
}

/**
 * Client for the TGG CONNECT relay (tgg-connect/server.mjs).
 * Uses only the bearer token the operator enters in Settings. The token is
 * never included in error messages or logs.
 */
class TggConnectClient(
    client: OkHttpClient = OkHttpClient(),
    private val baseUrlProvider: () -> String = { "http://10.0.2.2:10050" },
    private val tokenProvider: () -> String = { "" }
) {
    private val http: OkHttpClient = client.newBuilder()
        .connectTimeout(4, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .callTimeout(20, TimeUnit.SECONDS)
        .followRedirects(false)
        .followSslRedirects(false)
        .build()

    private fun baseUrl(): String = baseUrlProvider().trim().trimEnd('/')
    private fun token(): String = tokenProvider().trim()

    private class RelayException(message: String) : IOException(message)

    private fun errorText(response: okhttp3.Response, credential: String): String {
        val code = response.code
        val field = try {
            JSONObject(response.body?.string().orEmpty()).optString("error")
        } catch (_: Exception) {
            ""
        }
        // Relay error codes are machine identifiers. Do not display arbitrary server bodies.
        val clean = field.takeIf { it.matches(Regex("[A-Za-z0-9_-]{1,120}")) &&
            (credential.isEmpty() || !it.contains(credential)) && !it.startsWith("tgc_") }.orEmpty()
        return if (clean.isEmpty()) "HTTP $code" else "HTTP $code: $clean"
    }

    private fun failure(error: Exception): String =
        if (error is RelayException) error.message.orEmpty() else error.javaClass.simpleName

    suspend fun health(): ConnectHealth = withContext(Dispatchers.IO) {
        checkHealth(baseUrl())
    }

    private fun checkHealth(endpoint: String): ConnectHealth {
        try {
            val request = Request.Builder()
                .url(endpoint + "/health")
                .header("User-Agent", UserAgent.VALUE)
                .get()
                .build()
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return ConnectHealth(false, "tgg-connect", "HTTP ${response.code}")
                val json = JSONObject(response.body?.string().orEmpty())
                if (json.optString("service") != "tgg-connect" || !json.optBoolean("auth_required", false)) {
                    return ConnectHealth(false, "tgg-connect", "Endpoint is not an authenticated TGG CONNECT relay")
                }
                val ok = json.optBoolean("ok", false)
                return ConnectHealth(ok, "tgg-connect", if (ok) "relay reachable" else "relay reported not ok")
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            return ConnectHealth(false, "tgg-connect", failure(error))
        }
    }

    suspend fun overview(): ConnectOverview = withContext(Dispatchers.IO) {
        val endpoint = baseUrl()
        val credential = token()
        val relayHealth = checkHealth(endpoint)
        if (!relayHealth.ok) {
            return@withContext ConnectOverview(relayHealth, emptyList(), emptyList(), relayHealth.message)
        }
        if (credential.isEmpty()) {
            return@withContext ConnectOverview(relayHealth, emptyList(), emptyList(), "Token required")
        }
        val adapters = try {
            fetchAdapters(endpoint, credential)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            return@withContext ConnectOverview(relayHealth, emptyList(), emptyList(), failure(error))
        }
        try {
            val tasks = fetchTasks(endpoint, credential)
            ConnectOverview(relayHealth, adapters, tasks, registryVerified = true, tasksVerified = true)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            ConnectOverview(relayHealth, adapters, emptyList(), failure(error), registryVerified = true)
        }
    }

    private fun authorizedGet(endpoint: String, credential: String, path: String): okhttp3.Response {
        val request = Request.Builder()
            .url(endpoint + path)
            .header("User-Agent", UserAgent.VALUE)
            .header("Authorization", "Bearer $credential")
            .header("Accept", "application/json")
            .get()
            .build()
        return http.newCall(request).execute()
    }

    private fun fetchAdapters(endpoint: String, credential: String): List<ConnectAdapter> {
        authorizedGet(endpoint, credential, "/v1/adapters").use { response ->
            if (!response.isSuccessful) throw RelayException(errorText(response, credential))
            val json = JSONObject(response.body?.string().orEmpty())
            if (!json.optBoolean("ok", false)) throw RelayException("Invalid registry response")
            val array = json.optJSONArray("adapters") ?: throw RelayException("Adapter list missing")
            val result = ArrayList<ConnectAdapter>(array.length())
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                val id = item.optString("adapter_id").ifBlank { item.optString("id") }
                if (id.isBlank()) continue
                val status = item.optString("status", "unknown")
                val capabilities = item.optJSONArray("capabilities")
                result.add(
                    ConnectAdapter(
                        id = id,
                        name = item.optString("display_name").ifBlank { id },
                        status = status,
                        connected = item.optBoolean("connected", status == "active"),
                        capabilities = if (capabilities == null) emptySet() else
                            (0 until capabilities.length()).map { capabilities.optString(it) }.filter { it.isNotBlank() }.toSet()
                    )
                )
            }
            return result
        }
    }

    private fun fetchTasks(endpoint: String, credential: String): List<ConnectTask> {
        authorizedGet(endpoint, credential, "/v1/tasks?limit=10").use { response ->
            if (!response.isSuccessful) throw RelayException(errorText(response, credential))
            val json = JSONObject(response.body?.string().orEmpty())
            if (!json.optBoolean("ok", false)) throw RelayException("Invalid task ledger response")
            val array = json.optJSONArray("tasks") ?: throw RelayException("Task list missing")
            val result = ArrayList<ConnectTask>(array.length())
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                val id = item.optString("id").ifBlank { item.optString("task_id") }
                if (id.isBlank()) continue
                result.add(
                    ConnectTask(
                        id = id,
                        operation = item.optString("operation"),
                        status = item.optString("status"),
                        targetAdapter = item.optString("target_adapter")
                    )
                )
            }
            return result
        }
    }

    /**
     * Posts a trip summary as a TGG CONNECT task envelope (tgg.connect.task.v1).
     * Requires a token with the tasks:write scope for the registered
     * "tgg-maps-2027" adapter, which declares capability maps.trip.summary.
     * Returns the created task id.
     */
    suspend fun sendTripSummary(summary: String, projectId: String = "tgg-maps-android"): String? =
        withContext(Dispatchers.IO) {
            val endpoint = baseUrl()
            val credential = token()
            if (credential.isEmpty()) throw RelayException("Token required")
            val health = checkHealth(endpoint)
            if (!health.ok) throw RelayException("Relay not verified: ${health.message}")
            val envelope = JSONObject()
                .put("schema", "tgg.connect.task.v1")
                .put("task_id", UUID.randomUUID().toString())
                .put("created_at", Instant.now().toString())
                .put("requested_by", "tgg-maps-2027")
                .put("project_id", projectId)
                .put("operation", "maps.trip.summary")
                .put("target_adapter", defaultTargetAdapter)
                .put("inputs", JSONObject().put("summary", summary))
                .put(
                    "approval",
                    JSONObject().put("required", true).put("policy", "operator")
                )
                .put("idempotency_key", "maps-" + UUID.randomUUID().toString())
            val request = Request.Builder()
                .url(endpoint + "/v1/tasks")
                .header("User-Agent", UserAgent.VALUE)
                .header("Authorization", "Bearer $credential")
                .header("Accept", "application/json")
                .post(envelope.toString().toRequestBody(JSON))
                .build()
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) throw RelayException(errorText(response, credential))
                val json = JSONObject(response.body?.string().orEmpty())
                json.optJSONObject("task")?.optString("id")?.ifBlank { null }
                    ?: json.optJSONObject("task")?.optString("task_id")?.ifBlank { null }
                    ?: throw IOException("Task id missing in response")
            }
        }

    companion object {
        const val defaultTargetAdapter = "tgg-maps-2027"
        private val JSON = "application/json; charset=utf-8".toMediaType()
    }
}
