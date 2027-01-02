package com.tgg.maps.features

import java.net.URLEncoder
import java.util.Locale

/**
 * Optional street-level imagery. TGG Maps does not ship or scrape imagery.
 * It links to Mapillary (open, free developer token, CC BY-SA 4.0 imagery).
 * Without a token the feature stays off and says why.
 */
data class StreetImageryConfig(
    val token: String = "",
    val enabled: Boolean = false,
) {
    val configured: Boolean get() = enabled && token.isNotBlank()

    val attribution: String get() = "Mapillary · CC BY-SA 4.0"

    val statusText: String
        get() = when {
            configured -> "Street imagery ready. Mapillary attribution: $attribution"
            token.isBlank() -> "Street imagery off. Add a free Mapillary token in Settings to turn it on."
            else -> "Street imagery is configured but switched off."
        }
}

object StreetImagery {
    const val ATTRIBUTION = "Mapillary · CC BY-SA 4.0"
    const val TILEJSON_BASE = "https://tiles.mapillary.com/maps/vtp/mly1_public/2/tiles.json"

    fun isConfigured(token: String): Boolean = token.trim().isNotEmpty()

    fun normalizedToken(token: String): String = token.trim()

    /** MapLibre vector source URL for Mapillary public map features. */
    fun tileJsonUrl(token: String): String =
        "$TILEJSON_BASE?access_token=" + URLEncoder.encode(normalizedToken(token), "UTF-8")

    /** Opens the Mapillary web viewer at the point, focused on street photos. */
    fun photoSearchUrl(lat: Double, lon: Double, zoom: Int = 17): String {
        val z = zoom.coerceIn(1, 21)
        return String.format(Locale.US, "https://www.mapillary.com/app/?lat=%.6f&lng=%.6f&z=%d&focus=photo", lat, lon, z)
    }

    fun config(token: String, enabled: Boolean): StreetImageryConfig =
        StreetImageryConfig(normalizedToken(token), enabled)
}
