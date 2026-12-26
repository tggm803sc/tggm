package com.tgg.maps.navigation

class VoiceGuide(
    val earlyMeters: Double = 300.0,
    val nowMeters: Double = 60.0,
    val arrivalMeters: Double = 25.0
) {
    private val spokenKeys = HashSet<String>()

    fun reset() {
        spokenKeys.clear()
    }

    fun keyFor(snapshot: NavigationSnapshot): String? {
        if (snapshot.arrived) return if (snapshot.distanceRemainingMeters <= arrivalMeters) "arrival" else "arrival"
        val step = snapshot.currentStepIndex
        return when {
            snapshot.distanceToNextStepMeters <= nowMeters -> "step:$step:now"
            snapshot.distanceToNextStepMeters <= earlyMeters -> "step:$step:early"
            else -> null
        }
    }

    fun nextCue(snapshot: NavigationSnapshot, route: Route): String? {
        if (snapshot.arrived) {
            val key = "arrival"
            if (!spokenKeys.add(key)) return null
            return "You have arrived at your destination"
        }
        if (snapshot.distanceRemainingMeters > arrivalMeters) {
            // Allow a fresh arrival announcement if the trip continues again.
            spokenKeys.remove("arrival")
        }
        val step = route.steps.getOrNull(snapshot.currentStepIndex) ?: return null
        val instruction = step.instruction.trim().ifEmpty { "Continue on route" }
        val key = keyFor(snapshot) ?: return null
        if (!spokenKeys.add(key)) return null
        val dist = snapshot.distanceToNextStepMeters
        return when {
            dist <= 15.0 -> instruction
            else -> "In ${GeoMath.formatDistance(dist)}, ${instruction.replaceFirstChar { it.lowercase() }}"
        }
    }
}
