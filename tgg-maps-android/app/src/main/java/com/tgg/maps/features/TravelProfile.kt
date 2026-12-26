package com.tgg.maps.features

import java.util.Locale

/**
 * Travel profiles for TGG Maps 2027.
 * Online routing uses free OSRM-compatible community endpoints:
 * OSRM demo for driving and truck, FOSSGIS routed-foot / routed-bike for
 * walking and cycling. No paid API is used.
 */
enum class TravelProfile(val id: String, val label: String) {
    DRIVING("driving", "Driving"),
    WALKING("walking", "Walking"),
    CYCLING("cycling", "Cycling"),
    TRUCK("truck", "Truck");

    fun osrmBaseUrl(): String = when (this) {
        DRIVING -> "https://router.project-osrm.org"
        WALKING -> "https://routing.openstreetmap.de/routed-foot"
        CYCLING -> "https://routing.openstreetmap.de/routed-bike"
        TRUCK -> "https://router.project-osrm.org"
    }

    /** FOSSGIS foot/bike hosts expect /route/v1/driving/... on their own host. */
    fun osrmProfile(): String = "driving"

    fun defaultSpeedKph(): Int = when (this) {
        DRIVING -> 50
        WALKING -> 5
        CYCLING -> 15
        TRUCK -> 40
    }

    val allowsOneway: Boolean
        get() = this == DRIVING || this == TRUCK

    val usesCarRoads: Boolean
        get() = this == DRIVING || this == TRUCK

    /** True when this profile may use an edge with the given OSM highway class. */
    fun canUseHighway(highwayClass: String): Boolean {
        val h = highwayClass.trim().lowercase(Locale.US)
        if (h.isEmpty()) return false
        return when (this) {
            WALKING -> h in WALKABLE
            CYCLING -> h in CYCLABLE
            DRIVING, TRUCK -> h in DRIVABLE
        }
    }

    companion object {
        private val DRIVABLE = setOf(
            "motorway", "trunk", "primary", "secondary", "tertiary",
            "residential", "unclassified", "living_street",
            "motorway_link", "trunk_link", "primary_link",
            "secondary_link", "tertiary_link",
        )

        private val FOOT_EXCLUDED = setOf("motorway", "trunk", "motorway_link", "trunk_link")
        private val WALKABLE = DRIVABLE - FOOT_EXCLUDED + setOf(
            "footway", "path", "pedestrian", "steps", "cycleway", "track",
        )
        private val CYCLABLE = DRIVABLE - setOf("motorway", "motorway_link") + setOf(
            "cycleway", "path", "track", "footway", "pedestrian",
        )

        fun fromId(raw: String?): TravelProfile {
            val key = raw?.trim()?.lowercase(Locale.US).orEmpty()
            return entries.firstOrNull { it.id == key } ?: DRIVING
        }
    }
}
