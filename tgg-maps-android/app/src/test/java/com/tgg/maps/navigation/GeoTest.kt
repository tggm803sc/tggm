package com.tgg.maps.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.Locale

class GeoTest {
    private val chester = GeoPoint(34.7049, -81.2143)
    private val charlotte = GeoPoint(35.2270, -80.8380)

    @Test
    fun haversineChesterToCharlotteIsAbout67Km() {
        val d = GeoMath.haversineMeters(chester, charlotte)
        assertTrue("Expected 55-75 km but got $d", d in 55_000.0..75_000.0)
    }

    @Test
    fun haversineIsZeroForSamePoint() {
        assertEquals(0.0, GeoMath.haversineMeters(chester, chester), 1e-6)
    }

    @Test
    fun distancePointToSegmentIsZeroOnSegment() {
        val a = GeoPoint(34.70, -81.21)
        val b = GeoPoint(34.70, -81.20)
        val mid = GeoPoint(34.70, -81.205)
        assertEquals(0.0, GeoMath.distancePointToSegmentMeters(mid, a, b), 1.0)
    }

    @Test
    fun distancePointToSegmentMeasuresOffsetInMeters() {
        val a = GeoPoint(34.70, -81.21)
        val b = GeoPoint(34.70, -81.20)
        val offset = GeoPoint(34.701, -81.205)
        val d = GeoMath.distancePointToSegmentMeters(offset, a, b)
        // 0.001 degrees of latitude is about 111 m.
        assertTrue("Expected about 111 m but got $d", d in 105.0..117.0)
    }

    @Test
    fun distancePointToSegmentClampsToEndpoints() {
        val a = GeoPoint(34.70, -81.21)
        val b = GeoPoint(34.70, -81.20)
        val beyond = GeoPoint(34.70, -81.19)
        val d = GeoMath.distancePointToSegmentMeters(beyond, a, b)
        val expected = GeoMath.haversineMeters(beyond, b)
        assertEquals(expected, d, 5.0)
    }

    @Test
    fun bearingAndCompassPoints() {
        val north = GeoMath.bearingDegrees(GeoPoint(34.70, -81.21), GeoPoint(34.71, -81.21))
        assertEquals(0.0, north, 1.0)
        val east = GeoMath.bearingDegrees(GeoPoint(34.70, -81.21), GeoPoint(34.70, -81.20))
        assertTrue("Expected near 90 but got $east", east in 85.0..95.0)
        assertEquals("N", GeoMath.compassPoint(0.0))
        assertEquals("N", GeoMath.compassPoint(350.0))
        assertEquals("E", GeoMath.compassPoint(90.0))
        assertEquals("SE", GeoMath.compassPoint(135.0))
        assertEquals("SW", GeoMath.compassPoint(225.0))
    }

    @Test
    fun formatDistanceAndDuration() {
        assertEquals("350 m", GeoMath.formatDistance(350.0))
        assertEquals("1.2 km", GeoMath.formatDistance(1234.0))
        assertEquals("0 m", GeoMath.formatDistance(-5.0))
        assertEquals("4 min", GeoMath.formatDuration(240.0))
        assertEquals("1 h 5 min", GeoMath.formatDuration(3900.0))
        assertEquals("2 h", GeoMath.formatDuration(7200.0))
    }

    @Test
    fun formatEtaAddsSecondsToLocalClock() {
        val now = 1_700_000_000_000L
        val cal = Calendar.getInstance().apply { timeInMillis = now }
        val expectedZero = String.format(
            Locale.US, "%02d:%02d",
            cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE)
        )
        assertEquals(expectedZero, GeoMath.formatEta(0.0, now))
        val eta = GeoMath.formatEta(3600.0, now)
        assertTrue(Regex("^\\d{2}:\\d{2}$").matches(eta))
        cal.add(Calendar.HOUR_OF_DAY, 1)
        val expectedHour = String.format(
            Locale.US, "%02d:%02d",
            cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE)
        )
        assertEquals(expectedHour, eta)
    }
}
