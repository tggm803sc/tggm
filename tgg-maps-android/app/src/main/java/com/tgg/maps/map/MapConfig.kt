package com.tgg.maps.map

import com.tgg.maps.navigation.GeoPoint

object MapConfig {
    // OpenFreeMap serves free OpenStreetMap vector tiles with no API key.
    const val STYLE_URL = "https://tiles.openfreemap.org/styles/liberty"

    val CHESTER_CENTER = GeoPoint(34.7049, -81.2143)
    const val DEFAULT_ZOOM = 12.5
    const val NAV_ZOOM = 17.0
    const val NAV_TILT = 55.0

    data class OfflinePreset(
        val id: String,
        val name: String,
        val center: GeoPoint,
        val spanDegrees: Double,
        val minZoom: Double = 8.0,
        val maxZoom: Double = 15.0,
    )

    val OFFLINE_PRESETS = listOf(
        OfflinePreset("chester", "Chester County", GeoPoint(34.705, -81.213), 0.30),
        OfflinePreset("rockhill", "Rock Hill", GeoPoint(34.930, -81.030), 0.24),
        OfflinePreset("fortmill", "Fort Mill", GeoPoint(35.030, -80.940), 0.18),
        OfflinePreset("charlotte", "Charlotte", GeoPoint(35.227, -80.840), 0.34),
    )
}
