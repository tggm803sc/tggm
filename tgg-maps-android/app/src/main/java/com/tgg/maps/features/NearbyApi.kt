package com.tgg.maps.features

import com.tgg.maps.data.UserAgent
import com.tgg.maps.navigation.GeoPoint
import com.tgg.maps.navigation.Place
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.FormBody
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.IOException
import java.util.Locale
import java.util.concurrent.TimeUnit

/** Nearby business, fuel and EV charging search through free OpenStreetMap Overpass. */
enum class NearbyCategory(val id: String, val label: String, val osmFilter: String) {
    FUEL("fuel", "Gas stations", "[\"amenity\"=\"fuel\"]"),
    EV_CHARGING("charging", "EV charging", "[\"amenity\"=\"charging_station\"]"),
    RESTAURANT("restaurant", "Businesses · Food", "[\"amenity\"~\"restaurant|cafe|fast_food\"]"),
    GROCERY("grocery", "Businesses · Grocery", "[\"shop\"~\"supermarket|convenience\"]");

    companion object {
        fun fromId(raw: String?): NearbyCategory? =
            entries.firstOrNull { it.id == raw?.trim()?.lowercase(Locale.US) }
    }
}

object NearbyOverpass {
    fun buildQuery(
        centerLat: Double,
        centerLon: Double,
        category: NearbyCategory,
        radiusMeters: Int = 4000,
    ): String {
        val r = radiusMeters.coerceIn(200, 20000)
        val lat = String.format(Locale.US, "%.6f", centerLat)
        val lon = String.format(Locale.US, "%.6f", centerLon)
        return "[out:json][timeout:25];(" +
            "node${category.osmFilter}(around:$r,$lat,$lon);" +
            "way${category.osmFilter}(around:$r,$lat,$lon);" +
            ");out center tags 40;"
    }

    fun parse(json: String, fallbackPoint: GeoPoint, category: NearbyCategory? = null): List<Place> {
        return runCatching {
            val root = JSONObject(json)
            val elements = root.optJSONArray("elements") ?: return emptyList()
            val out = ArrayList<Place>(elements.length())
            val seen = HashSet<String>()
            for (i in 0 until elements.length()) {
                val e = elements.optJSONObject(i) ?: continue
                val type = e.optString("type", "node")
                val id = e.optString("id", "")
                val tags = e.optJSONObject("tags") ?: JSONObject()
                var lat = Double.NaN
                var lon = Double.NaN
                if (type == "node") {
                    lat = e.optDouble("lat", Double.NaN)
                    lon = e.optDouble("lon", Double.NaN)
                } else {
                    val center = e.optJSONObject("center")
                    if (center != null) {
                        lat = center.optDouble("lat", Double.NaN)
                        lon = center.optDouble("lon", Double.NaN)
                    }
                }
                if (!lat.isFinite() || !lon.isFinite()) continue
                if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) continue
                val fallbackName = when (tags.optString("amenity")) {
                    "fuel" -> "Gas station"
                    "charging_station" -> "EV charging station"
                    "restaurant" -> "Restaurant"
                    "cafe" -> "Cafe"
                    "fast_food" -> "Fast food"
                    else -> if (tags.has("shop")) "Shop" else "Nearby place"
                }
                val name = tags.optString("name").trim().ifEmpty { tags.optString("brand").trim() }
                    .ifEmpty { fallbackName }
                val house = tags.optString("addr:housenumber").trim()
                val street = tags.optString("addr:street").trim()
                val city = tags.optString("addr:city").trim()
                val addressParts = ArrayList<String>()
                if (house.isNotEmpty() || street.isNotEmpty()) {
                    addressParts.add(listOf(house, street).filter { it.isNotEmpty() }.joinToString(" "))
                }
                if (city.isNotEmpty()) addressParts.add(city)
                val address = addressParts.joinToString(", ").ifEmpty { "Nearby OpenStreetMap place" }
                val key = "$type-$id"
                if (!seen.add(key)) continue
                val placeId = if (id.isBlank()) "osm-$type-${lat},${lon}" else "osm-$type-$id"
                val cat = category?.id
                    ?: tags.optString("amenity").ifBlank { tags.optString("shop").ifBlank { "nearby" } }
                val place = Place(
                    id = placeId,
                    name = name,
                    address = address,
                    point = GeoPoint(lat, lon),
                    category = cat,
                    source = "osm",
                )
                out.add(place)
            }
            out.take(40)
        }.getOrDefault(emptyList())
    }
}

class NearbyApi(
    client: OkHttpClient = defaultClient(),
    private val baseUrl: String = "https://overpass-api.de/api/interpreter",
) {
    private val http = client

    suspend fun search(
        center: GeoPoint,
        category: NearbyCategory,
        radiusMeters: Int = 4000,
    ): List<Place> = withContext(Dispatchers.IO) {
        val query = NearbyOverpass.buildQuery(center.lat, center.lon, category, radiusMeters)
        val body = FormBody.Builder().add("data", query).build()
        val request = Request.Builder()
            .url(baseUrl)
            .header("User-Agent", UserAgent.VALUE)
            .header("Accept", "application/json")
            .post(body)
            .build()
        http.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IOException("HTTP ${response.code}")
            NearbyOverpass.parse(response.body?.string().orEmpty(), center, category)
        }
    }

    companion object {
        fun defaultClient(): OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .callTimeout(40, TimeUnit.SECONDS)
            .build()
    }
}
