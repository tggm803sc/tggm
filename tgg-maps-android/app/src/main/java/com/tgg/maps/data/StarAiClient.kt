package com.tgg.maps.data

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

data class StarAiReply(val text: String, val source: String)

data class OllamaProbe(
    val endpoint: String,
    val reachable: Boolean,
    val models: List<String> = emptyList(),
    val error: String? = null,
) {
    fun statusFor(model: String): String {
        if (!reachable) return error ?: "Ollama is unavailable."
        if (models.isEmpty()) return "Ollama reachable. No local models installed."
        val requested = model.trim().ifEmpty { "llama3.2" }
        val tag = if (':' in requested) requested else "$requested:latest"
        return if (requested in models || tag in models) {
            "Ollama reachable. Selected model available. Send a chat message to test generation."
        } else {
            "Ollama reachable, but the selected model is not installed. Choose an available model."
        }
    }
}

/**
 * Star AI for TGG Maps 2027.
 *
 * Talks only to a local Ollama server when one is reachable. When Ollama is
 * missing or fails, it returns an honest deterministic local answer and marks
 * the source as "local". It never calls a paid or hosted API.
 */
class StarAiClient(
    client: OkHttpClient = OkHttpClient(),
    private val baseUrlProvider: () -> String = { "http://10.0.2.2:11434" },
    private val modelProvider: () -> String = { "llama3.2" }
) {
    private val http: OkHttpClient = client.newBuilder()
        .connectTimeout(4, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .callTimeout(25, TimeUnit.SECONDS)
        .build()

    private fun baseUrl(): String = baseUrlProvider().trim().trimEnd('/')

    suspend fun probe(): Boolean = inspect().reachable

    suspend fun inspect(endpoint: String = baseUrlProvider()): OllamaProbe = withContext(Dispatchers.IO) {
        val url = endpoint.trim().trimEnd('/')
        try {
            val request = Request.Builder()
                .url(url + "/api/tags")
                .header("User-Agent", UserAgent.VALUE)
                .get()
                .build()
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    return@withContext OllamaProbe(url, false, error = "Ollama returned HTTP ${response.code}.")
                }
                val models = JSONObject(response.body?.string().orEmpty()).getJSONArray("models")
                val names = (0 until models.length()).mapNotNull { index ->
                    val entry = models.optJSONObject(index) ?: return@mapNotNull null
                    entry.optString("name").ifBlank { entry.optString("model") }.trim().takeIf { it.isNotEmpty() }
                }.distinct().sorted()
                OllamaProbe(url, true, names)
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: org.json.JSONException) {
            OllamaProbe(url, false, error = "The server did not return a valid Ollama model list.")
        } catch (_: IllegalArgumentException) {
            OllamaProbe(url, false, error = "Invalid Ollama URL. Use http:// or https:// plus the server address.")
        } catch (_: java.net.SocketTimeoutException) {
            OllamaProbe(url, false, error = "Ollama timed out. Check the server and private network.")
        } catch (_: Exception) {
            OllamaProbe(url, false, error = "Cannot reach Ollama. Check Tailscale, the server address and Ollama service.")
        }
    }

    suspend fun ask(prompt: String, context: String = ""): StarAiReply = withContext(Dispatchers.IO) {
        val cleanPrompt = prompt.trim()
        if (cleanPrompt.isEmpty()) return@withContext StarAiReply(localFallback("", context), "local")
        try {
            val messages = JSONArray()
                .put(JSONObject().put("role", "system").put("content", SYSTEM_PROMPT))
                .put(
                    JSONObject().put("role", "user").put(
                        "content",
                        if (context.isBlank()) cleanPrompt else "$cleanPrompt\n\nTrip context:\n$context"
                    )
                )
            val body = JSONObject()
                .put("model", modelProvider().trim().ifEmpty { "llama3.2" })
                .put("messages", messages)
                .put("stream", false)
                .toString()
                .toRequestBody(JSON)
            val request = Request.Builder()
                .url(baseUrl() + "/api/chat")
                .header("User-Agent", UserAgent.VALUE)
                .post(body)
                .build()
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    return@withContext StarAiReply(localFallback(cleanPrompt, context), "local")
                }
                val json = JSONObject(response.body?.string().orEmpty())
                val text = json.optJSONObject("message")?.optString("content").orEmpty()
                    .ifBlank { json.optString("response") }
                    .trim()
                if (text.isEmpty()) {
                    StarAiReply(localFallback(cleanPrompt, context), "local")
                } else {
                    StarAiReply(text, "ollama")
                }
            }
        } catch (_: Exception) {
            StarAiReply(localFallback(cleanPrompt, context), "local")
        }
    }

    fun localFallback(prompt: String, context: String): String {
        val lower = prompt.lowercase()
        val destination = DESTINATION_REGEX.find(lower)?.groupValues?.getOrNull(1)?.trim()?.trimEnd('.', '!', '?')
        if (destination != null && destination.isNotEmpty()) {
            val title = destination.split(" ").joinToString(" ") { word ->
                word.replaceFirstChar { it.uppercase() }
            }
            return "Destination request: $title. Use the search tab to confirm it, then start navigation."
        }
        return when {
            "offline" in lower ->
                "Offline maps: open the Offline tab, pick a region, and download it. " +
                    "MapLibre stores the style, tiles and glyphs on the phone. GPS and saved routes still work without signal."
            "voice" in lower ->
                "Voice directions: start a route, then keep Voice on. Turn cues use the phone's offline text-to-speech engine and repeat near each turn."
            "tgg connect" in lower || "connect" in lower ->
                "TGG Connect: add the relay URL and a scoped token in Settings. The Connect tab shows adapter health and recent tasks. Send trip summary needs a token with tasks:write."
            "reroute" in lower || "off route" in lower ->
                "Automatic rerouting: if GPS shows you more than 40 m from the route for three updates, TGG Maps requests a new route from OSRM."
            "route" in lower || "eta" in lower || "trip" in lower -> {
                val lines = context.lines().filter { it.isNotBlank() }.take(6)
                if (lines.isEmpty()) {
                    "No active route. Search for a destination to plan a trip."
                } else {
                    "Current trip:\n" + lines.joinToString("\n")
                }
            }
            else ->
                "Ollama is not reachable, so Star AI is answering offline. " +
                    "It can help with routes, ETA, offline maps, voice directions, rerouting and TGG Connect. " +
                    "Start Ollama and set its URL in Settings for full local model answers."
        }
    }

    companion object {
        private val JSON = "application/json; charset=utf-8".toMediaType()
        private val DESTINATION_REGEX =
            Regex("""(?:take me to|navigate to|drive to|directions to)\s+(.+)""")
        private const val SYSTEM_PROMPT =
            "You are Star AI inside TGG Maps 2027, a native Android navigation app that uses " +
                "MapLibre and OpenStreetMap. Give short, practical driving and navigation answers. " +
                "Use only the supplied trip context. Never invent live traffic, live locations or paid services."
    }
}
