package com.tgg.maps.data

import android.content.Context
import com.tgg.maps.map.MapConfig
import com.tgg.maps.navigation.OfflineRoadGraph
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit

data class OfflineGraphStatus(
    val id: String,
    val name: String,
    val installed: Boolean,
    val sizeBytes: Long,
    val graphUrl: String,
)

/**
 * Downloads and stores regional road graphs for offline road navigation.
 * Files live in private app storage (files/offline_graphs/<id>.graph).
 * The server URL is configurable in Settings, so the user can host the
 * open graph files from offline-graphs/ on any local or public file server.
 */
class OfflineGraphManager(
    context: Context,
    client: OkHttpClient = defaultClient(),
) {
    private val appContext = context.applicationContext
    private val http = client
    private val dir = File(appContext.filesDir, DIR_NAME)

    fun fileFor(id: String): File = File(dir, "$id.graph")

    fun isInstalled(id: String): Boolean = fileFor(id).let { it.isFile && it.length() > 100 }

    fun sizeOf(id: String): Long = fileFor(id).takeIf { it.isFile }?.length() ?: 0L

    fun graphUrl(baseUrl: String, id: String): String =
        baseUrl.trim().trimEnd('/') + "/$id.graph"

    fun status(baseUrl: String): List<OfflineGraphStatus> =
        MapConfig.OFFLINE_PRESETS.map { preset ->
            OfflineGraphStatus(
                id = preset.id,
                name = preset.name,
                installed = isInstalled(preset.id),
                sizeBytes = sizeOf(preset.id),
                graphUrl = graphUrl(baseUrl, preset.id),
            )
        }

    suspend fun download(id: String, baseUrl: String): Long = withContext(Dispatchers.IO) {
        val url = graphUrl(baseUrl, id)
        val request = Request.Builder()
            .url(url)
            .header("User-Agent", UserAgent.VALUE)
            .get()
            .build()
        val body = try {
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) throw IOException("HTTP ${response.code} for $url")
                response.body?.bytes() ?: throw IOException("Empty graph response from $url")
            }
        } catch (e: IOException) {
            throw e
        } catch (e: Exception) {
            throw IOException(e.message ?: "Graph download failed", e)
        }
        if (body.size < 32 || !String(body, 0, minOf(10, body.size), Charsets.UTF_8).startsWith("TGGGRAPH")) {
            throw IOException("Downloaded file is not a TGG road graph.")
        }
        dir.mkdirs()
        val tmp = File(dir, "$id.graph.tmp")
        tmp.writeBytes(body)
        val target = fileFor(id)
        if (target.exists()) target.delete()
        if (!tmp.renameTo(target)) {
            tmp.delete()
            throw IOException("Could not store road graph for $id")
        }
        target.length()
    }

    fun delete(id: String): Boolean = fileFor(id).delete()

    fun load(id: String): OfflineRoadGraph? {
        val file = fileFor(id)
        if (!file.isFile) return null
        return runCatching { file.bufferedReader(Charsets.UTF_8).use { OfflineRoadGraph.parse(it) } }.getOrNull()
    }

    fun loadAllInstalled(): List<OfflineRoadGraph> =
        MapConfig.OFFLINE_PRESETS.mapNotNull { preset ->
            if (isInstalled(preset.id)) load(preset.id) else null
        }

    /**
     * Tries installed graphs that contain both points and returns the first
     * real road route. Throws OfflineRoutingException when no graph works so
     * the caller can show the honest direct-line fallback notice.
     */
    fun route(
        from: com.tgg.maps.navigation.GeoPoint,
        to: com.tgg.maps.navigation.GeoPoint,
        options: com.tgg.maps.navigation.OfflineRouteOptions,
    ): com.tgg.maps.navigation.Route {
        val graphs = loadAllInstalled()
        if (graphs.isEmpty()) {
            throw com.tgg.maps.navigation.OfflineRoutingException(
                "No regional road graph downloaded. Open Offline and download a road graph first."
            )
        }
        var lastError: Exception? = null
        for (graph in graphs) {
            try {
                return graph.route(from, to, options)
            } catch (e: Exception) {
                lastError = e
            }
        }
        throw com.tgg.maps.navigation.OfflineRoutingException(
            lastError?.message ?: "No downloaded road graph covers this trip."
        )
    }

    companion object {
        const val DIR_NAME = "offline_graphs"
        const val DEFAULT_GRAPH_BASE_URL = "http://10.0.2.2:10080"

        fun defaultClient(): OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .callTimeout(60, TimeUnit.SECONDS)
            .build()
    }
}
