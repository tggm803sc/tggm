package com.tgg.maps.features

import com.tgg.maps.navigation.GeoPoint
import com.tgg.maps.navigation.Place
import org.json.JSONObject
import java.net.URLDecoder
import java.net.URLEncoder

/**
 * Bridge between TGG Maps and the other TGG apps (TGG World, TGG OS, TGG Phone,
 * TGG Watch). It shares a destination link or a small trip summary only. It
 * never reads or changes TGG World saves and never includes private history or
 * credentials.
 */
data class EcosystemShare(
    val schema: String = "tgg.maps.share.v1",
    val kind: String,
    val title: String,
    val lat: Double?,
    val lon: Double?,
    val text: String,
    val createdAtMillis: Long,
)

object EcosystemBridge {
    const val DEEP_LINK_SCHEME = "tggmaps"
    const val SHARE_SCHEMA = "tgg.maps.share.v1"

    fun targets(): List<String> = listOf("tgg-world", "tgg-os", "tgg-phone", "tgg-watch")

    fun buildNavigationDeepLink(place: Place): String {
        val name = URLEncoder.encode(place.name, "UTF-8").replace("+", "%20")
        return String.format(
            java.util.Locale.US,
            "%s://navigate?lat=%.6f&lon=%.6f&name=%s",
            DEEP_LINK_SCHEME,
            place.point.lat,
            place.point.lon,
            name,
        )
    }

    fun parseNavigationDeepLink(uri: String): Place? {
        val raw = uri.trim()
        if (raw.length > 4096 || '#' in raw || raw.any { it.isISOControl() }) return null
        val prefix = "$DEEP_LINK_SCHEME://"
        if (!raw.startsWith(prefix, ignoreCase = true)) return null
        val rest = raw.substring(prefix.length)
        val path = rest.substringBefore('?')
        if (path != "navigate" && path != "route") return null
        val query = rest.substringAfter('?', "")
        val params = HashMap<String, String>()
        for (pair in query.split('&')) {
            if (pair.isEmpty()) continue
            if ('=' !in pair) return null
            val key = pair.substringBefore('=').lowercase(java.util.Locale.US)
            val value = pair.substringAfter('=', "")
            if (key in params) return null
            val decoded = runCatching { URLDecoder.decode(value, "UTF-8") }.getOrNull() ?: return null
            if (decoded.any { it.isISOControl() }) return null
            params[key] = decoded
        }
        val lat = params["lat"]?.toDoubleOrNull() ?: return null
        val lon = params["lon"]?.toDoubleOrNull() ?: return null
        if (!lat.isFinite() || !lon.isFinite()) return null
        if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) return null
        val name = params["name"]?.trim().orEmpty().ifEmpty { "Shared destination" }
        return Place(
            id = String.format(java.util.Locale.US, "deep-link-%.6f,%.6f", lat, lon),
            name = name,
            address = params["address"]?.trim().orEmpty().ifEmpty { "Shared from TGG app" },
            point = GeoPoint(lat, lon),
            category = "shared",
            source = "tgg-bridge",
        )
    }

    fun buildSharePayload(
        kind: String,
        destination: Place?,
        routeDistanceMeters: Double?,
        routeDurationSeconds: Double?,
        routeSource: String?,
        profile: String,
        nowMillis: Long = System.currentTimeMillis(),
    ): String {
        val cleanKind = kind.trim().lowercase(java.util.Locale.US)
        val text = StringBuilder()
        text.append("TGG Maps ").append(profile.ifBlank { "driving" }).append(" trip")
        destination?.let { text.append(" to ").append(it.name) }
        if (routeDistanceMeters != null && routeDistanceMeters.isFinite() && routeDistanceMeters >= 0) {
            text.append(String.format(java.util.Locale.US, ": %.0f m", routeDistanceMeters))
        }
        if (routeDurationSeconds != null && routeDurationSeconds.isFinite() && routeDurationSeconds >= 0) {
            text.append(String.format(java.util.Locale.US, ", %.0f s", routeDurationSeconds))
        }
        if (!routeSource.isNullOrBlank()) text.append(", source ").append(routeSource)
        text.append(". For: ").append(targets().joinToString(", "))
        val obj = JSONObject()
            .put("schema", SHARE_SCHEMA)
            .put("kind", cleanKind.ifEmpty { "trip" })
            .put("title", destination?.name ?: "TGG Maps trip")
            .put("text", text.toString())
            .put("profile", profile.ifBlank { "driving" })
            .put("created_at_ms", nowMillis)
            .put("targets", targets().joinToString(","))
        if (destination != null) {
            obj.put("lat", destination.point.lat)
            obj.put("lon", destination.point.lon)
        }
        return obj.toString()
    }
}
