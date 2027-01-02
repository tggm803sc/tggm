package com.tgg.maps.data

import com.tgg.maps.features.TravelProfile
import com.tgg.maps.navigation.GeoPoint
import com.tgg.maps.navigation.Place
import com.tgg.maps.navigation.Route
import com.tgg.maps.navigation.RouteParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import java.util.concurrent.TimeUnit

object UserAgent {
    const val VALUE = "TGG-Maps-2027/1.0 (Android; OSM navigation app)"
}

/**
 * Free, open-source geocoding (OpenStreetMap Nominatim) and routing.
 *
 * Driving and truck use the public OSRM demo endpoint. Walking and cycling
 * use the free FOSSGIS OpenStreetMap routing endpoints. No API key is needed.
 * Uses a descriptive User-Agent as requested by the OSM usage policy.
 */
class NavigationApi(
    private val client: OkHttpClient = defaultClient(),
    private val nominatimBaseUrl: String = "https://nominatim.openstreetmap.org",
    private val osrmBaseUrl: String? = null,
) {
    suspend fun searchPlaces(query: String): List<Place> = withContext(Dispatchers.IO) {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) return@withContext emptyList()
        val url = nominatimBaseUrl.trimEnd('/') +
            "/search?format=jsonv2&addressdetails=0&limit=8&q=" +
            java.net.URLEncoder.encode(trimmed, "UTF-8").replace("+", "%20")
        val request = Request.Builder()
            .url(url)
            .header("User-Agent", UserAgent.VALUE)
            .header("Accept", "application/json")
            .get()
            .build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IOException("HTTP ${response.code}")
            RouteParser.parseNominatim(response.body?.string().orEmpty())
        }
    }

    suspend fun route(
        from: GeoPoint,
        to: GeoPoint,
        profile: TravelProfile = TravelProfile.DRIVING,
        avoidTolls: Boolean = false,
        alternatives: Boolean = false,
    ): Route = withContext(Dispatchers.IO) {
        val coordinates = "${from.lon},${from.lat};${to.lon},${to.lat}"
        val base = osrmBaseUrl?.trimEnd('/') ?: profile.osrmBaseUrl().trimEnd('/')
        val url = base +
            "/route/v1/${profile.osrmProfile()}/$coordinates" +
            "?overview=full&geometries=geojson&steps=true&alternatives=" +
            (if (alternatives) "true" else "false") +
            (if (avoidTolls && profile.usesCarRoads) "&exclude=toll" else "")
        val request = Request.Builder()
            .url(url)
            .header("User-Agent", UserAgent.VALUE)
            .header("Accept", "application/json")
            .get()
            .build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IOException("HTTP ${response.code}")
            val route = RouteParser.parseOsrm(response.body?.string().orEmpty())
                ?: throw IOException("No route found")
            route.copy(
                profile = profile.id,
                avoidsTolls = avoidTolls,
                alternatives = route.alternatives.map {
                    it.copy(profile = profile.id, avoidsTolls = avoidTolls)
                },
            )
        }
    }

    companion object {
        fun defaultClient(): OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .callTimeout(30, TimeUnit.SECONDS)
            .build()
    }
}
