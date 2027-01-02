package com.tgg.maps.navigation

data class Place(
    val id: String,
    val name: String,
    val address: String,
    val point: GeoPoint,
    val category: String = "place",
    val source: String = "local"
)

data class RouteStep(
    val instruction: String,
    val maneuver: String,
    val distanceMeters: Double,
    val durationSeconds: Double,
    val location: GeoPoint,
    val roadName: String? = null,
    val speedLimitKph: Int? = null,
    val lanes: Int? = null,
    val laneHint: String? = null,
)

data class Route(
    val points: List<GeoPoint>,
    val steps: List<RouteStep>,
    val distanceMeters: Double,
    val durationSeconds: Double,
    val source: String = "osrm",
    val alternatives: List<Route> = emptyList(),
    val profile: String = "driving",
    val avoidsTolls: Boolean = false,
)

data class NavigationSnapshot(
    val distanceRemainingMeters: Double,
    val distanceToNextStepMeters: Double,
    val currentStepIndex: Int,
    val instruction: String,
    val offRoute: Boolean,
    val offRouteCount: Int,
    val shouldReroute: Boolean,
    val distanceFromRouteMeters: Double,
    val arrived: Boolean,
    val progress: Float
)
