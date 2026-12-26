package com.tgg.maps.navigation

import kotlin.math.max

class NavigationEngine(
    val offRouteThresholdMeters: Double = 40.0,
    val offRouteConfirmCount: Int = 3
) {
    private var offRouteCount: Int = 0

    private data class Nearest(
        val distanceMeters: Double,
        val alongMeters: Double,
        val segmentIndex: Int
    )

    fun reset() {
        offRouteCount = 0
    }

    fun onLocation(location: GeoPoint, route: Route, currentStepIndex: Int): NavigationSnapshot {
        val steps = route.steps
        val idx = currentStepIndex.coerceIn(0, max(0, steps.size - 1))
        val instruction = steps.getOrNull(idx)?.instruction?.takeIf { it.isNotBlank() } ?: "Continue on route"
        val destination = route.points.lastOrNull() ?: steps.lastOrNull()?.location ?: location
        val distanceToDestination = GeoMath.haversineMeters(location, destination)

        var totalLength = 0.0
        val cumulative = DoubleArray(max(0, route.points.size - 1))
        for (i in 0 until route.points.size - 1) {
            cumulative[i] = totalLength
            totalLength += GeoMath.haversineMeters(route.points[i], route.points[i + 1])
        }

        var nearest = Nearest(Double.MAX_VALUE, 0.0, 0)
        if (route.points.size >= 2) {
            for (i in 0 until route.points.size - 1) {
                val a = route.points[i]
                val b = route.points[i + 1]
                val d = GeoMath.distancePointToSegmentMeters(location, a, b)
                if (d < nearest.distanceMeters) {
                    val segLen = GeoMath.haversineMeters(a, b)
                    // Approximate the fraction along the segment by projecting onto it.
                    val segProj = GeoMath.distancePointToSegmentMeters(
                        a,
                        location,
                        b
                    ).coerceAtMost(segLen)
                    val along = cumulative[i] + (if (segLen > 0.0) {
                        val t = projectionFraction(location, a, b)
                        t * segLen
                    } else 0.0)
                    nearest = Nearest(d, along, i)
                }
            }
        }

        val distanceFromRoute = if (route.points.size >= 2) nearest.distanceMeters else 0.0
        val remaining = when {
            route.points.size >= 2 -> max(0.0, totalLength - nearest.alongMeters)
            steps.isNotEmpty() -> steps.drop(idx).sumOf { max(0.0, it.distanceMeters) }
            else -> distanceToDestination
        }
        val arrived = distanceToDestination <= ARRIVAL_METERS || (route.points.size >= 2 && remaining <= ARRIVAL_METERS)

        val step = steps.getOrNull(idx)
        val distanceToNextStep = when {
            arrived -> 0.0
            step != null -> GeoMath.haversineMeters(location, step.location)
            else -> distanceToDestination
        }

        val offRouteNow = !arrived && route.points.size >= 2 && distanceFromRoute > offRouteThresholdMeters
        if (arrived) {
            offRouteCount = 0
        } else if (offRouteNow) {
            offRouteCount += 1
        } else {
            offRouteCount = 0
        }
        val confirmedOffRoute = offRouteNow && offRouteCount >= offRouteConfirmCount

        val progress = when {
            arrived -> 1f
            totalLength > 0.0 -> (nearest.alongMeters / totalLength).coerceIn(0.0, 1.0).toFloat()
            else -> 0f
        }

        return NavigationSnapshot(
            distanceRemainingMeters = if (arrived) minOf(remaining, distanceToDestination) else remaining,
            distanceToNextStepMeters = distanceToNextStep,
            currentStepIndex = idx,
            instruction = instruction,
            offRoute = offRouteNow,
            offRouteCount = offRouteCount,
            shouldReroute = confirmedOffRoute,
            distanceFromRouteMeters = distanceFromRoute,
            arrived = arrived,
            progress = progress
        )
    }

    private fun projectionFraction(p: GeoPoint, a: GeoPoint, b: GeoPoint): Double {
        val latRad = Math.toRadians(a.lat)
        val lonScale = 111320.0 * Math.cos(latRad)
        val ax = 0.0
        val ay = 0.0
        val bx = (b.lon - a.lon) * lonScale
        val by = (b.lat - a.lat) * 110540.0
        val px = (p.lon - a.lon) * lonScale
        val py = (p.lat - a.lat) * 110540.0
        val dx = bx - ax
        val dy = by - ay
        val lenSq = dx * dx + dy * dy
        if (lenSq < 1e-9) return 0.0
        return (((px - ax) * dx + (py - ay) * dy) / lenSq).coerceIn(0.0, 1.0)
    }

    companion object {
        const val ARRIVAL_METERS = 25.0
    }
}
