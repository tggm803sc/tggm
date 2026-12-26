package com.tgg.maps.features

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class SavedPlace(
    val slot: String,
    val label: String,
    val name: String,
    val address: String,
    val lat: Double,
    val lon: Double,
)

data class ParkingSpot(
    val lat: Double,
    val lon: Double,
    val note: String,
    val savedAtMillis: Long,
)

data class TripRecord(
    val id: String,
    val destinationName: String,
    val startedAtMillis: Long,
    val endedAtMillis: Long,
    val distanceMeters: Double,
    val durationSeconds: Double,
    val routeSource: String,
    val profile: String,
)

/** Pure JSON codecs for saved places and private trip history. */
object SavedPlacesCodec {
    const val MAX_HISTORY = 100

    fun encodePlaces(places: List<SavedPlace>): String {
        val arr = JSONArray()
        for (p in places) {
            arr.put(
                JSONObject()
                    .put("slot", p.slot)
                    .put("label", p.label)
                    .put("name", p.name)
                    .put("address", p.address)
                    .put("lat", p.lat)
                    .put("lon", p.lon)
            )
        }
        return arr.toString()
    }

    fun decodePlaces(raw: String?): List<SavedPlace> {
        if (raw.isNullOrBlank()) return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            val out = ArrayList<SavedPlace>(arr.length())
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val slot = o.optString("slot", "").trim()
                val name = o.optString("name", "").trim()
                if (slot.isEmpty() || name.isEmpty()) continue
                val lat = o.optDouble("lat", Double.NaN)
                val lon = o.optDouble("lon", Double.NaN)
                if (!lat.isFinite() || !lon.isFinite()) continue
                if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) continue
                out.add(
                    SavedPlace(
                        slot = slot,
                        label = o.optString("label", slot).ifBlank { slot },
                        name = name,
                        address = o.optString("address", ""),
                        lat = lat,
                        lon = lon,
                    )
                )
            }
            out
        }.getOrDefault(emptyList())
    }

    fun encodeHistory(records: List<TripRecord>): String {
        val arr = JSONArray()
        for (r in records) {
            arr.put(
                JSONObject()
                    .put("id", r.id)
                    .put("destinationName", r.destinationName)
                    .put("startedAtMillis", r.startedAtMillis)
                    .put("endedAtMillis", r.endedAtMillis)
                    .put("distanceMeters", r.distanceMeters)
                    .put("durationSeconds", r.durationSeconds)
                    .put("routeSource", r.routeSource)
                    .put("profile", r.profile)
            )
        }
        return arr.toString()
    }

    fun decodeHistory(raw: String?, max: Int = MAX_HISTORY): List<TripRecord> {
        if (raw.isNullOrBlank()) return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            val out = ArrayList<TripRecord>(arr.length())
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val id = o.optString("id", "").trim()
                val dest = o.optString("destinationName", "").trim()
                if (id.isEmpty() || dest.isEmpty()) continue
                val started = o.optLong("startedAtMillis", -1L)
                val ended = o.optLong("endedAtMillis", started)
                if (started < 0L) continue
                out.add(
                    TripRecord(
                        id = id,
                        destinationName = dest,
                        startedAtMillis = started,
                        endedAtMillis = if (ended < started) started else ended,
                        distanceMeters = o.optDouble("distanceMeters", 0.0).let { if (it.isFinite() && it >= 0) it else 0.0 },
                        durationSeconds = o.optDouble("durationSeconds", 0.0).let { if (it.isFinite() && it >= 0) it else 0.0 },
                        routeSource = o.optString("routeSource", ""),
                        profile = o.optString("profile", "driving"),
                    )
                )
            }
            out.sortedByDescending { it.startedAtMillis }.take(max.coerceAtLeast(0))
        }.getOrDefault(emptyList())
    }

    fun capHistory(records: List<TripRecord>, max: Int = MAX_HISTORY): List<TripRecord> =
        records.sortedByDescending { it.startedAtMillis }.take(max.coerceAtLeast(0))
}

/**
 * On-device private store for home, work, favorites, parking memory and trip
 * history. Data stays in private SharedPreferences and is never uploaded.
 */
class SavedPlacesStore(context: Context) {
    private val prefs = context.applicationContext
        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun places(): List<SavedPlace> =
        SavedPlacesCodec.decodePlaces(prefs.getString(KEY_PLACES, null))

    private fun savePlaces(places: List<SavedPlace>) {
        prefs.edit().putString(KEY_PLACES, SavedPlacesCodec.encodePlaces(places)).apply()
    }

    fun getHome(): SavedPlace? = places().firstOrNull { it.slot == SLOT_HOME }

    fun getWork(): SavedPlace? = places().firstOrNull { it.slot == SLOT_WORK }

    fun setHome(place: SavedPlace) = upsert(place.copy(slot = SLOT_HOME, label = "Home"))

    fun setWork(place: SavedPlace) = upsert(place.copy(slot = SLOT_WORK, label = "Work"))

    fun favorites(): List<SavedPlace> = places().filter { it.slot.startsWith(SLOT_FAVORITE_PREFIX) }

    fun addFavorite(name: String, address: String, lat: Double, lon: Double): SavedPlace {
        val id = "favorite:" + UUID.randomUUID().toString()
        val place = SavedPlace(id, name.trim().ifEmpty { "Favorite" }, name.trim().ifEmpty { "Favorite" }, address.trim(), lat, lon)
        savePlaces(places() + place)
        return place
    }

    fun removeFavorite(id: String) {
        savePlaces(places().filterNot { it.slot == id })
    }

    private fun upsert(place: SavedPlace) {
        val rest = places().filterNot { it.slot == place.slot }
        savePlaces(rest + place)
    }

    fun parking(): ParkingSpot? {
        val raw = prefs.getString(KEY_PARKING, null) ?: return null
        return runCatching {
            JSONObject(raw).let {
                ParkingSpot(
                    lat = it.optDouble("lat", Double.NaN),
                    lon = it.optDouble("lon", Double.NaN),
                    note = it.optString("note", ""),
                    savedAtMillis = it.optLong("savedAtMillis", 0L),
                )
            }
        }.getOrNull()?.takeIf { it.lat.isFinite() && it.lon.isFinite() }
    }

    fun setParking(spot: ParkingSpot) {
        val json = JSONObject()
            .put("lat", spot.lat)
            .put("lon", spot.lon)
            .put("note", spot.note)
            .put("savedAtMillis", spot.savedAtMillis)
        prefs.edit().putString(KEY_PARKING, json.toString()).apply()
    }

    fun clearParking() {
        prefs.edit().remove(KEY_PARKING).apply()
    }

    fun history(): List<TripRecord> =
        SavedPlacesCodec.decodeHistory(prefs.getString(KEY_HISTORY, null))

    fun addTrip(record: TripRecord) {
        val list = SavedPlacesCodec.capHistory(history() + record)
        prefs.edit().putString(KEY_HISTORY, SavedPlacesCodec.encodeHistory(list)).apply()
    }

    fun clearHistory() {
        prefs.edit().remove(KEY_HISTORY).apply()
    }

    fun clearAll() {
        prefs.edit().clear().apply()
    }

    companion object {
        const val PREFS_NAME = "tgg_maps_saved_places"
        const val SLOT_HOME = "home"
        const val SLOT_WORK = "work"
        const val SLOT_FAVORITE_PREFIX = "favorite:"
        private const val KEY_PLACES = "saved_places_v1"
        private const val KEY_PARKING = "parking_v1"
        private const val KEY_HISTORY = "trip_history_v1"
    }
}
