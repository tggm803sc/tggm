package com.tgg.maps.navigation

import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

object RouteParser {

    fun parseOsrm(json: String): Route? = runCatching {
        val root = JSONObject(json)
        val routes = root.optJSONArray("routes") ?: return null
        val first = routes.optJSONObject(0) ?: return null
        val geometry = first.optJSONObject("geometry")
        val coordinates = geometry?.optJSONArray("coordinates") ?: return null
        val points = ArrayList<GeoPoint>(coordinates.length())
        for (i in 0 until coordinates.length()) {
            val pair = coordinates.optJSONArray(i) ?: continue
            if (pair.length() >= 2) {
                points.add(GeoPoint(pair.optDouble(1), pair.optDouble(0)))
            }
        }
        if (points.isEmpty()) return null

        val steps = ArrayList<RouteStep>()
        val legs = first.optJSONArray("legs")
        var rawSteps: JSONArray? = null
        if (legs != null && legs.length() > 0) {
            rawSteps = legs.optJSONObject(0)?.optJSONArray("steps")
        }
        if (rawSteps == null) rawSteps = first.optJSONArray("steps")
        if (rawSteps != null) {
            for (i in 0 until rawSteps.length()) {
                val s = rawSteps.optJSONObject(i) ?: continue
                val maneuver = s.optJSONObject("maneuver")
                val type = maneuver?.optString("type", "") ?: ""
                val modifier = maneuver?.optString("modifier", "") ?: ""
                val name = s.optString("name", "").trim()
                val locationArr = maneuver?.optJSONArray("location")
                val location = if (locationArr != null && locationArr.length() >= 2) {
                    GeoPoint(locationArr.optDouble(1), locationArr.optDouble(0))
                } else {
                    points.first()
                }
                val maxspeed = s.optInt("maxspeed", 0).takeIf { it > 0 }
                val intersections = s.optJSONArray("intersections")
                val laneArray = if (intersections != null && intersections.length() > 0) {
                    intersections.optJSONObject(0)?.optJSONArray("lanes")
                } else {
                    null
                }
                var laneCount: Int? = null
                var laneHint: String? = null
                if (laneArray != null && laneArray.length() > 0) {
                    laneCount = laneArray.length()
                    val parts = ArrayList<String>()
                    for (li in 0 until laneArray.length()) {
                        val lane = laneArray.optJSONObject(li) ?: continue
                        val indications = lane.optJSONArray("indications")
                        val first = indications?.optString(0).orEmpty()
                        val label = when (first) {
                            "left" -> "left"
                            "right" -> "right"
                            "slight left" -> "keep left"
                            "slight right" -> "keep right"
                            "straight" -> "straight"
                            "uturn" -> "U-turn"
                            else -> ""
                        }
                        if (label.isNotEmpty() && !parts.contains(label)) parts.add(label)
                    }
                    if (parts.isNotEmpty()) laneHint = "${laneArray.length()} lanes: " + parts.joinToString(", ")
                }
                steps.add(
                    RouteStep(
                        instruction = buildInstruction(type, modifier, name, maneuver?.optInt("exit", 0) ?: 0),
                        maneuver = if (type.isBlank()) "continue" else type,
                        distanceMeters = s.optDouble("distance", 0.0).let { if (it.isNaN()) 0.0 else it },
                        durationSeconds = s.optDouble("duration", 0.0).let { if (it.isNaN()) 0.0 else it },
                        location = location,
                        roadName = name.ifEmpty { null },
                        speedLimitKph = maxspeed,
                        lanes = laneCount,
                        laneHint = laneHint,
                    )
                )
            }
        }

        val distance = first.optDouble("distance", 0.0).let { if (it.isNaN() || it < 0) 0.0 else it }
        val duration = first.optDouble("duration", 0.0).let { if (it.isNaN() || it < 0) 0.0 else it }
        val alternatives = ArrayList<Route>()
        for (i in 1 until routes.length()) {
            val altObj = routes.optJSONObject(i) ?: continue
            val single = JSONObject().put("routes", JSONArray().put(altObj))
            parseOsrm(single.toString())?.let { alternatives.add(it) }
        }
        Route(
            points = points,
            steps = steps,
            distanceMeters = distance,
            durationSeconds = duration,
            source = "osrm",
            alternatives = alternatives,
        )
    }.getOrNull()

    fun buildInstruction(type: String, modifier: String, name: String, exit: Int = 0): String {
        val t = type.lowercase(Locale.US).trim()
        val m = modifier.lowercase(Locale.US).trim()
        val road = name.trim()
        val onto = if (road.isEmpty()) "" else " onto $road"
        val on = if (road.isEmpty()) "" else " on $road"
        return when (t) {
            "", "continue", "new name", "straight" -> {
                when (m) {
                    "left" -> "Keep left$on"
                    "right" -> "Keep right$on"
                    else -> if (road.isEmpty()) "Continue straight" else "Continue straight on $road"
                }
            }
            "depart" -> if (road.isEmpty()) "Start navigation" else "Start on $road"
            "arrive" -> "Arrive at your destination"
            "turn" -> if (m.isEmpty()) "Turn$onto" else "Turn $m$onto"
            "end of road" -> if (m.isEmpty()) "At the end of the road, continue$onto" else "At the end of the road, turn $m$onto"
            "merge" -> if (m.isEmpty()) "Merge$onto" else "Merge $m$onto"
            "fork" -> if (m.isEmpty()) "Keep straight$on" else "Keep $m$on"
            "ramp" -> "Take the ramp$onto"
            "exit" -> "Take the exit$onto"
            "roundabout", "rotary" -> {
                if (exit > 0) "Enter the roundabout and take exit $exit$onto"
                else "Enter the roundabout$onto"
            }
            "roundabout turn" -> if (m.isEmpty()) "Continue through the roundabout$onto" else "At the roundabout, turn $m$onto"
            "notification" -> if (road.isEmpty()) "Continue on route" else "Continue on $road"
            else -> {
                val base = t.replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.US) else it.toString() }
                if (m.isEmpty()) "$base$onto" else "$base $m$onto"
            }
        }.replace(Regex("\\s+"), " ").trim()
    }

    fun parseNominatim(json: String): List<Place> = runCatching {
        val arr = JSONArray(json)
        val out = ArrayList<Place>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val lat = o.optString("lat", "").toDoubleOrNull() ?: continue
            val lon = o.optString("lon", "").toDoubleOrNull() ?: continue
            val display = o.optString("display_name", "").trim()
            if (display.isEmpty()) continue
            val name = display.substringBefore(",").trim().ifEmpty { display }
            val id = o.optString("place_id", "").ifEmpty { "$lat,$lon" }
            out.add(
                Place(
                    id = "osm-$id",
                    name = name,
                    address = display,
                    point = GeoPoint(lat, lon),
                    category = o.optString("type", "place").ifEmpty { "place" },
                    source = "osm"
                )
            )
        }
        out
    }.getOrDefault(emptyList())
}
