package com.tgg.maps.features

import com.tgg.maps.data.UserAgent
import com.tgg.maps.navigation.GeoPoint
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.time.Instant
import java.util.concurrent.TimeUnit

data class TrafficSegment(
    val id: String,
    val roadName: String,
    val speedKph: Int,
    val freeFlowKph: Int,
    val updatedAtMillis: Long,
)

sealed interface TrafficResult {
    data class Live(
        val segments: List<TrafficSegment>,
        val source: String,
        val fetchedAtMillis: Long,
    ) : TrafficResult

    data class Unavailable(val reason: String) : TrafficResult
}

/**
 * Traffic is never invented. An adapter returns Live only when it has a valid,
 * fresh, attributed feed. Otherwise it returns Unavailable with a clear reason.
 */
interface TrafficAdapter {
    val id: String
    suspend fun fetch(routePoints: List<GeoPoint>): TrafficResult
}

class NoTrafficAdapter : TrafficAdapter {
    override val id: String = "none"
    override suspend fun fetch(routePoints: List<GeoPoint>): TrafficResult =
        TrafficResult.Unavailable("No live traffic adapter configured. TGG Maps does not invent traffic data.")
}

/**
 * Optional open data adapter. The operator points it at a feed URL that follows
 * the tgg.maps.traffic.feed.v1 JSON shape. A feed older than 15 minutes is
 * treated as stale and is not shown as live traffic.
 */
class OpenTrafficFeedAdapter(
    client: OkHttpClient = OkHttpClient(),
    private val urlProvider: () -> String = { "" },
    private val nowMillis: () -> Long = { System.currentTimeMillis() },
    private val maxAgeMinutes: Long = 15L,
) : TrafficAdapter {
    override val id: String = "open-feed"
    private val http: OkHttpClient = client.newBuilder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .callTimeout(18, TimeUnit.SECONDS)
        .followRedirects(false)
        .followSslRedirects(false)
        .build()

    override suspend fun fetch(routePoints: List<GeoPoint>): TrafficResult = withContext(Dispatchers.IO) {
        val url = urlProvider().trim()
        if (url.isEmpty()) return@withContext TrafficResult.Unavailable("No live traffic feed URL set.")
        try {
            val request = Request.Builder()
                .url(url)
                .header("User-Agent", UserAgent.VALUE)
                .header("Accept", "application/json")
                .get()
                .build()
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    return@withContext TrafficResult.Unavailable("Traffic feed HTTP ${response.code}. No live traffic shown.")
                }
                val now = nowMillis()
                val root = JSONObject(response.body?.string().orEmpty())
                val source = root.optString("source").trim()
                if (source.isBlank() || source.length > 160 || source.any { it.isISOControl() }) {
                    return@withContext TrafficResult.Unavailable("Traffic feed has no valid attribution. No live traffic shown.")
                }
                val feedUpdated = parseTimeMillis(root.opt("updated_at"))
                if (root.has("updated_at") && feedUpdated == null) {
                    return@withContext TrafficResult.Unavailable("Traffic feed has an invalid timestamp. No live traffic shown.")
                }
                if (feedUpdated != null) {
                    val ageMs = now - feedUpdated
                    if (ageMs > maxAgeMinutes * 60_000L || ageMs < -5 * 60_000L) {
                        return@withContext TrafficResult.Unavailable("Traffic feed is stale or has a bad clock. No live traffic shown.")
                    }
                }
                val arr = root.optJSONArray("segments")
                    ?: return@withContext TrafficResult.Unavailable("Traffic feed has no segments. No live traffic shown.")
                val segments = ArrayList<TrafficSegment>(arr.length())
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val speed = o.optInt("speed_kph", -1)
                    val freeFlow = o.optInt("free_flow_kph", -1)
                    if (speed !in 0..200 || freeFlow !in 1..200) continue
                    val segmentUpdated = parseTimeMillis(o.opt("updated_at"))
                    if (o.has("updated_at") && segmentUpdated == null) continue
                    val updated = segmentUpdated ?: feedUpdated ?: continue
                    val ageMs = now - updated
                    if (ageMs > maxAgeMinutes * 60_000L || ageMs < -5 * 60_000L) continue
                    segments.add(
                        TrafficSegment(
                            id = o.optString("id", "seg-$i"),
                            roadName = o.optString("road"),
                            speedKph = speed,
                            freeFlowKph = freeFlow,
                            updatedAtMillis = updated,
                        )
                    )
                }
                if (segments.isEmpty()) {
                    TrafficResult.Unavailable("Traffic feed is stale or has no valid segments. No live traffic shown.")
                } else {
                    TrafficResult.Live(segments, source, now)
                }
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            TrafficResult.Unavailable("Traffic feed unavailable (${error.javaClass.simpleName}). No live traffic shown.")
        }
    }

    companion object {
        fun parseTimeMillis(value: Any?): Long? {
            return when (value) {
                is Number -> value.toLong().takeIf { it > 0L }
                is String -> {
                    val raw = value.trim()
                    if (raw.isEmpty()) return null
                    (raw.toLongOrNull() ?: runCatching { Instant.parse(raw).toEpochMilli() }.getOrNull())?.takeIf { it > 0L }
                }
                else -> null
            }
        }
    }
}

class TrafficService(private val adapters: List<TrafficAdapter> = listOf(NoTrafficAdapter())) {
    suspend fun fetch(routePoints: List<GeoPoint>): TrafficResult {
        var lastReason = "No live traffic adapter configured. TGG Maps does not invent traffic data."
        for (adapter in adapters) {
            when (val result = adapter.fetch(routePoints)) {
                is TrafficResult.Live -> return result
                is TrafficResult.Unavailable -> lastReason = result.reason
            }
        }
        return TrafficResult.Unavailable(lastReason)
    }
}
