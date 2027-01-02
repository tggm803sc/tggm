package com.tgg.maps.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RouteParserTest {
    private val osrm = """
        {
          "code": "Ok",
          "routes": [
            {
              "distance": 1234.5,
              "duration": 180.0,
              "geometry": {
                "type": "LineString",
                "coordinates": [[-81.2143, 34.7049], [-81.2100, 34.7050], [-81.2100, 34.7100]]
              },
              "legs": [
                {
                  "steps": [
                    {
                      "distance": 200.0,
                      "duration": 30.0,
                      "name": "Main Street",
                      "maneuver": {"type": "depart", "location": [-81.2143, 34.7049]}
                    },
                    {
                      "distance": 1034.5,
                      "duration": 150.0,
                      "name": "Main Street",
                      "maneuver": {"type": "turn", "modifier": "right", "location": [-81.2100, 34.7050]}
                    },
                    {
                      "distance": 0.0,
                      "duration": 0.0,
                      "name": "",
                      "maneuver": {"type": "arrive", "location": [-81.2100, 34.7100]}
                    }
                  ]
                }
              ]
            }
          ]
        }
    """.trimIndent()

    @Test
    fun parsesOsrmGeometryDistanceDurationAndSteps() {
        val route = RouteParser.parseOsrm(osrm)
        assertNotNull(route)
        route!!
        assertEquals(3, route.points.size)
        assertEquals(34.7049, route.points[0].lat, 1e-6)
        assertEquals(-81.2143, route.points[0].lon, 1e-6)
        assertEquals(1234.5, route.distanceMeters, 0.01)
        assertEquals(180.0, route.durationSeconds, 0.01)
        assertEquals(3, route.steps.size)
        assertEquals("osrm", route.source)
        assertEquals("Start on Main Street", route.steps[0].instruction)
        assertEquals("Turn right onto Main Street", route.steps[1].instruction)
        assertEquals("Arrive at your destination", route.steps[2].instruction)
        assertEquals(34.7050, route.steps[1].location.lat, 1e-6)
    }

    @Test
    fun acceptsTopLevelSteps() {
        val json = """
            {"routes":[{"distance":10,"duration":5,
            "geometry":{"coordinates":[[-81.0,34.0],[-81.001,34.001]]},
            "steps":[{"distance":10,"duration":5,"name":"",
            "maneuver":{"type":"turn","modifier":"left","location":[-81.0,34.0]}}]}]}
        """.trimIndent()
        val route = RouteParser.parseOsrm(json)
        assertNotNull(route)
        assertEquals(1, route!!.steps.size)
        assertEquals("Turn left", route.steps[0].instruction)
    }

    @Test
    fun returnsNullForInvalidJsonOrMissingRoute() {
        assertNull(RouteParser.parseOsrm("not json"))
        assertNull(RouteParser.parseOsrm("{}"))
        assertNull(RouteParser.parseOsrm("""{"routes":[]}"""))
    }

    @Test
    fun buildsInstructionsForManeuverTypes() {
        assertEquals("Continue straight on Main Street", RouteParser.buildInstruction("continue", "straight", "Main Street"))
        assertEquals("Keep left on US-321", RouteParser.buildInstruction("fork", "left", "US-321"))
        assertEquals("Merge right onto I-77", RouteParser.buildInstruction("merge", "right", "I-77"))
        assertEquals("Enter the roundabout and take exit 2 onto SC-9", RouteParser.buildInstruction("roundabout", "", "SC-9", 2))
        assertEquals("Take the ramp onto SC-97", RouteParser.buildInstruction("ramp", "right", "SC-97"))
        assertEquals("Continue straight", RouteParser.buildInstruction("continue", "straight", ""))
    }

    @Test
    fun parsesNominatimPlaces() {
        val json = """
            [
              {"place_id": 123, "display_name": "Fountain Park, 300 East Main Street, Rock Hill, SC", "lat": "34.9249", "lon": "-81.0305", "type": "park"},
              {"place_id": 456, "display_name": "Winthrop University, Rock Hill, SC", "lat": "34.9385", "lon": "-81.0305", "type": "university"}
            ]
        """.trimIndent()
        val places = RouteParser.parseNominatim(json)
        assertEquals(2, places.size)
        assertEquals("Fountain Park", places[0].name)
        assertEquals("park", places[0].category)
        assertEquals("osm", places[0].source)
        assertEquals("osm-123", places[0].id)
        assertTrue(places[1].address.contains("Winthrop University"))
        assertEquals(34.9385, places[1].point.lat, 1e-6)
    }

    @Test
    fun nominatimInvalidJsonReturnsEmptyList() {
        assertTrue(RouteParser.parseNominatim("{}").isEmpty())
    }
}
