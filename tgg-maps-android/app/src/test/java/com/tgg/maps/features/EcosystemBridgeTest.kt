package com.tgg.maps.features

import com.tgg.maps.navigation.GeoPoint
import com.tgg.maps.navigation.Place
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EcosystemBridgeTest {
    @Test
    fun deepLinkRoundTrip() {
        val place = Place("x", "TGG HQ", "142 Main Street, Chester", GeoPoint(34.7049, -81.2143))
        val link = EcosystemBridge.buildNavigationDeepLink(place)
        assertTrue(link.startsWith("tggmaps://navigate?"))
        assertTrue(link.contains("name=TGG%20HQ"))
        val parsed = EcosystemBridge.parseNavigationDeepLink(link)
        assertNotNull(parsed)
        assertEquals("TGG HQ", parsed!!.name)
        assertEquals(34.7049, parsed.point.lat, 0.00001)
        assertEquals(-81.2143, parsed.point.lon, 0.00001)
        assertEquals("shared", parsed.category)
        assertEquals("tgg-bridge", parsed.source)
        assertEquals("Shared from TGG app", parsed.address)
    }

    @Test
    fun badDeepLinksAreRejected() {
        assertNull(EcosystemBridge.parseNavigationDeepLink("https://example.com/navigate?lat=1&lon=2"))
        assertNull(EcosystemBridge.parseNavigationDeepLink("tggmaps://navigate?lat=91&lon=2"))
        assertNull(EcosystemBridge.parseNavigationDeepLink("tggmaps://navigate?lat=1&lon=181"))
        assertNull(EcosystemBridge.parseNavigationDeepLink("tggmaps://navigate?lat=abc&lon=2"))
        assertNull(EcosystemBridge.parseNavigationDeepLink("tggmaps://navigate?lon=2"))
        assertNull(EcosystemBridge.parseNavigationDeepLink("tggmaps://other?lat=1&lon=2"))
    }

    @Test
    fun ambiguousAndMalformedHandoffsAreRejected() {
        val base = "tggmaps://navigate?lat=1&lon=2"
        for (suffix in listOf("&lat=3", "&LAT=3", "&name=%ZZ", "&name=hello%0Aworld", "#fragment", "&broken", "&name=" + "x".repeat(4096))) {
            assertNull(EcosystemBridge.parseNavigationDeepLink(base + suffix))
        }
        assertNull(EcosystemBridge.parseNavigationDeepLink("tggmaps://navigate?lat=NaN&lon=2"))
        assertNull(EcosystemBridge.parseNavigationDeepLink("tggmaps://navigate?lat=1&lon=Infinity"))
        assertEquals("A & B", EcosystemBridge.parseNavigationDeepLink(base + "&name=A%20%26%20B")?.name)
    }

    @Test
    fun sharePayloadHasNoSecretsAndListsTargets() {
        val dest = Place("x", "Studio 808", "808 Saluda Road", GeoPoint(34.7075, -81.2118))
        val raw = EcosystemBridge.buildSharePayload(
            kind = "Trip",
            destination = dest,
            routeDistanceMeters = 388.0,
            routeDurationSeconds = 60.0,
            routeSource = "osrm",
            profile = "driving",
            nowMillis = 123456789L,
        )
        val obj = JSONObject(raw)
        assertEquals("tgg.maps.share.v1", obj.getString("schema"))
        assertEquals("trip", obj.getString("kind"))
        assertEquals("Studio 808", obj.getString("title"))
        assertEquals(34.7075, obj.getDouble("lat"), 0.0001)
        assertEquals(123456789L, obj.getLong("created_at_ms"))
        val text = obj.getString("text")
        assertTrue(text.contains("388 m"))
        assertTrue(text.contains("osrm"))
        for (target in EcosystemBridge.targets()) assertTrue(text.contains(target))
        val lower = raw.lowercase()
        assertFalse(lower.contains("token"))
        assertFalse(lower.contains("password"))
        assertFalse(lower.contains("history"))
    }
}
