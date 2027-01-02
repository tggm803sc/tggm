package com.tgg.maps.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NavigationEngineTest {
    // Roughly a 5.5 km route heading north.
    private val route = Route(
        points = listOf(
            GeoPoint(34.700, -81.210),
            GeoPoint(34.715, -81.210),
            GeoPoint(34.730, -81.210),
            GeoPoint(34.750, -81.210)
        ),
        steps = listOf(
            RouteStep("Start on Main Street", "depart", 1600.0, 120.0, GeoPoint(34.700, -81.210)),
            RouteStep("Turn right onto Saluda Road", "turn", 1600.0, 120.0, GeoPoint(34.715, -81.210)),
            RouteStep("Turn left onto Center Street", "turn", 2300.0, 150.0, GeoPoint(34.730, -81.210)),
            RouteStep("Arrive at your destination", "arrive", 0.0, 0.0, GeoPoint(34.750, -81.210))
        ),
        distanceMeters = 5500.0,
        durationSeconds = 390.0
    )

    @Test
    fun onRouteSnapshotReportsInstructionAndProgress() {
        val engine = NavigationEngine()
        val snap = engine.onLocation(GeoPoint(34.715, -81.210), route, 1)
        assertFalse(snap.arrived)
        assertFalse(snap.offRoute)
        assertFalse(snap.shouldReroute)
        assertEquals(0, snap.offRouteCount)
        assertEquals("Turn right onto Saluda Road", snap.instruction)
        assertEquals(1, snap.currentStepIndex)
        assertTrue("Progress should be about one third but was ${snap.progress}", snap.progress in 0.25f..0.45f)
        assertTrue("Remaining should be about 3.8 km but was ${snap.distanceRemainingMeters}",
            snap.distanceRemainingMeters in 3500.0..4200.0)
    }

    @Test
    fun offRouteRequiresThreeConsecutiveFixesBeforeReroute() {
        val engine = NavigationEngine()
        val off = GeoPoint(34.715, -81.2125) // about 230 m west of the route
        val s1 = engine.onLocation(off, route, 1)
        assertTrue(s1.offRoute)
        assertEquals(1, s1.offRouteCount)
        assertFalse(s1.shouldReroute)
        assertTrue(s1.distanceFromRouteMeters > 100.0)

        val s2 = engine.onLocation(off, route, 1)
        assertEquals(2, s2.offRouteCount)
        assertFalse(s2.shouldReroute)

        val s3 = engine.onLocation(off, route, 1)
        assertEquals(3, s3.offRouteCount)
        assertTrue(s3.shouldReroute)

        // Returning to the route clears the off-route state.
        val back = engine.onLocation(GeoPoint(34.715, -81.210), route, 1)
        assertFalse(back.offRoute)
        assertFalse(back.shouldReroute)
        assertEquals(0, back.offRouteCount)

        // Repeating the same on-route fix keeps the count at zero.
        val backAgain = engine.onLocation(GeoPoint(34.716, -81.210), route, 1)
        assertFalse(backAgain.offRoute)
        assertEquals(0, backAgain.offRouteCount)
    }

    @Test
    fun arrivalDetectedWithin25Meters() {
        val engine = NavigationEngine()
        val snap = engine.onLocation(GeoPoint(34.7500, -81.2100), route, 2)
        assertTrue(snap.arrived)
        assertFalse(snap.offRoute)
        assertFalse(snap.shouldReroute)
        assertEquals(0, snap.offRouteCount)
        assertEquals(1f, snap.progress, 0.001f)
        assertTrue(snap.distanceRemainingMeters <= 25.0)
    }

    @Test
    fun offRouteCountResetsOnReset() {
        val engine = NavigationEngine()
        val off = GeoPoint(34.715, -81.2125)
        engine.onLocation(off, route, 1)
        engine.onLocation(off, route, 1)
        engine.reset()
        val snap = engine.onLocation(off, route, 1)
        assertEquals(1, snap.offRouteCount)
        assertFalse(snap.shouldReroute)
    }

    @Test
    fun stepIndexIsClampedAndFallbackInstructionUsed() {
        val engine = NavigationEngine()
        val routeNoSteps = Route(
            points = listOf(GeoPoint(34.700, -81.210), GeoPoint(34.710, -81.210)),
            steps = emptyList(),
            distanceMeters = 1110.0,
            durationSeconds = 60.0
        )
        val snap = engine.onLocation(GeoPoint(34.705, -81.210), routeNoSteps, 5)
        assertEquals(0, snap.currentStepIndex)
        assertEquals("Continue on route", snap.instruction)
        assertFalse(snap.arrived)

        val high = engine.onLocation(GeoPoint(34.720, -81.210), route, 99)
        assertEquals(3, high.currentStepIndex)
    }
}
