package com.tgg.maps.data

import com.tgg.maps.navigation.GeoPoint
import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.IOException

class NavigationApiTest {
    private lateinit var server: MockWebServer
    private lateinit var api: NavigationApi

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        val base = server.url("/").toString().trimEnd('/')
        api = NavigationApi(
            client = OkHttpClient(),
            nominatimBaseUrl = base,
            osrmBaseUrl = base
        )
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun searchPlacesSendsUserAgentAndParsesPlaces() = runTest {
        server.enqueue(
            MockResponse().setBody(
                """[{"place_id":1,"lat":"34.7049","lon":"-81.2145","display_name":"Chester, SC","name":"Chester","type":"city"}]"""
            )
        )
        val places = api.searchPlaces("Chester SC")
        val request = server.takeRequest()
        assertEquals("GET", request.method)
        assertEquals("/search", request.requestUrl?.encodedPath)
        assertEquals("jsonv2", request.requestUrl?.queryParameter("format"))
        assertEquals("8", request.requestUrl?.queryParameter("limit"))
        assertEquals("Chester SC", request.requestUrl?.queryParameter("q"))
        assertEquals(UserAgent.VALUE, request.getHeader("User-Agent"))
        assertEquals(1, places.size)
        assertTrue(places[0].name.contains("Chester") || places[0].address.contains("Chester"))
        assertEquals(34.7049, places[0].point.lat, 0.0001)
        assertEquals(-81.2145, places[0].point.lon, 0.0001)
    }

    @Test
    fun searchPlacesReturnsEmptyForBlankQueryWithoutRequest() = runTest {
        val places = api.searchPlaces("   ")
        assertTrue(places.isEmpty())
        assertEquals(0, server.requestCount)
    }

    @Test
    fun searchPlacesThrowsOnHttpError() = runTest {
        server.enqueue(MockResponse().setResponseCode(503))
        var thrown: IOException? = null
        try {
            api.searchPlaces("Chester")
        } catch (e: IOException) {
            thrown = e
        }
        assertEquals("HTTP 503", thrown?.message)
    }

    @Test
    fun routeBuildsOsrmPathAndParsesRoute() = runTest {
        server.enqueue(
            MockResponse().setBody(
                """{"code":"Ok","routes":[{"distance":1200.5,"duration":95.0,"geometry":{"type":"LineString","coordinates":[[-81.2145,34.7049],[-81.2000,34.7100]]},"legs":[{"distance":1200.5,"duration":95.0,"steps":[{"distance":300.0,"duration":25.0,"name":"Main St","maneuver":{"type":"turn","modifier":"right","location":[-81.2145,34.7049]},"intersections":[{"location":[-81.2145,34.7049]}]},{"distance":900.5,"duration":70.0,"name":"US-321","maneuver":{"type":"arrive","location":[-81.2000,34.7100]},"intersections":[{"location":[-81.2000,34.7100]}]}]}]}]}"""
            )
        )
        val route = api.route(GeoPoint(34.7049, -81.2145), GeoPoint(34.7100, -81.2000))
        val request = server.takeRequest()
        assertEquals("GET", request.method)
        assertEquals(
            "/route/v1/driving/-81.2145,34.7049;-81.2,34.71",
            request.requestUrl?.encodedPath
        )
        assertEquals("full", request.requestUrl?.queryParameter("overview"))
        assertEquals("geojson", request.requestUrl?.queryParameter("geometries"))
        assertEquals("true", request.requestUrl?.queryParameter("steps"))
        assertEquals("false", request.requestUrl?.queryParameter("alternatives"))
        assertEquals(UserAgent.VALUE, request.getHeader("User-Agent"))
        assertEquals(1200.5, route.distanceMeters, 0.01)
        assertEquals(2, route.points.size)
        assertTrue(route.steps.isNotEmpty())
    }

    @Test
    fun routeThrowsWhenNoRouteFound() = runTest {
        server.enqueue(MockResponse().setBody("""{"code":"NoRoute","routes":[]}"""))
        var thrown: IOException? = null
        try {
            api.route(GeoPoint(1.0, 1.0), GeoPoint(2.0, 2.0))
        } catch (e: IOException) {
            thrown = e
        }
        assertEquals("No route found", thrown?.message)
    }
}
