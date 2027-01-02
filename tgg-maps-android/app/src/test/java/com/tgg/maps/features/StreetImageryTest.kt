package com.tgg.maps.features

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GpsPolicyAndStreetImageryTest {
    @Test
    fun streetImageryConfigAndUrls() {
        assertFalse(StreetImagery.isConfigured("  "))
        assertTrue(StreetImagery.isConfigured("abc123"))
        val off = StreetImagery.config("", true)
        assertFalse(off.configured)
        assertTrue(off.statusText.contains("Mapillary token"))
        val ready = StreetImagery.config(" tok ", true)
        assertTrue(ready.configured)
        assertEquals("tok", ready.token)
        assertTrue(ready.statusText.contains("CC BY-SA 4.0"))

        val tj = StreetImagery.tileJsonUrl("a b")
        assertTrue(tj.startsWith("https://tiles.mapillary.com/"))
        assertTrue(tj.endsWith("access_token=a+b") || tj.endsWith("access_token=a%20b"))
        val url = StreetImagery.photoSearchUrl(34.7049, -81.2143)
        assertTrue(url.contains("lat=34.704900"))
        assertTrue(url.contains("lng=-81.214300"))
        assertTrue(url.contains("z=17"))
        assertFalse(url.contains("token"))
        assertTrue(StreetImagery.ATTRIBUTION.contains("CC BY-SA"))
    }

    @Test
    fun gpsPolicyIsBatteryAware() {
        val p = GpsPolicy()
        val idle = p.policyFor(navigationActive = false, speedMetersPerSecond = 0.0, batterySaver = false, stationaryFixes = 3)
        val nearby = p.policyFor(navigationActive = false, speedMetersPerSecond = 0.0, batterySaver = false, stationaryFixes = 0)
        val saver = p.policyFor(navigationActive = true, speedMetersPerSecond = 10.0, batterySaver = true, stationaryFixes = 0)
        val stopped = p.policyFor(navigationActive = true, speedMetersPerSecond = 0.0, batterySaver = false, stationaryFixes = 4)
        val slow = p.policyFor(navigationActive = true, speedMetersPerSecond = 3.0, batterySaver = false, stationaryFixes = 0)
        val driving = p.policyFor(navigationActive = true, speedMetersPerSecond = 15.0, batterySaver = false, stationaryFixes = 0)

        assertEquals(30_000L, idle.minTimeMs)
        assertEquals(10_000L, nearby.minTimeMs)
        assertEquals(3_000L, saver.minTimeMs)
        assertEquals(5_000L, stopped.minTimeMs)
        assertEquals(2_000L, slow.minTimeMs)
        assertEquals(1_000L, driving.minTimeMs)
        assertTrue(idle.minTimeMs > nearby.minTimeMs)
        assertTrue(nearby.minTimeMs > driving.minTimeMs)
        assertTrue(idle.minDistanceMeters > driving.minDistanceMeters)
        assertEquals(1f, driving.minDistanceMeters, 0.001f)
    }
}
