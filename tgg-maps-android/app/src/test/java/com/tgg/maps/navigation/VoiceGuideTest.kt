package com.tgg.maps.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceGuideTest {
    private val route = Route(
        points = listOf(GeoPoint(34.700, -81.210), GeoPoint(34.750, -81.210)),
        steps = listOf(
            RouteStep("Turn right onto Saluda Road", "turn", 500.0, 40.0, GeoPoint(34.720, -81.210)),
            RouteStep("Arrive at your destination", "arrive", 0.0, 0.0, GeoPoint(34.750, -81.210))
        ),
        distanceMeters = 5500.0,
        durationSeconds = 300.0
    )

    private fun snapshot(
        distanceToNext: Double,
        stepIndex: Int = 0,
        arrived: Boolean = false,
        remaining: Double = 5500.0
    ) = NavigationSnapshot(
        distanceRemainingMeters = if (arrived) 0.0 else remaining,
        distanceToNextStepMeters = distanceToNext,
        currentStepIndex = stepIndex,
        instruction = route.steps[stepIndex].instruction,
        offRoute = false,
        offRouteCount = 0,
        shouldReroute = false,
        distanceFromRouteMeters = 0.0,
        arrived = arrived,
        progress = if (arrived) 1f else 0.2f
    )

    @Test
    fun noCueWhenFarFromStep() {
        val guide = VoiceGuide()
        assertNull(guide.nextCue(snapshot(800.0), route))
    }

    @Test
    fun earlyCueThenNowCueThenDedupe() {
        val guide = VoiceGuide()
        val early = guide.nextCue(snapshot(250.0), route)
        assertTrue(early!!.startsWith("In 250 m, turn right onto Saluda Road"))
        assertNull("Early cue must not repeat", guide.nextCue(snapshot(240.0), route))

        val now = guide.nextCue(snapshot(50.0), route)
        assertTrue(now!!.startsWith("In 50 m, turn right onto Saluda Road"))
        assertNull("Now cue must not repeat", guide.nextCue(snapshot(40.0), route))
    }

    @Test
    fun nextStepGetsItsOwnCue() {
        val guide = VoiceGuide()
        guide.nextCue(snapshot(250.0, stepIndex = 0), route)
        val next = guide.nextCue(snapshot(200.0, stepIndex = 1), route)
        assertTrue(next!!.contains("arrive at your destination", ignoreCase = true))
    }

    @Test
    fun arrivalAnnouncedOnce() {
        val guide = VoiceGuide()
        val first = guide.nextCue(snapshot(0.0, stepIndex = 1, arrived = true), route)
        assertEquals("You have arrived at your destination", first)
        assertNull(guide.nextCue(snapshot(0.0, stepIndex = 1, arrived = true), route))
    }

    @Test
    fun resetAllowsCuesAgain() {
        val guide = VoiceGuide()
        guide.nextCue(snapshot(250.0), route)
        assertNull(guide.nextCue(snapshot(250.0), route))
        guide.reset()
        assertTrue(guide.nextCue(snapshot(250.0), route)!!.startsWith("In 250 m"))
    }

    @Test
    fun lowDistanceUsesPlainInstruction() {
        val guide = VoiceGuide()
        val cue = guide.nextCue(snapshot(10.0), route)
        assertEquals("Turn right onto Saluda Road", cue)
    }
}
