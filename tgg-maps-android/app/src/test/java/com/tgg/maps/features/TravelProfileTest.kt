package com.tgg.maps.features

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TravelProfileTest {
    @Test
    fun endpointsAndSpeeds() {
        assertEquals("https://router.project-osrm.org", TravelProfile.DRIVING.osrmBaseUrl())
        assertEquals("https://routing.openstreetmap.de/routed-foot", TravelProfile.WALKING.osrmBaseUrl())
        assertEquals("https://routing.openstreetmap.de/routed-bike", TravelProfile.CYCLING.osrmBaseUrl())
        assertEquals("https://router.project-osrm.org", TravelProfile.TRUCK.osrmBaseUrl())
        assertTrue(TravelProfile.entries.all { it.osrmProfile() == "driving" })
        assertEquals(50, TravelProfile.DRIVING.defaultSpeedKph())
        assertEquals(5, TravelProfile.WALKING.defaultSpeedKph())
        assertEquals(15, TravelProfile.CYCLING.defaultSpeedKph())
        assertEquals(40, TravelProfile.TRUCK.defaultSpeedKph())
    }

    @Test
    fun highwayAccessRules() {
        assertTrue(TravelProfile.DRIVING.canUseHighway("motorway"))
        assertFalse(TravelProfile.DRIVING.canUseHighway("footway"))
        assertTrue(TravelProfile.TRUCK.canUseHighway("trunk"))
        assertTrue(TravelProfile.WALKING.canUseHighway("footway"))
        assertFalse(TravelProfile.WALKING.canUseHighway("motorway"))
        assertFalse(TravelProfile.WALKING.canUseHighway("trunk"))
        assertTrue(TravelProfile.CYCLING.canUseHighway("cycleway"))
        assertFalse(TravelProfile.CYCLING.canUseHighway("motorway"))
        assertTrue(TravelProfile.CYCLING.canUseHighway("residential"))
    }

    @Test
    fun onewayAndParsing() {
        assertTrue(TravelProfile.DRIVING.allowsOneway)
        assertTrue(TravelProfile.TRUCK.allowsOneway)
        assertFalse(TravelProfile.WALKING.allowsOneway)
        assertFalse(TravelProfile.CYCLING.allowsOneway)
        assertEquals(TravelProfile.WALKING, TravelProfile.fromId("Walking"))
        assertEquals(TravelProfile.DRIVING, TravelProfile.fromId("unknown"))
        assertEquals(TravelProfile.DRIVING, TravelProfile.fromId(null))
    }
}
