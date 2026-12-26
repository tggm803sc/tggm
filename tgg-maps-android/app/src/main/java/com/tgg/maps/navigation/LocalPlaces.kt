package com.tgg.maps.navigation

import java.util.Locale

/**
 * Bundled regional places around Chester SC, Rock Hill SC and Charlotte NC.
 * Coordinates are approximate public map locations and work without a network.
 */
object LocalPlaces {
    val all: List<Place> = listOf(
        Place("local-tgg-hq", "TGG HQ", "142 Main Street, Chester, SC 29706", GeoPoint(34.7049, -81.2143), "headquarters"),
        Place("local-studio-808", "Studio 808", "808 Saluda Road, Chester, SC 29706", GeoPoint(34.7075, -81.2118), "studio"),
        Place("local-vault", "The Vault", "120 Center Street, Chester, SC 29706", GeoPoint(34.7032, -81.2160), "music"),
        Place("local-cyclone-field", "Chester High School / Cyclone Field", "1330 Lancaster Highway, Chester, SC 29706", GeoPoint(34.7136, -81.2188), "school"),
        Place("local-chester-medical", "Chester Medical Center", "1 Medical Park Drive, Chester, SC 29706", GeoPoint(34.7040, -81.1960), "hospital"),
        Place("local-palmetto-chester", "Palmetto Grocery & Fuel Chester", "2000 Columbia Road, Chester, SC 29706", GeoPoint(34.6995, -81.2205), "grocery"),
        Place("local-chester-post", "Chester Post Office", "140 Saluda Street, Chester, SC 29706", GeoPoint(34.7055, -81.2126), "post_office"),
        Place("local-chester-fire", "Chester Fire Station One", "100 Columbia Street, Chester, SC 29706", GeoPoint(34.7060, -81.2148), "fire_station"),
        Place("local-fountain-park", "Rock Hill Fountain Park", "300 East Main Street, Rock Hill, SC 29730", GeoPoint(34.9249, -81.0305), "park"),
        Place("local-winthrop", "Winthrop University", "701 Oakland Avenue, Rock Hill, SC 29733", GeoPoint(34.9385, -81.0305), "university"),
        Place("local-york-tech", "York Technical College", "452 South Anderson Road, Rock Hill, SC 29730", GeoPoint(34.9515, -81.0030), "college"),
        Place("local-exit-79", "Rock Hill Exit 79 / Dave Lyle Boulevard", "I-77 Exit 79, Dave Lyle Boulevard, Rock Hill, SC 29730", GeoPoint(34.9760, -81.0185), "highway"),
        Place("local-exit-85", "Fort Mill Exit 85 / SC-160", "I-77 Exit 85, SC-160, Fort Mill, SC 29708", GeoPoint(35.0350, -80.9400), "highway"),
        Place("local-piedmont", "Piedmont Medical Center", "222 South Herlong Avenue, Rock Hill, SC 29732", GeoPoint(34.9390, -81.0390), "hospital"),
        Place("local-uncc-belk", "UNC Charlotte Belk Plaza", "9201 University City Boulevard, Charlotte, NC 28223", GeoPoint(35.3075, -80.7350), "university"),
        Place("local-imaginon", "Charlotte ImaginOn", "300 East 7th Street, Charlotte, NC 28202", GeoPoint(35.2270, -80.8380), "library"),
        Place("local-charlotte-fire", "Charlotte Fire Station 1", "222 South Boulevard, Charlotte, NC 28203", GeoPoint(35.2245, -80.8290), "fire_station"),
        Place("local-exit-55", "I-77 Exit 55 / SC-97 Great Falls Approach", "I-77 Exit 55, SC-97, Great Falls, SC 29055", GeoPoint(34.6250, -81.0150), "highway"),
        Place("local-us-321", "US-321 Lowrys Highway", "US-321 Lowrys Highway, Chester County, SC 29706", GeoPoint(34.6800, -81.2400), "highway")
    )

    fun search(query: String, limit: Int = 8): List<Place> {
        val q = query.trim().lowercase(Locale.US)
        if (q.isEmpty()) return all.take(limit.coerceAtLeast(0))
        val tokens = q.split(Regex("\\s+")).filter { it.isNotEmpty() }
        val scored = ArrayList<Pair<Int, Place>>()
        for (place in all) {
            val name = place.name.lowercase(Locale.US)
            val address = place.address.lowercase(Locale.US)
            val category = place.category.lowercase(Locale.US)
            val haystack = "$name $address $category"
            if (!tokens.all { haystack.contains(it) }) continue
            var score = 0
            if (name == q) score += 100
            if (name.startsWith(q)) score += 80
            if (name.contains(q)) score += 60
            if (address.contains(q)) score += 30
            if (category.contains(q)) score += 15
            for (token in tokens) {
                if (name.contains(token)) score += 12
                if (address.contains(token)) score += 4
                if (category.contains(token)) score += 3
            }
            scored.add(score to place)
        }
        return scored
            .sortedWith(compareByDescending<Pair<Int, Place>> { it.first }.thenBy { it.second.name })
            .take(limit.coerceAtLeast(0))
            .map { it.second }
    }

    fun nearest(point: GeoPoint): Place {
        return all.minByOrNull { GeoMath.haversineMeters(point, it.point) } ?: all.first()
    }
}
