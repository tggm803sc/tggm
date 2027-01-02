package com.tgg.maps.features

import com.tgg.maps.navigation.GeoPoint
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NearbyApiTest {
    @Test
    fun queryContainsFilterAndArea() {
        val q = NearbyOverpass.buildQuery(34.7049, -81.2143, NearbyCategory.FUEL, 3000)
        assertTrue(q.contains("[\"amenity\"=\"fuel\"]"))
        assertTrue(q.contains("(around:3000,34.704900,-81.214300)"))
        assertTrue(q.contains("node"))
        assertTrue(q.contains("way"))
        assertTrue(q.contains("out center tags 40"))
        val ev = NearbyOverpass.buildQuery(35.0, -80.9, NearbyCategory.EV_CHARGING)
        assertTrue(ev.contains("charging_station"))
    }

    @Test
    fun parseNodesAndWays() {
        val json = """
            {"elements":[
              {"type":"node","id":1,"lat":34.705,"lon":-81.214,"tags":{"amenity":"fuel","name":"Palmetto Fuel","addr:housenumber":"2000","addr:street":"Columbia Road","addr:city":"Chester"}},
              {"type":"way","id":2,"center":{"lat":34.71,"lon":-81.20},"tags":{"amenity":"fuel"}},
              {"type":"node","id":3,"lat":999,"lon":0,"tags":{"amenity":"fuel","name":"Bad"}}
            ]}
        """.trimIndent()
        val places = NearbyOverpass.parse(json, GeoPoint(34.7, -81.2), NearbyCategory.FUEL)
        assertEquals(2, places.size)
        val first = places.first()
        assertEquals("Palmetto Fuel", first.name)
        assertEquals("2000 Columbia Road, Chester", first.address)
        assertEquals("osm-node-1", first.id)
        assertEquals("fuel", first.category)
        assertEquals("osm", first.source)
        val second = places[1]
        assertEquals("Gas station", second.name)
        assertEquals("Nearby OpenStreetMap place", second.address)
        assertEquals(34.71, second.point.lat, 0.0001)
    }

    @Test
    fun parseBadJsonReturnsEmpty() {
        assertTrue(NearbyOverpass.parse("nope", GeoPoint(0.0, 0.0)).isEmpty())
        assertTrue(NearbyOverpass.parse("{}", GeoPoint(0.0, 0.0)).isEmpty())
    }

    @Test
    fun searchPostsFormAndHandlesErrors() = runBlocking {
        val server = MockWebServer()
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{"elements":[{"type":"node","id":7,"lat":34.7,"lon":-81.2,"tags":{"amenity":"charging_station","name":"Charge Point"}}]}"""
            )
        )
        server.enqueue(MockResponse().setResponseCode(500))
        server.start()
        try {
            val api = NearbyApi(baseUrl = server.url("/api/interpreter").toString())
            val results = api.search(GeoPoint(34.7, -81.2), NearbyCategory.EV_CHARGING, 1500)
            assertEquals(1, results.size)
            assertEquals("Charge Point", results[0].name)
            val request = server.takeRequest()
            assertEquals("POST", request.method)
            assertTrue(request.getHeader("User-Agent")!!.contains("TGG-Maps-2027"))
            assertTrue(request.body.readUtf8().contains("charging_station"))

            var failed = false
            try {
                api.search(GeoPoint(34.7, -81.2), NearbyCategory.EV_CHARGING)
            } catch (e: java.io.IOException) {
                failed = true
            }
            assertTrue(failed)
        } finally {
            server.shutdown()
        }
    }
}
