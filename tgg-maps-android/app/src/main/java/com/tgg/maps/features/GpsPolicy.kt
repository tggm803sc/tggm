package com.tgg.maps.features

data class GpsRequestPolicy(
    val minTimeMs: Long,
    val minDistanceMeters: Float,
    val description: String,
)

/**
 * Battery-efficient GPS update policy. Navigation gets quick fixes; idle and
 * stationary states ask the location provider for fewer updates. This is a pure
 * policy so it can be tested without Android.
 */
class GpsPolicy {
    fun policyFor(
        navigationActive: Boolean,
        speedMetersPerSecond: Double,
        batterySaver: Boolean,
        stationaryFixes: Int,
    ): GpsRequestPolicy {
        val speed = if (speedMetersPerSecond.isFinite()) maxOf(0.0, speedMetersPerSecond) else 0.0
        val still = stationaryFixes.coerceAtLeast(0)
        if (!navigationActive) {
            return if (still >= 2) {
                GpsRequestPolicy(30_000L, 50f, "Idle GPS watch")
            } else {
                GpsRequestPolicy(10_000L, 25f, "Nearby GPS watch")
            }
        }
        if (batterySaver) {
            return GpsRequestPolicy(3_000L, 5f, "Navigation GPS (battery saver)")
        }
        if (speed < 0.5 && still >= 3) {
            return GpsRequestPolicy(5_000L, 3f, "Navigation GPS (stopped)")
        }
        if (speed < 5.0) {
            return GpsRequestPolicy(2_000L, 3f, "Navigation GPS (slow)")
        }
        return GpsRequestPolicy(1_000L, 1f, "Navigation GPS (driving)")
    }
}
