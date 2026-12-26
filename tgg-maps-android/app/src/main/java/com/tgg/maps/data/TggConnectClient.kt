package com.tgg.maps.data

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
data class ConnectAdapter(val id: String, val name: String, val status: String, val connected: Boolean)
data class ConnectTask(val id: String, val operation: String, val status: String, val targetAdapter: String)
data class ConnectOverview(
    val health: ConnectHealth,
    val adapters: List<ConnectAdapter>,
    val tasks: List<ConnectTask>,
    val error: String? = null
)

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
        .build()

    private fun baseUrl(): String = baseUrlProvider().trim().trimEnd('/')
    private fun token(): String = tokenProvider().trim()

    private fun errorText(response: okhttp3.Response): String {
        val code = response.code
        val raw = try {
            response.body?.string().orEmpty()
        } catch (_: Exception) {
            ""
        }
        val field = try {
            JSONObject(raw).optString("error")
        } catch (_: Exception) {
            ""
        }
        val clean = field.replace(token(), "[redacted]").trim()
        return if (clean.isEmpty()) "HTTP $code" else "HTTP $code: $clean"
    }

    suspend fun health(): ConnectHealth = withContext(Dispatchers.IO) {
        try {
            val request = Request.Builder()
                .url(baseUrl() + "/health")
                .header("User-Agent", UserAgent.VALUE)
                .get()
                .build()
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    return@withContext ConnectHealth(
                        false,
                        "tgg-connect",
                        "HTTP ${response.code}"
                    )
                }
                val json = JSONObject(response.body?.string().orEmpty())
                val ok = json.optBoolean("ok", true)
                ConnectHealth(
                    ok = ok,
                    service = json.optString("service", "tgg-connect"),
                    message = if (ok) "relay reachable" else "relay reported not ok"
                )
            }
        } catch (error: Exception) {
            ConnectHealth(false, "tgg-connect", error.javaClass.simpleName)
        }
    }

    suspend fun overview(): ConnectOverview = withContext(Dispatchers.IO) {
        val relayHealth = health()
        if (token().isEmpty()) {
            return@withContext ConnectOverview(
                health = ConnectHealth(false, relayHealth.service, "Token required"),
                adapters = emptyList(),
                tasks = emptyList(),
                error = "Token required"
            )
        }
        try {
            val adapters = fetchAdapters()
            val tasks = fetchTasks()
            ConnectOverview(relayHealth, adapters, tasks, null)
        } catch (error: IOException) {
            ConnectOverview(
                health = ConnectHealth(false, relayHealth.service, error.message ?: "request failed"),
                adapters = emptyList(),
                tasks = emptyList(),
                error = error.message ?: "request failed"
            )
        } catch (error: Exception) {
            val message = error.message ?: error.javaClass.simpleName
            ConnectOverview(
                health = ConnectHealth(false, relayHealth.service, message),
                adapters = emptyList(),
                tasks = emptyList(),
                error = message
            )
        }
    }

    private fun authorizedGet(path: String): okhttp3.Response {
        val request = Request.Builder()
            .url(baseUrl() + path)
            .header("User-Agent", UserAgent.VALUE)
            .header("Authorization", "Bearer ${token()}")
            .header("Accept", "application/json")
            .get()
            .build()
        return http.newCall(request).execute()
    }

    private fun fetchAdapters(): List<ConnectAdapter> {
        authorizedGet("/v1/adapters").use { response ->
            if (!response.isSuccessful) throw IOException(errorText(response))
            val json = JSONObject(response.body?.string().orEmpty())
            val array = json.optJSONArray("adapters") ?: return emptyList()
            val result = ArrayList<ConnectAdapter>(array.length())
            for (i in 0 until array.length()) {
                val item = array.optJSONObject(i) ?: continue
                val id = item.optString("adapter_id").ifBlank { item.optString("id") }
                if (id.isBlank()) continue
                val status = item.optString("status", "unknown")
                result.add(
                    ConnectAdapter(
                        id = id,
                        name = item.optString("display_name").ifBlank { id },
                        status = status,
                        connected = item.optBoolean("connected", status == "active")
                    )
                )
            }
            return result
        }
    }

    private fun fetchTasks(): List<ConnectTask> {
        authorizedGet("/v1/tasks?limit=10").use { response ->
            if (!response.isSuccessful) throw IOException(errorText(response))
            val json = JSONObject(response.body?.string().orEmpty())
            val array = json.optJSONArray("tasks") ?: return emptyList()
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
            if (token().isEmpty()) throw IOException("Token required")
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
                .url(baseUrl() + "/v1/tasks")
                .header("User-Agent", UserAgent.VALUE)
                .header("Authorization", "Bearer ${token()}")
                .header("Accept", "application/json")
                .post(envelope.toString().toRequestBody(JSON))
                .build()
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) throw IOException(errorText(response))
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
