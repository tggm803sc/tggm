package com.tgg.maps.navigation

import java.util.Calendar
import java.util.Locale
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sqrt

data class GeoPoint(val lat: Double, val lon: Double)

object GeoMath {
    private const val EARTH_RADIUS_M = 6371000.0
    private const val METERS_PER_DEG_LAT = 110540.0
    private const val METERS_PER_DEG_LON = 111320.0

    fun haversineMeters(a: GeoPoint, b: GeoPoint): Double {
        val lat1 = Math.toRadians(a.lat)
        val lat2 = Math.toRadians(b.lat)
        val dLat = lat2 - lat1
        val dLon = Math.toRadians(b.lon - a.lon)
        val h = kotlin.math.sin(dLat / 2) * kotlin.math.sin(dLat / 2) +
            cos(lat1) * cos(lat2) * kotlin.math.sin(dLon / 2) * kotlin.math.sin(dLon / 2)
        return 2 * EARTH_RADIUS_M * asin(sqrt(h.coerceIn(0.0, 1.0)))
    }

    fun bearingDegrees(a: GeoPoint, b: GeoPoint): Double {
        val lat1 = Math.toRadians(a.lat)
        val lat2 = Math.toRadians(b.lat)
        val dLon = Math.toRadians(b.lon - a.lon)
        val y = kotlin.math.sin(dLon) * cos(lat2)
        val x = cos(lat1) * kotlin.math.sin(lat2) - kotlin.math.sin(lat1) * cos(lat2) * cos(dLon)
        val deg = Math.toDegrees(atan2(y, x))
        return (deg + 360.0) % 360.0
    }

    /**
     * Approximate distance from [p] to the line segment [a]-[b] using an
     * equirectangular projection centered on [p] with cos(lat) longitude scaling.
     */
    fun distancePointToSegmentMeters(p: GeoPoint, a: GeoPoint, b: GeoPoint): Double {
        val latRad = Math.toRadians(p.lat)
        val lonScale = METERS_PER_DEG_LON * cos(latRad)
        val ax = (a.lon - p.lon) * lonScale
        val ay = (a.lat - p.lat) * METERS_PER_DEG_LAT
        val bx = (b.lon - p.lon) * lonScale
        val by = (b.lat - p.lat) * METERS_PER_DEG_LAT
        val dx = bx - ax
        val dy = by - ay
        val lenSq = dx * dx + dy * dy
        val t = if (lenSq < 1e-9) 0.0 else (-(ax * dx + ay * dy) / lenSq).coerceIn(0.0, 1.0)
        val cx = ax + t * dx
        val cy = ay + t * dy
        return sqrt(cx * cx + cy * cy)
    }

    fun formatDistance(meters: Double): String {
        val safe = if (meters.isFinite()) maxOf(0.0, meters) else 0.0
        return if (safe < 1000.0) {
            "${safe.roundToInt()} m"
        } else {
            String.format(Locale.US, "%.1f km", safe / 1000.0)
        }
    }

    fun formatDuration(seconds: Double): String {
        val safe = if (seconds.isFinite()) maxOf(0.0, seconds) else 0.0
        val totalMinutes = (safe / 60.0).roundToInt()
        return if (totalMinutes < 60) {
            "$totalMinutes min"
        } else {
            val h = totalMinutes / 60
            val m = totalMinutes % 60
            if (m == 0) "$h h" else "$h h $m min"
        }
    }

    fun formatEta(seconds: Double, nowMillis: Long = System.currentTimeMillis()): String {
        val cal = Calendar.getInstance()
        cal.timeInMillis = nowMillis
        val add = if (seconds.isFinite()) maxOf(0.0, seconds) else 0.0
        cal.add(Calendar.SECOND, add.roundToInt())
        return String.format(Locale.US, "%02d:%02d", cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE))
    }

    fun compassPoint(degrees: Double): String {
        val dirs = arrayOf("N", "NE", "E", "SE", "S", "SW", "W", "NW")
        val norm = ((degrees % 360.0) + 360.0) % 360.0
        val idx = ((norm + 22.5) / 45.0).toInt() % 8
        return dirs[idx]
    }
}
