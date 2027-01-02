package com.tgg.maps.features

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SavedPlacesCodecTest {
    @Test
    fun placesRoundTripAndInvalidData() {
        val places = listOf(
            SavedPlace("home", "Home", "TGG HQ", "142 Main Street, Chester", 34.7049, -81.2143),
            SavedPlace("favorite:1", "Studio", "Studio 808", "808 Saluda Road", 34.7075, -81.2118),
        )
        assertEquals(places, SavedPlacesCodec.decodePlaces(SavedPlacesCodec.encodePlaces(places)))
        assertTrue(SavedPlacesCodec.decodePlaces("not json").isEmpty())
        assertTrue(SavedPlacesCodec.decodePlaces("""[{"slot":"home","name":"","lat":1,"lon":2}]""").isEmpty())
        assertTrue(SavedPlacesCodec.decodePlaces("""[{"slot":"home","name":"X","lat":999,"lon":2}]""").isEmpty())
        assertTrue(SavedPlacesCodec.decodePlaces(null).isEmpty())
    }

    @Test
    fun historyRoundTripNewestFirstAndCap() {
        val records = (1..5).map { i ->
            TripRecord("id-$i", "Stop $i", i * 1000L, i * 1000L + 500, 1000.0 * i, 60.0 * i, "osrm", "driving")
        }
        val decoded = SavedPlacesCodec.decodeHistory(SavedPlacesCodec.encodeHistory(records))
        assertEquals(5, decoded.size)
        assertEquals("id-5", decoded.first().id)
        assertEquals("id-1", decoded.last().id)

        assertEquals(100, SavedPlacesCodec.capHistory((1..150).map {
            TripRecord("id-$it", "Stop", it.toLong(), it.toLong() + 1, 1.0, 1.0, "osrm", "driving")
        }).size)
        assertEquals(3, SavedPlacesCodec.decodeHistory(SavedPlacesCodec.encodeHistory(records), max = 3).size)
        assertTrue(SavedPlacesCodec.decodeHistory("oops").isEmpty())
        assertTrue(SavedPlacesCodec.decodeHistory("""[{"id":"x","destinationName":"","startedAtMillis":1}]""").isEmpty())
    }

    @Test
    fun historyClampsBadNumbers() {
        val raw = """[{"id":"a","destinationName":"Chester","startedAtMillis":500,"endedAtMillis":100,"distanceMeters":-5,"durationSeconds":"bad","routeSource":"osrm","profile":"walking"}]"""
        val r = SavedPlacesCodec.decodeHistory(raw).single()
        assertEquals(500L, r.endedAtMillis)
        assertEquals(0.0, r.distanceMeters, 0.0001)
        assertEquals(0.0, r.durationSeconds, 0.0001)
    }
}
