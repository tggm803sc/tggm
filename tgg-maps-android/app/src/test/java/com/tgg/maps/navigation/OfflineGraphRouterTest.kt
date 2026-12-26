package com.tgg.maps.navigation

import com.tgg.maps.features.TravelProfile
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.json.JSONObject
import java.io.StringReader
import kotlin.math.abs

class OfflineGraphRouterTest {

    private val classes = listOf("residential")
    private val names = listOf("Main Street", "Toll Lane", "North Road")

    private fun graph(
        tollRoad: Boolean = false,
        oneWayForwardOnly: Boolean = false,
        reverseOnly: Boolean = false,
    ): OfflineRoadGraph {
        // 0 = start, 2 = destination. Direct path 0-1-2; detour 0-3-4-5-2.
        val coords = listOf(
            34.7000 to -81.2100, // 0
            34.7006 to -81.2090, // 1
            34.7000 to -81.2080, // 2
            34.7004 to -81.2100, // 3
            34.7004 to -81.2090, // 4
            34.7004 to -81.2080, // 5
        )
        val baseFlags = 8 or 16 or 32 or 64
        val lines = ArrayList<String>()
        lines.add("TGGGRAPH 1")
        lines.add(
            JSONObject()
                .put("region", "test")
                .put("speed_limit_semantics", "posted_osm_only")
                .put("name", "Test Graph")
                .put("generated", "2026-12-26")
                .put("center", org.json.JSONArray().put(34.7002).put(-81.2090))
                .put("radius_m", 5000)
                .put("source", "OpenStreetMap contributors (ODbL)")
                .put("classes", org.json.JSONArray(classes))
                .put("names", org.json.JSONArray(names))
                .toString()
        )
        for ((lat, lon) in coords) lines.add(String.format(java.util.Locale.US, "%.6f,%.6f", lat, lon))
        fun len(a: Int, b: Int): Double = GeoMath.haversineMeters(
            GeoPoint(coords[a].first, coords[a].second),
            GeoPoint(coords[b].first, coords[b].second),
        )
        fun add(u: Int, v: Int, flags: Int, name: Int, lanes: Int = 2, speed: Int = 50) {
            lines.add(
                String.format(
                    java.util.Locale.US, "E %d %d %.1f %d %d %d %d %d %d",
                    u, v, len(u, v), speed, 0, flags, lanes, name, -1
                )
            )
        }
        val directFlags = if (tollRoad) baseFlags or 4 else baseFlags
        if (oneWayForwardOnly) {
            add(0, 1, 1 or baseFlags, 0)
        } else if (reverseOnly) {
            add(1, 0, 2 or baseFlags, 0)
        } else {
            add(0, 1, baseFlags, 0)
            add(1, 0, baseFlags, 0)
        }
        val tollLaneFlags = if (tollRoad) directFlags else baseFlags
        if (!oneWayForwardOnly && !reverseOnly) {
            add(1, 2, tollLaneFlags, 1)
            add(2, 1, tollLaneFlags, 1)
            add(0, 3, baseFlags, 2)
            add(3, 0, baseFlags, 2)
            add(3, 4, baseFlags, 2, lanes = 1)
            add(4, 3, baseFlags, 2, lanes = 1)
            add(4, 5, baseFlags, 2)
            add(5, 4, baseFlags, 2)
            add(5, 2, baseFlags, 2)
            add(2, 5, baseFlags, 2)
        } else {
            add(2, 1, baseFlags, 1)
            add(1, 2, baseFlags, 1)
        }
        return OfflineRoadGraph.parse(StringReader(lines.joinToString("\n") + "\n"))
    }

    private val start = GeoPoint(34.7000, -81.2100)
    private val destination = GeoPoint(34.7000, -81.2080)

    @Test
    fun routesOverRoadGraph_andUsesRoadLengthNotStraightLine() {
        val g = graph()
        val route = g.route(start, destination, OfflineRouteOptions(TravelProfile.DRIVING, alternatives = false))
        assertEquals("offline-graph", route.source)
        assertEquals("driving", route.profile)
        assertEquals(6, g.nodeCount)
        assertTrue(route.points.size >= 3)
        val straight = GeoMath.haversineMeters(start, destination)
        assertTrue("Road route ${route.distanceMeters} should be longer than the straight line $straight", route.distanceMeters > straight)
        assertEquals("Start on Main Street", route.steps.first().instruction)
        assertEquals("Arrive at your destination", route.steps.last().instruction)
        assertEquals(2, route.steps.first().lanes)
        assertEquals("2 lanes", route.steps.first().laneHint)
        assertEquals(50, route.steps.first().speedLimitKph)
        assertTrue(route.durationSeconds > 0.0)
    }

    @Test
    fun avoidTolls_skipsTollRoad_andUsesDetour() {
        val g = graph(tollRoad = true)
        val fastest = g.route(start, destination, OfflineRouteOptions(TravelProfile.DRIVING, avoidTolls = false, alternatives = false))
        val tollFree = g.route(start, destination, OfflineRouteOptions(TravelProfile.DRIVING, avoidTolls = true, alternatives = false))
        assertEquals("North Road", tollFree.steps.first().roadName)
        assertTrue(tollFree.avoidsTolls)
        assertTrue("Toll-free route must be longer than the toll route", tollFree.distanceMeters > fastest.distanceMeters)
        assertTrue("Fastest route uses Toll Lane", fastest.steps.any { it.roadName == "Toll Lane" })
        assertTrue("Toll-free route avoids Toll Lane", tollFree.steps.none { it.roadName == "Toll Lane" })
    }

    @Test
    fun alternatives_returnsSecondDistinctRoadRoute() {
        val g = graph()
        val route = g.route(start, destination, OfflineRouteOptions(TravelProfile.DRIVING, alternatives = true))
        assertEquals("offline-graph", route.source)
        assertEquals(1, route.alternatives.size)
        val alt = route.alternatives[0]
        assertTrue(alt.distanceMeters > route.distanceMeters)
        assertTrue(route.points.map { it.lat to it.lon } != alt.points.map { it.lat to it.lon })
        assertEquals("offline-graph", alt.source)
    }

    @Test
    fun onewayRoad_drivingCannotGoBackwards_walkingCan() {
        val g = graph(oneWayForwardOnly = true)
        // 2 -> 1 -> 0 needs to go backwards on the one-way edge 0 -> 1.
        val backStart = GeoPoint(34.7000, -81.2080)
        val backDest = GeoPoint(34.7000, -81.2100)
        var drivingFailed = false
        try {
            g.route(backStart, backDest, OfflineRouteOptions(TravelProfile.DRIVING, alternatives = false))
        } catch (e: OfflineRoutingException) {
            drivingFailed = true
        }
        assertTrue("Driving must not ignore a one-way restriction", drivingFailed)
        val walk = g.route(backStart, backDest, OfflineRouteOptions(TravelProfile.WALKING, alternatives = false))
        assertEquals("offline-graph", walk.source)
        assertEquals("walking", walk.profile)
        assertTrue(walk.steps.first().instruction.contains("Start on"))
    }

    @Test
    fun reverseOnewayTag_isHonouredForDriving() {
        // Edge 1 -> 0 carries the OSM oneway=-1 flag; traffic may go 1 -> 0 only.
        val g = graph(reverseOnly = true)
        val node1 = GeoPoint(34.7006, -81.2090)
        val route = g.route(node1, start, OfflineRouteOptions(TravelProfile.DRIVING, alternatives = false))
        assertEquals("offline-graph", route.source)
        assertTrue(route.distanceMeters > 60.0)
        var blocked = false
        try {
            g.route(start, node1, OfflineRouteOptions(TravelProfile.DRIVING, alternatives = false))
        } catch (e: OfflineRoutingException) {
            blocked = true
        }
        assertTrue("Driving must not go 0 -> 1 against the oneway=-1 tag", blocked)
    }

    @Test
    fun profiles_differInAccessAndSpeed() {
        val g = graph()
        val car = g.route(start, destination, OfflineRouteOptions(TravelProfile.DRIVING, alternatives = false))
        val walk = g.route(start, destination, OfflineRouteOptions(TravelProfile.WALKING, alternatives = false))
        val bike = g.route(start, destination, OfflineRouteOptions(TravelProfile.CYCLING, alternatives = false))
        val truck = g.route(start, destination, OfflineRouteOptions(TravelProfile.TRUCK, alternatives = false))
        assertEquals(abs(car.distanceMeters - walk.distanceMeters) < 1.0, true)
        assertTrue("Walking should take much longer than driving", walk.durationSeconds > car.durationSeconds * 4)
        assertTrue("Cycling should be slower than driving", bike.durationSeconds > car.durationSeconds)
        assertTrue("Truck should be slower than driving", truck.durationSeconds > car.durationSeconds)
    }

    @Test
    fun walkingProfile_usesRoadsWhereCarsAreExcluded() {
        // A foot-only street (no car flag) is usable on foot, not by car.
        val lines = listOf(
            "TGGGRAPH 1",
            """{"region":"foot","name":"Foot Test","generated":"2026-12-26","center":[34.7,-81.2],"radius_m":100,"source":"test","classes":["residential"],"names":["Walk Way"]}""",
            "34.700000,-81.200000",
            "34.701000,-81.200000",
            "E 0 1 111.0 5 0 16 0 0 -1",
            "E 1 0 111.0 5 0 16 0 0 -1",
        )
        val g = OfflineRoadGraph.parse(StringReader(lines.joinToString("\n")))
        val a = GeoPoint(34.7000, -81.2000)
        val b = GeoPoint(34.7010, -81.2000)
        var carFailed = false
        try {
            g.route(a, b, OfflineRouteOptions(TravelProfile.DRIVING, alternatives = false))
        } catch (e: OfflineRoutingException) {
            carFailed = true
        }
        assertTrue(carFailed)
        val foot = g.route(a, b, OfflineRouteOptions(TravelProfile.WALKING, alternatives = false))
        assertTrue(foot.distanceMeters > 100.0)
    }

    @Test
    fun missingRoadGraphNearPoint_throwsHonestErrorNotStraightLine() {
        val g = graph()
        var message = ""
        try {
            g.route(GeoPoint(35.2270, -80.8400), GeoPoint(35.2280, -80.8390), OfflineRouteOptions())
        } catch (e: OfflineRoutingException) {
            message = e.message.orEmpty()
        }
        assertTrue(message.contains("No downloaded road graph near", ignoreCase = true))
    }

    @Test
    fun parserRejectsBadFile() {
        var message = ""
        try {
            OfflineRoadGraph.parse(StringReader("NOT A GRAPH\n"))
        } catch (e: OfflineRoutingException) {
            message = e.message.orEmpty()
        }
        assertTrue(message.contains("Unsupported road graph format"))
    }

    @Test
    fun realChesterGraph_routesTggHqToStudio808OverRoads() {
        val stream = javaClass.classLoader?.getResourceAsStream("chester.graph")
        assertNotNull("chester.graph test fixture must exist", stream)
        val g = stream!!.bufferedReader(Charsets.UTF_8).use { OfflineRoadGraph.parse(it) }
        assertEquals("chester", g.meta.region)
        assertTrue(g.nodeCount > 4000)
        assertTrue(g.edgeCount > 9000)
        val from = GeoPoint(34.7049, -81.2143) // TGG HQ
        val to = GeoPoint(34.7075, -81.2118)   // Studio 808
        val route = g.route(from, to, OfflineRouteOptions(TravelProfile.DRIVING, alternatives = true))
        assertEquals("offline-graph", route.source)
        assertFalse(route.instructionsContainUnsafeClaim())
        val straight = GeoMath.haversineMeters(from, to)
        assertTrue("Real road route should exist and be reasonable: ${route.distanceMeters}", route.distanceMeters in (straight * 0.95)..5000.0)
        assertTrue(route.steps.size >= 2)
        assertEquals("Arrive at your destination", route.steps.last().instruction)
        val walk = g.route(from, to, OfflineRouteOptions(TravelProfile.WALKING, alternatives = false))
        assertTrue("Walking takes longer than driving", walk.durationSeconds > route.durationSeconds)
        val noTolls = g.route(from, to, OfflineRouteOptions(TravelProfile.DRIVING, avoidTolls = true, alternatives = false))
        assertTrue(noTolls.avoidsTolls)
        assertTrue(noTolls.distanceMeters > 100.0)
        // Legacy real graphs cannot distinguish inferred from posted limits.
        assertTrue(route.steps.any { !it.roadName.isNullOrBlank() })
        if (!g.meta.postedSpeedTagsOnly) assertTrue(route.steps.all { it.speedLimitKph == null })
    }

    private fun Route.instructionsContainUnsafeClaim(): Boolean =
        steps.any { it.instruction.contains("safe", ignoreCase = true) } ||
            source.contains("safe", ignoreCase = true)
}
