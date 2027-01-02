package com.tgg.maps.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalPlacesTest {
    @Test
    fun bundledPlacesCoverRegion() {
        assertTrue(LocalPlaces.all.size >= 16)
        val addresses = LocalPlaces.all.joinToString(" ") { it.address.lowercase() }
        assertTrue(addresses.contains("chester"))
        assertTrue(addresses.contains("rock hill"))
        assertTrue(addresses.contains("charlotte"))
    }

    @Test
    fun searchRanksNameMatchFirst() {
        val vault = LocalPlaces.search("vault")
        assertTrue(vault.isNotEmpty())
        assertEquals("The Vault", vault.first().name)

        val studio = LocalPlaces.search("studio 808")
        assertTrue(studio.isNotEmpty())
        assertEquals("Studio 808", studio.first().name)

        val tgg = LocalPlaces.search("TGG")
        assertTrue(tgg.isNotEmpty())
        assertEquals("TGG HQ", tgg.first().name)
    }

    @Test
    fun emptyQueryAndLimit() {
        assertEquals(8, LocalPlaces.search("").size)
        assertEquals(3, LocalPlaces.search("", 3).size)
        assertTrue(LocalPlaces.search("zzzz-no-match").isEmpty())
    }

    @Test
    fun nearestReturnsClosestPlace() {
        val medical = LocalPlaces.nearest(GeoPoint(34.7041, -81.1965))
        assertEquals("Chester Medical Center", medical.name)
    }
}
