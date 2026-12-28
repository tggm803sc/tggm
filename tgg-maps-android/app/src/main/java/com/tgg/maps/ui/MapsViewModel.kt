package com.tgg.maps.ui

import android.Manifest
import android.annotation.SuppressLint
import android.app.Application
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Looper
import android.speech.tts.TextToSpeech
import androidx.core.content.ContextCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.tgg.maps.data.ConnectOverview
import com.tgg.maps.data.NavigationApi
import com.tgg.maps.data.OfflineGraphManager
import com.tgg.maps.data.SettingsStore
import com.tgg.maps.data.OllamaProbe
import com.tgg.maps.data.OllamaModelTest
import com.tgg.maps.data.StarAiClient
import com.tgg.maps.data.StarAiReply
import com.tgg.maps.data.TggConnectClient
import com.tgg.maps.car.CarTripState
import com.tgg.maps.features.EcosystemBridge
import com.tgg.maps.features.GpsPolicy
import com.tgg.maps.features.NearbyApi
import com.tgg.maps.features.NearbyCategory
import com.tgg.maps.features.NoTrafficAdapter
import com.tgg.maps.features.OpenTrafficFeedAdapter
import com.tgg.maps.features.ParkingSpot
import com.tgg.maps.features.SavedPlace
import com.tgg.maps.features.SavedPlacesStore
import com.tgg.maps.features.StreetImagery
import com.tgg.maps.features.TrafficResult
import com.tgg.maps.features.TrafficService
import com.tgg.maps.features.TravelProfile
import com.tgg.maps.features.TripRecord
import com.tgg.maps.features.VoiceCommand
import com.tgg.maps.features.VoiceCommands
import com.tgg.maps.map.MapConfig
import com.tgg.maps.navigation.GeoMath
import com.tgg.maps.navigation.GeoPoint
import com.tgg.maps.navigation.LocalPlaces
import com.tgg.maps.navigation.NavigationEngine
import com.tgg.maps.navigation.NavigationSnapshot
import com.tgg.maps.navigation.OfflineRouteOptions
import com.tgg.maps.navigation.Place
import com.tgg.maps.navigation.Route
import com.tgg.maps.navigation.RouteStep
import com.tgg.maps.navigation.VoiceGuide
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.offline.OfflineManager
import org.maplibre.android.offline.OfflineRegion
import org.maplibre.android.offline.OfflineRegionStatus
import org.maplibre.android.offline.OfflineTilePyramidRegionDefinition
import java.util.Locale
import java.util.UUID

data class ChatMessage(
    val fromUser: Boolean,
    val text: String,
    val source: String? = null,
)

data class OfflineRegionUi(
    val id: Long,
    val name: String,
    val state: String,
    val progress: Float,
    val complete: Boolean,
)

data class OfflineGraphUi(
    val id: String,
    val name: String,
    val installed: Boolean,
    val sizeBytes: Long,
)

data class MapsUiState(
    val userLocation: GeoPoint = MapConfig.CHESTER_CENTER,
    val hasGpsFix: Boolean = false,
    val gpsStatus: String = "GPS waiting for a fix",
    val gpsPolicyLabel: String = "",
    val gpsBatterySaver: Boolean = false,
    val speedMps: Double = 0.0,
    val query: String = "",
    val searchResults: List<Place> = emptyList(),
    val searchBusy: Boolean = false,
    val searchMessage: String? = null,
    val destination: Place? = null,
    val route: Route? = null,
    val primaryRoute: Route? = null,
    val activeAlternativeIndex: Int = 0,
    val navigationActive: Boolean = false,
    val snapshot: NavigationSnapshot? = null,
    val currentStepIndex: Int = 0,
    val rerouting: Boolean = false,
    val rerouteCount: Int = 0,
    val routeNotice: String? = null,
    val voiceEnabled: Boolean = true,
    val is3D: Boolean = false,
    val followUser: Boolean = true,
    val recenterTick: Int = 0,
    val lastSpoken: String? = null,
    val profile: TravelProfile = TravelProfile.DRIVING,
    val avoidTolls: Boolean = false,
    val starMessages: List<ChatMessage> = listOf(
        ChatMessage(
            fromUser = false,
            text = "Star AI ready. Ask about your route or say \"take me to Studio 808\". " +
                "Hands-free commands: \"avoid tolls\", \"save parking\", \"walking mode\", \"find gas\".",
        )
    ),
    val starBusy: Boolean = false,
    val ollamaProbeBusy: Boolean = false,
    val ollamaProbe: OllamaProbe? = null,
    val ollamaModelTestBusy: Boolean = false,
    val ollamaModelTest: OllamaModelTest? = null,
    val connectOverview: ConnectOverview? = null,
    val connectBusy: Boolean = false,
    val connectMessage: String? = null,
    val offlineRegions: List<OfflineRegionUi> = emptyList(),
    val offlineGraphs: List<OfflineGraphUi> = emptyList(),
    val offlineMessage: String? = null,
    val settingsMessage: String? = null,
    val home: SavedPlace? = null,
    val work: SavedPlace? = null,
    val favorites: List<SavedPlace> = emptyList(),
    val parking: ParkingSpot? = null,
    val tripHistory: List<TripRecord> = emptyList(),
    val toolsMessage: String? = null,
    val trafficStatus: String = "No live traffic data.",
    val streetImageryMessage: String = "Street imagery off. Add a free Mapillary token in Settings, or open Mapillary web.",
) {
    val activeInstruction: String
        get() = snapshot?.instruction ?: route?.steps?.firstOrNull()?.instruction ?: "Planning route"
}

class MapsViewModel(app: Application) : AndroidViewModel(app) {

    private val settings = SettingsStore(app)
    private val navigationApi = NavigationApi()
    private val starAiClient = StarAiClient(
        baseUrlProvider = { settings.ollamaUrl },
        modelProvider = { settings.ollamaModel },
    )
    private val connectClient = TggConnectClient(
        baseUrlProvider = { settings.connectUrl },
        tokenProvider = { settings.connectToken },
    )
    private val graphManager = OfflineGraphManager(app)
    private val nearbyApi = NearbyApi()
    private val savedPlaces = SavedPlacesStore(app)
    private val gpsPolicy = GpsPolicy()
    private val engine = NavigationEngine()
    private val voiceGuide = VoiceGuide()
    private val locationManager =
        app.getSystemService(Application.LOCATION_SERVICE) as LocationManager

    private val _state = MutableStateFlow(
        MapsUiState(
            voiceEnabled = settings.voiceEnabled,
            avoidTolls = settings.avoidTolls,
            gpsBatterySaver = settings.gpsBatterySaver,
        )
    )
    val state: StateFlow<MapsUiState> = _state.asStateFlow()

    private var searchJob: Job? = null
    private var gpsStarted = false
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var tripStartedAtMillis: Long? = null
    private var tripRecorded = false
    private var stationaryFixes = 0
    private var fixesSincePolicy = 0
    private var lastMinTimeMs = -1L
    private var lastMinDistanceM = -1f

    private val locationListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            val speed = if (location.hasSpeed()) location.speed.toDouble() else 0.0
            onNewLocation(GeoPoint(location.latitude, location.longitude), fromGps = true, speedMps = speed)
        }
    }

    init {
        tts = TextToSpeech(app.applicationContext) { status ->
            val ok = status == TextToSpeech.SUCCESS
            ttsReady = ok
            if (ok) {
                runCatching { tts?.language = Locale.US }
            }
        }
        refreshSaved()
        viewModelScope.launch {
            state.collect { s ->
                val snap = s.snapshot
                CarTripState.update(
                    CarTripState.Data(
                        active = s.navigationActive,
                        destination = s.destination?.name ?: "No destination",
                        instruction = snap?.instruction
                            ?: s.route?.steps?.firstOrNull()?.instruction
                            ?: "Plan a route on your phone to start.",
                        remaining = if (s.navigationActive && snap != null) {
                            GeoMath.formatDistance(snap.distanceRemainingMeters)
                        } else "",
                        routeSource = s.route?.source ?: "",
                        updatedAtMillis = System.currentTimeMillis(),
                    )
                )
            }
        }
    }

    // ---------------------------------------------------------------- GPS

    fun hasLocationPermission(): Boolean {
        val context = getApplication<Application>()
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED
    }

    @SuppressLint("MissingPermission")
    fun startGps() {
        val context = getApplication<Application>()
        if (!hasLocationPermission()) {
            _state.update { it.copy(gpsStatus = "Location permission not granted") }
            return
        }
        val providers = activeProviders()
        if (providers.isEmpty()) {
            _state.update { it.copy(gpsStatus = "Location services are off") }
            return
        }
        gpsStarted = true
        lastMinTimeMs = -1L
        lastMinDistanceM = -1f
        for (provider in providers) {
            runCatching {
                val last = locationManager.getLastKnownLocation(provider)
                if (last != null) {
                    onNewLocation(GeoPoint(last.latitude, last.longitude), fromGps = true)
                }
            }
        }
        applyGpsPolicy(force = true)
        _state.update {
            if (it.hasGpsFix) it else it.copy(gpsStatus = "GPS searching...")
        }
    }

    private fun activeProviders(): List<String> {
        return listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
        ).filter { provider ->
            runCatching { locationManager.isProviderEnabled(provider) }.getOrDefault(false)
        }
    }

    @SuppressLint("MissingPermission")
    private fun applyGpsPolicy(force: Boolean = false) {
        if (!gpsStarted || !hasLocationPermission()) return
        val current = _state.value
        val policy = gpsPolicy.policyFor(
            navigationActive = current.navigationActive,
            speedMetersPerSecond = current.speedMps,
            batterySaver = current.gpsBatterySaver,
            stationaryFixes = stationaryFixes,
        )
        if (!force && policy.minTimeMs == lastMinTimeMs && policy.minDistanceMeters == lastMinDistanceM) {
            return
        }
        val providers = activeProviders()
        if (providers.isEmpty()) return
        lastMinTimeMs = policy.minTimeMs
        lastMinDistanceM = policy.minDistanceMeters
        fixesSincePolicy = 0
        locationManager.removeUpdates(locationListener)
        for (provider in providers) {
            runCatching {
                locationManager.requestLocationUpdates(
                    provider,
                    policy.minTimeMs,
                    policy.minDistanceMeters,
                    locationListener,
                    Looper.getMainLooper(),
                )
            }
        }
        _state.update { it.copy(gpsPolicyLabel = policy.description) }
    }

    fun onPermissionDenied() {
        _state.update { it.copy(gpsStatus = "Location permission denied") }
    }

    private fun onNewLocation(point: GeoPoint, fromGps: Boolean = false, speedMps: Double = 0.0) {
        val current = _state.value
        val route = current.route
        val gpsLabel = if (fromGps) "GPS active" else current.gpsStatus
        val spd = if (speedMps.isFinite()) speedMps.coerceAtLeast(0.0) else current.speedMps
        stationaryFixes = if (spd < 0.5) stationaryFixes + 1 else 0
        if (!current.navigationActive || route == null) {
            _state.update {
                it.copy(
                    userLocation = point,
                    hasGpsFix = it.hasGpsFix || fromGps,
                    gpsStatus = gpsLabel,
                    speedMps = spd,
                )
            }
            fixesSincePolicy += 1
            if (fixesSincePolicy >= 5) applyGpsPolicy()
            return
        }

        var stepIndex = current.currentStepIndex
        while (stepIndex < route.steps.size - 1 &&
            GeoMath.haversineMeters(point, route.steps[stepIndex].location) < 22.0
        ) {
            stepIndex += 1
        }
        val snapshot = engine.onLocation(point, route, stepIndex)
        val cue = if (current.voiceEnabled) voiceGuide.nextCue(snapshot, route) else null
        if (cue != null) speak(cue)
        if (snapshot.arrived) {
            recordTripIfNeeded(route, current.destination)
            _state.update {
                it.copy(
                    userLocation = point,
                    hasGpsFix = it.hasGpsFix || fromGps,
                    gpsStatus = gpsLabel,
                    speedMps = spd,
                    currentStepIndex = stepIndex,
                    snapshot = snapshot,
                    navigationActive = false,
                    lastSpoken = cue ?: it.lastSpoken,
                    routeNotice = "Arrived at ${current.destination?.name ?: "destination"}",
                    gpsPolicyLabel = gpsPolicy.policyFor(false, spd, it.gpsBatterySaver, stationaryFixes).description,
                )
            }
            applyGpsPolicy(force = true)
            return
        }
        _state.update {
            it.copy(
                userLocation = point,
                hasGpsFix = it.hasGpsFix || fromGps,
                gpsStatus = gpsLabel,
                speedMps = spd,
                currentStepIndex = stepIndex,
                snapshot = snapshot,
                lastSpoken = cue ?: it.lastSpoken,
            )
        }
        fixesSincePolicy += 1
        if (fixesSincePolicy >= 5) applyGpsPolicy()
        if (snapshot.shouldReroute && !current.rerouting) {
            reroute(point)
        }
    }

    private fun recordTripIfNeeded(route: Route, destination: Place?) {
        if (tripRecorded || destination == null) return
        tripRecorded = true
        val now = System.currentTimeMillis()
        val started = tripStartedAtMillis ?: now
        savedPlaces.addTrip(
            TripRecord(
                id = UUID.randomUUID().toString(),
                destinationName = destination.name,
                startedAtMillis = started,
                endedAtMillis = now,
                distanceMeters = route.distanceMeters,
                durationSeconds = route.durationSeconds,
                routeSource = route.source,
                profile = route.profile,
            )
        )
        refreshSaved()
    }

    // ------------------------------------------------------------- Search / routing

    fun search(query: String) {
        _state.update { it.copy(query = query) }
        searchJob?.cancel()
        searchJob = viewModelScope.launch {
            _state.update { it.copy(searchBusy = true) }
            val local = LocalPlaces.search(query, 8)
            if (query.isBlank()) {
                _state.update {
                    it.copy(
                        searchResults = local,
                        searchBusy = false,
                        searchMessage = "Bundled regional places (offline)",
                    )
                }
                return@launch
            }
            val remote = try {
                navigationApi.searchPlaces(query)
            } catch (_: Exception) {
                null
            }
            val merged = (remote.orEmpty() + local)
                .distinctBy { it.name.lowercase(Locale.US) }
                .take(10)
            val message = when {
                remote == null -> "Offline: showing bundled regional places."
                remote.isEmpty() -> "No OSM match. Showing bundled regional places."
                else -> "OpenStreetMap results + bundled places."
            }
            _state.update {
                it.copy(
                    searchResults = merged,
                    searchBusy = false,
                    searchMessage = message,
                )
            }
        }
    }

    fun clearSearch() {
        searchJob?.cancel()
        _state.update { it.copy(query = "", searchResults = emptyList(), searchMessage = null, searchBusy = false) }
    }

    fun startRoute(place: Place) {
        tripStartedAtMillis = System.currentTimeMillis()
        tripRecorded = false
        planRouteTo(place, isReroute = false)
    }

    private fun planRouteTo(place: Place, isReroute: Boolean) {
        viewModelScope.launch {
            val from = _state.value.userLocation
            _state.update {
                it.copy(
                    destination = place,
                    query = place.name,
                    searchResults = emptyList(),
                    searchMessage = null,
                    snapshot = null,
                    navigationActive = false,
                    rerouting = isReroute,
                    currentStepIndex = 0,
                    routeNotice = if (isReroute) "Rerouting..." else "Planning route to ${place.name}...",
                    followUser = true,
                )
            }
            engine.reset()
            voiceGuide.reset()
            val plan = computeRoute(from, place, isReroute)
            val route = plan.route
            _state.update {
                it.copy(
                    route = route,
                    primaryRoute = route,
                    activeAlternativeIndex = 0,
                    routeNotice = plan.notice,
                    currentStepIndex = 0,
                    rerouteCount = if (isReroute) it.rerouteCount + 1 else 0,
                    navigationActive = true,
                    followUser = true,
                    rerouting = false,
                    snapshot = null,
                )
            }
            applyGpsPolicy(force = true)
            onNewLocation(from)
            refreshTraffic(route)
        }
    }

    private data class RoutePlan(val route: Route, val notice: String)

    private suspend fun computeRoute(from: GeoPoint, destination: Place, isReroute: Boolean): RoutePlan {
        val profile = _state.value.profile
        val avoid = _state.value.avoidTolls
        val alternatives = !isReroute
        var offlineTried = false
        var offlineRoute: Route? = null
        var offlineError: String? = null
        fun tryOffline(): Route? {
            if (!offlineTried) {
                offlineTried = true
                offlineRoute = try {
                    graphManager.route(
                        from,
                        destination.point,
                        OfflineRouteOptions(
                            profile = profile,
                            avoidTolls = avoid,
                            alternatives = alternatives,
                        ),
                    )
                } catch (e: Exception) {
                    offlineError = e.message
                    null
                }
            }
            return offlineRoute
        }
        var onlineRoute: Route? = null
        var onlineError: String? = null
        suspend fun tryOnline(): Route? {
            if (onlineRoute == null && onlineError == null) {
                try {
                    onlineRoute = navigationApi.route(
                        from = from,
                        to = destination.point,
                        profile = profile,
                        avoidTolls = avoid,
                        alternatives = alternatives,
                    )
                } catch (e: Exception) {
                    onlineError = e.message
                }
            }
            return onlineRoute
        }

        val profileNote = "${profile.label}${if (avoid) " · avoid tolls" else ""}"
        if (avoid) {
            val off = tryOffline()
            if (off != null) {
                val notice = if (isReroute) {
                    "Off route. Rerouted via offline road graph ($profileNote)."
                } else {
                    "Offline road route: OSM road graph ($profileNote)."
                }
                return RoutePlan(off, notice)
            }
            val on = tryOnline()
            if (on != null) {
                val notice = if (isReroute) {
                    "Off route. Rerouted via OSRM ($profileNote)."
                } else {
                    "Route ready: OSRM + OpenStreetMap ($profileNote)."
                }
                return RoutePlan(on, notice)
            }
        } else {
            val on = tryOnline()
            if (on != null) {
                val notice = if (isReroute) {
                    "Off route. Rerouted via OSRM ($profileNote)."
                } else {
                    "Route ready: OSRM + OpenStreetMap ($profileNote)."
                }
                return RoutePlan(on, notice)
            }
            val off = tryOffline()
            if (off != null) {
                val notice = if (isReroute) {
                    "Off route. Rerouted via offline road graph ($profileNote)."
                } else {
                    "Offline road route: OSM road graph ($profileNote)."
                }
                return RoutePlan(off, notice)
            }
        }
        val direct = offlineDirectRoute(from, destination, profile)
        val reason = (offlineError ?: onlineError ?: "").ifBlank { "network unavailable" }
        val notice = if (isReroute) {
            "Off route. Network unavailable: offline direct reroute."
        } else {
            "Offline route: network unavailable, direct line to destination."
        }
        return RoutePlan(direct, "$notice ($reason)")
    }

    fun stopNavigation(clearRoute: Boolean = true) {
        val current = _state.value
        if (current.navigationActive && current.route != null) {
            recordTripIfNeeded(current.route, current.destination)
        }
        engine.reset()
        voiceGuide.reset()
        tripStartedAtMillis = null
        _state.update {
            if (clearRoute) {
                it.copy(
                    navigationActive = false,
                    route = null,
                    primaryRoute = null,
                    activeAlternativeIndex = 0,
                    snapshot = null,
                    destination = null,
                    currentStepIndex = 0,
                    rerouting = false,
                    routeNotice = null,
                    lastSpoken = null,
                    trafficStatus = "No live traffic data.",
                )
            } else {
                it.copy(
                    navigationActive = false,
                    snapshot = null,
                    currentStepIndex = 0,
                    rerouting = false,
                    routeNotice = null,
                    lastSpoken = null,
                )
            }
        }
        applyGpsPolicy(force = true)
    }

    private fun reroute(from: GeoPoint) {
        val destination = _state.value.destination ?: return
        if (_state.value.rerouting) return
        planRouteTo(destination, isReroute = true)
    }

    private fun offlineDirectRoute(from: GeoPoint, destination: Place, profile: TravelProfile): Route {
        val to = destination.point
        val distance = GeoMath.haversineMeters(from, to)
        val speed = profile.defaultSpeedKph() / 3.6
        val duration = distance / speed.coerceAtLeast(1.0)
        val steps = listOf(
            RouteStep("Head toward ${destination.name}", "depart", distance, duration, from),
            RouteStep("Arrive at ${destination.name}", "arrive", 0.0, 0.0, to),
        )
        return Route(
            points = listOf(from, to),
            steps = steps,
            distanceMeters = distance,
            durationSeconds = duration,
            source = "offline-direct",
            profile = profile.id,
            avoidsTolls = _state.value.avoidTolls,
        )
    }

    fun selectAlternative(index: Int) {
        val current = _state.value
        val base = current.primaryRoute ?: current.route ?: return
        val selected = if (index <= 0) base else base.alternatives.getOrNull(index - 1) ?: return
        val chosen = selected.copy(alternatives = base.alternatives)
        engine.reset()
        voiceGuide.reset()
        _state.update {
            it.copy(
                route = chosen,
                activeAlternativeIndex = if (index <= 0) 0 else index,
                currentStepIndex = 0,
                snapshot = null,
                routeNotice = if (index <= 0) {
                    "Route ready: primary route (${it.profile.label})."
                } else {
                    "Route ready: alternative $index (${it.profile.label})."
                },
            )
        }
        onNewLocation(current.userLocation)
        refreshTraffic(chosen)
    }

    // ------------------------------------------------------------- Demo GPS

    /** Moves a simulated fix toward the next maneuver. Useful on emulators and for tests. */
    fun simulateAdvance() {
        val current = _state.value
        val route = current.route ?: return
        if (!current.navigationActive) return
        val target = route.steps.getOrNull(current.currentStepIndex)?.location
            ?: route.points.lastOrNull()
            ?: return
        val from = current.userLocation
        val distance = GeoMath.haversineMeters(from, target)
        if (distance < 1.0) return
        val stepMeters = minOf(140.0, distance)
        val fraction = stepMeters / distance
        val next = GeoPoint(
            from.lat + (target.lat - from.lat) * fraction,
            from.lon + (target.lon - from.lon) * fraction,
        )
        onNewLocation(next)
    }

    /** Feeds three off-route fixes so the reroute threshold is reached. */
    fun simulateOffRoute() {
        val current = _state.value
        val route = current.route ?: return
        if (!current.navigationActive) return
        val target = route.steps.getOrNull(current.currentStepIndex)?.location
            ?: route.points.lastOrNull()
            ?: return
        val offset = if (current.userLocation.lat >= target.lat) 0.0012 else -0.0012
        val offPoint = GeoPoint(current.userLocation.lat + offset, current.userLocation.lon + offset)
        onNewLocation(offPoint)
        onNewLocation(offPoint)
        onNewLocation(offPoint)
    }

    // ------------------------------------------------------------- Controls / profiles

    fun toggle3D() = _state.update { it.copy(is3D = !it.is3D) }

    fun setVoiceEnabled(enabled: Boolean) {
        settings.voiceEnabled = enabled
        _state.update { it.copy(voiceEnabled = enabled) }
    }

    fun recenter() = _state.update { it.copy(recenterTick = it.recenterTick + 1, followUser = true) }

    fun stopFollowing() = _state.update { it.copy(followUser = false) }

    fun cycleProfile() {
        val next = TravelProfile.entries[(_state.value.profile.ordinal + 1) % TravelProfile.entries.size]
        setProfile(next)
    }

    fun setProfile(profile: TravelProfile) {
        _state.update { it.copy(profile = profile) }
        replanCurrentIfNeeded("Profile set to ${profile.label}.")
    }

    fun setAvoidTolls(enabled: Boolean) {
        settings.avoidTolls = enabled
        _state.update { it.copy(avoidTolls = enabled) }
        replanCurrentIfNeeded(if (enabled) "Avoid tolls is ON." else "Avoid tolls is OFF.")
    }

    private fun replanCurrentIfNeeded(message: String) {
        val current = _state.value
        val destination = current.destination
        if (destination != null && current.route != null) {
            if (tripStartedAtMillis == null) tripStartedAtMillis = System.currentTimeMillis()
            planRouteTo(destination, isReroute = false)
            _state.update { it.copy(toolsMessage = "$message Replanning...") }
        } else {
            _state.update { it.copy(toolsMessage = message) }
        }
    }

    private fun speak(text: String) {
        if (!settings.voiceEnabled) return
        val localTts = tts ?: return
        if (ttsReady) {
            localTts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "tgg-maps-cue")
        }
    }

    // ------------------------------------------------------------- Saved places / parking / history

    private fun refreshSaved() {
        _state.update {
            it.copy(
                home = savedPlaces.getHome(),
                work = savedPlaces.getWork(),
                favorites = savedPlaces.favorites(),
                parking = savedPlaces.parking(),
                tripHistory = savedPlaces.history(),
            )
        }
    }

    private fun savedPlaceToPlace(saved: SavedPlace): Place = Place(
        id = "saved-${saved.slot}",
        name = saved.name,
        address = saved.address,
        point = GeoPoint(saved.lat, saved.lon),
        category = saved.label,
        source = "saved",
    )

    fun saveCurrentAsHome() = saveCurrentSlot("home")

    fun saveCurrentAsWork() = saveCurrentSlot("work")

    private fun saveCurrentSlot(slot: String) {
        val place = _state.value.destination
        if (place == null) {
            _state.update { it.copy(toolsMessage = "Choose a destination first, then save it as ${slot}.") }
            return
        }
        val saved = SavedPlace(slot, slot.replaceFirstChar { it.uppercase(Locale.US) }, place.name, place.address, place.point.lat, place.point.lon)
        if (slot == "home") savedPlaces.setHome(saved) else savedPlaces.setWork(saved)
        refreshSaved()
        _state.update { it.copy(toolsMessage = "Saved ${place.name} as ${saved.label} on this device.") }
    }

    fun saveCurrentAsFavorite() {
        val place = _state.value.destination
        if (place == null) {
            _state.update { it.copy(toolsMessage = "Choose a destination first, then save it as a favorite.") }
            return
        }
        savedPlaces.addFavorite(place.name, place.address, place.point.lat, place.point.lon)
        refreshSaved()
        _state.update { it.copy(toolsMessage = "Saved ${place.name} to favorites on this device.") }
    }

    fun removeFavorite(slot: String) {
        savedPlaces.removeFavorite(slot)
        refreshSaved()
        _state.update { it.copy(toolsMessage = "Favorite removed.") }
    }

    fun navigateHome() = navigateSaved(savedPlaces.getHome(), "Home")

    fun navigateWork() = navigateSaved(savedPlaces.getWork(), "Work")

    fun navigateFavorite(slot: String) {
        navigateSaved(savedPlaces.favorites().firstOrNull { it.slot == slot }, "Favorite")
    }

    private fun navigateSaved(saved: SavedPlace?, label: String) {
        if (saved == null) {
            _state.update { it.copy(toolsMessage = "No $label saved yet. Choose a destination, then save it.") }
            return
        }
        startRoute(savedPlaceToPlace(saved))
    }

    fun saveParkingSpot() {
        val loc = _state.value.userLocation
        savedPlaces.setParking(
            ParkingSpot(loc.lat, loc.lon, "Parked here", System.currentTimeMillis())
        )
        refreshSaved()
        _state.update { it.copy(toolsMessage = "Parking spot saved on this device.") }
    }

    fun navigateParking() {
        val spot = savedPlaces.parking()
        if (spot == null) {
            _state.update { it.copy(toolsMessage = "No saved parking spot yet.") }
            return
        }
        startRoute(
            Place(
                id = "saved-parking",
                name = "Saved parking spot",
                address = String.format(Locale.US, "Parking saved at %.5f, %.5f", spot.lat, spot.lon),
                point = GeoPoint(spot.lat, spot.lon),
                category = "parking",
                source = "saved",
            )
        )
    }

    fun clearParking() {
        savedPlaces.clearParking()
        refreshSaved()
        _state.update { it.copy(toolsMessage = "Parking spot cleared.") }
    }

    fun clearTripHistory() {
        savedPlaces.clearHistory()
        refreshSaved()
        _state.update { it.copy(settingsMessage = "Private trip history cleared on this device.") }
    }

    // ------------------------------------------------------------- Nearby / traffic / imagery

    fun searchNearby(category: NearbyCategory) {
        viewModelScope.launch {
            _state.update {
                it.copy(
                    query = "",
                    searchBusy = true,
                    searchMessage = "Searching ${category.label} near you...",
                )
            }
            try {
                val results = nearbyApi.search(_state.value.userLocation, category, 4000)
                _state.update {
                    it.copy(
                        searchResults = results,
                        searchBusy = false,
                        searchMessage = if (results.isEmpty()) {
                            "No ${category.label} found within 4 km on OpenStreetMap."
                        } else {
                            "Nearby OpenStreetMap: ${category.label} (${results.size})."
                        },
                    )
                }
            } catch (e: Exception) {
                _state.update {
                    it.copy(
                        searchResults = emptyList(),
                        searchBusy = false,
                        searchMessage = "Nearby search needs a network connection (Overpass). No results invented.",
                    )
                }
            }
        }
    }

    private fun refreshTraffic(route: Route?) {
        if (route == null) {
            _state.update { it.copy(trafficStatus = "No live traffic data.") }
            return
        }
        viewModelScope.launch {
            val service = TrafficService(
                listOf(
                    NoTrafficAdapter(),
                    OpenTrafficFeedAdapter(urlProvider = { settings.trafficFeedUrl }),
                )
            )
            when (val result = service.fetch(route.points)) {
                is TrafficResult.Live -> _state.update {
                    it.copy(
                        trafficStatus = "Traffic feed: ${result.source}, ${result.segments.size} segments (updated from feed)."
                    )
                }
                is TrafficResult.Unavailable -> _state.update {
                    it.copy(trafficStatus = "Traffic: ${result.reason}")
                }
            }
        }
    }

    fun refreshStreetImageryStatus() {
        val config = StreetImagery.config(settings.mapillaryToken, true)
        _state.update { it.copy(streetImageryMessage = config.statusText) }
    }

    fun streetImageryUrl(): String =
        StreetImagery.photoSearchUrl(_state.value.userLocation.lat, _state.value.userLocation.lon)

    fun streetImageryAttribution(): String = StreetImagery.ATTRIBUTION

    // ------------------------------------------------------------- Star AI / hands-free

    fun askStar(prompt: String, shareTripContext: Boolean = false) {
        val clean = prompt.trim()
        if (clean.isEmpty()) return
        val command = VoiceCommands.parse(clean)
        if ((command is VoiceCommand.AskQuestion || command is VoiceCommand.None) && (_state.value.ollamaModelTestBusy || _state.value.starBusy)) return
        _state.update {
            it.copy(
                starMessages = it.starMessages + ChatMessage(fromUser = true, text = clean),
                starBusy = false,
            )
        }
        if (command !is VoiceCommand.AskQuestion && command !is VoiceCommand.None) {
            handleVoiceCommand(command, clean)
            return
        }
        _state.update { it.copy(starBusy = true) }
        viewModelScope.launch {
            val context = buildTripContext(_state.value)
            val reply: StarAiReply = starAiClient.ask(clean, context, shareContext = shareTripContext)
            _state.update {
                it.copy(
                    starMessages = it.starMessages + ChatMessage(
                        fromUser = false,
                        text = reply.text,
                        source = reply.source,
                    ),
                    starBusy = false,
                )
            }
        }
    }

    private fun starReply(text: String) {
        _state.update {
            it.copy(
                starMessages = it.starMessages + ChatMessage(fromUser = false, text = text, source = "command"),
                starBusy = false,
            )
        }
    }

    private fun handleVoiceCommand(command: VoiceCommand, original: String) {
        when (command) {
            is VoiceCommand.NavigateTo -> {
                val local = LocalPlaces.search(command.query, 1)
                if (local.isNotEmpty() && local[0].name.lowercase(Locale.US).contains(command.query.lowercase(Locale.US))) {
                    startRoute(local[0])
                    starReply("Starting route to ${local[0].name}.")
                } else {
                    search(command.query)
                    starReply("Searching for \"${command.query}\". Choose a result on the Map tab to start.")
                }
            }
            VoiceCommand.GoHome -> {
                val home = savedPlaces.getHome()
                if (home == null) starReply("No Home saved yet. Plan a route, then open Map tools and save it as Home.")
                else {
                    startRoute(savedPlaceToPlace(home))
                    starReply("Starting route to Home: ${home.name}.")
                }
            }
            VoiceCommand.GoWork -> {
                val work = savedPlaces.getWork()
                if (work == null) starReply("No Work saved yet. Plan a route, then open Map tools and save it as Work.")
                else {
                    startRoute(savedPlaceToPlace(work))
                    starReply("Starting route to Work: ${work.name}.")
                }
            }
            VoiceCommand.StartNavigation -> {
                val s = _state.value
                if (s.route == null) {
                    starReply("No route ready. Say \"take me to\" a place first.")
                } else if (s.navigationActive) {
                    starReply("Navigation is already active. ${s.activeInstruction}.")
                } else {
                    _state.update { it.copy(navigationActive = true) }
                    tripStartedAtMillis = System.currentTimeMillis()
                    tripRecorded = false
                    engine.reset()
                    voiceGuide.reset()
                    applyGpsPolicy(force = true)
                    onNewLocation(_state.value.userLocation)
                    starReply("Navigation started.")
                }
            }
            VoiceCommand.StopNavigation -> {
                val s = _state.value
                if (s.route == null && !s.navigationActive) starReply("No active navigation to stop.")
                else {
                    stopNavigation()
                    starReply("Navigation stopped.")
                }
            }
            is VoiceCommand.AvoidTolls -> {
                setAvoidTolls(command.on)
                starReply(if (command.on) "Avoid tolls is ON. Routes will skip toll roads when data is available." else "Avoid tolls is OFF.")
            }
            is VoiceCommand.SetVoice -> {
                setVoiceEnabled(command.on)
                starReply(if (command.on) "Voice directions are ON." else "Voice directions are muted.")
            }
            VoiceCommand.SaveParking -> {
                saveParkingSpot()
                starReply("Parking spot saved at your current location.")
            }
            VoiceCommand.NextStepInfo -> {
                val s = _state.value
                val route = s.route
                val snap = s.snapshot
                val step = route?.steps?.getOrNull(snap?.currentStepIndex ?: s.currentStepIndex)
                if (route == null) {
                    starReply("No active route.")
                } else if (snap == null || step == null) {
                    starReply("Route is ready. ${s.activeInstruction}.")
                } else {
                    val extra = buildList {
                        step.speedLimitKph?.takeIf { it > 0 }?.let { add("Speed limit $it km/h") }
                        step.laneHint?.let { add("Lanes: $it") }
                    }.joinToString(" · ")
                    starReply(
                        "Next: ${snap.instruction} in ${GeoMath.formatDistance(snap.distanceToNextStepMeters)}." +
                            if (extra.isNotEmpty()) " $extra." else ""
                    )
                }
            }
            is VoiceCommand.ChangeProfile -> {
                setProfile(command.profile)
                starReply("Travel profile set to ${command.profile.label}.")
            }
            is VoiceCommand.FindNearby -> {
                val category = NearbyCategory.fromId(command.category)
                if (category == null) {
                    starReply("I can search for gas stations, EV charging, food or grocery stores.")
                } else {
                    searchNearby(category)
                    starReply("Searching ${category.label} near you on OpenStreetMap.")
                }
            }
            is VoiceCommand.NavigateToFavorite -> {
                val fav = savedPlaces.favorites().firstOrNull {
                    it.name.lowercase(Locale.US).contains(command.name.lowercase(Locale.US))
                }
                if (fav == null) {
                    starReply("No saved favorite matches \"${command.name}\".")
                } else {
                    startRoute(savedPlaceToPlace(fav))
                    starReply("Starting route to favorite ${fav.name}.")
                }
            }
            is VoiceCommand.AskQuestion -> askStar(original)
            VoiceCommand.None -> Unit
        }
    }

    fun probeOllama(endpoint: String = settings.ollamaUrl) {
        if (_state.value.ollamaProbeBusy || _state.value.ollamaModelTestBusy) return
        _state.update { it.copy(ollamaProbeBusy = true, ollamaProbe = null) }
        viewModelScope.launch {
            try {
                val result = starAiClient.inspect(endpoint)
                _state.update { it.copy(ollamaProbe = result) }
            } finally {
                _state.update { it.copy(ollamaProbeBusy = false) }
            }
        }
    }

    // Only the explicit privacy-safe control calls this fixed model probe.
    fun testSavedOllamaModel() {
        if (_state.value.starBusy || _state.value.ollamaProbeBusy || _state.value.ollamaModelTestBusy) return
        _state.update { it.copy(ollamaModelTestBusy = true, ollamaModelTest = null) }
        viewModelScope.launch {
            try {
                val result = starAiClient.testModelReply()
                _state.update { it.copy(ollamaModelTest = result) }
            } finally {
                _state.update { it.copy(ollamaModelTestBusy = false) }
            }
        }
    }

    private fun buildTripContext(state: MapsUiState): String {
        val lines = ArrayList<String>()
        lines.add("Current position: ${"%.4f".format(Locale.US, state.userLocation.lat)}, ${"%.4f".format(Locale.US, state.userLocation.lon)}")
        state.destination?.let { lines.add("Destination: ${it.name} (${it.address})") }
        state.route?.let { route ->
            lines.add(
                "Route source: ${route.source}; profile ${route.profile}; total ${GeoMath.formatDistance(route.distanceMeters)}; " +
                    "${GeoMath.formatDuration(route.durationSeconds)}; ETA ${GeoMath.formatEta(route.durationSeconds)}"
            )
        }
        state.snapshot?.let { snap ->
            lines.add("Current instruction: ${snap.instruction}")
            lines.add("Remaining: ${GeoMath.formatDistance(snap.distanceRemainingMeters)}; progress ${(snap.progress * 100).toInt()}%")
            if (snap.offRoute) lines.add("Off route by ${GeoMath.formatDistance(snap.distanceFromRouteMeters)}")
        }
        lines.add("Reroutes this trip: ${state.rerouteCount}")
        return lines.joinToString("\n")
    }

    // ------------------------------------------------------------- Ecosystem bridge

    fun openDeepLink(uri: String): Boolean {
        val place = EcosystemBridge.parseNavigationDeepLink(uri) ?: return false
        startRoute(place)
        return true
    }

    fun buildShareText(): String {
        val current = _state.value
        val route = current.route
        return EcosystemBridge.buildSharePayload(
            kind = "trip",
            destination = current.destination,
            routeDistanceMeters = route?.distanceMeters,
            routeDurationSeconds = route?.durationSeconds,
            routeSource = route?.source,
            profile = current.profile.id,
        )
    }

    fun buildNavigationLink(): String {
        val dest = _state.value.destination ?: return ""
        return EcosystemBridge.buildNavigationDeepLink(dest)
    }

    // ------------------------------------------------------------- TGG Connect

    fun refreshConnect() {
        _state.update { it.copy(connectBusy = true, connectMessage = null) }
        viewModelScope.launch {
            val overview = connectClient.overview()
            val message = when {
                overview.error != null -> "Connect error: ${overview.error}"
                overview.health.ok -> "Relay reachable. ${overview.adapters.size} adapters, ${overview.tasks.size} recent tasks."
                else -> "Relay health: ${overview.health.message}"
            }
            _state.update {
                it.copy(
                    connectOverview = overview,
                    connectBusy = false,
                    connectMessage = message,
                )
            }
        }
    }

    fun sendTripSummary() {
        val current = _state.value
        val goal = current.destination?.name
        if (goal == null && current.route == null) {
            _state.update { it.copy(connectMessage = "Plan a route first, then send the trip summary.") }
            return
        }
        _state.update { it.copy(connectBusy = true, connectMessage = null) }
        viewModelScope.launch {
            val summary = buildString {
                append("TGG Maps 2027 trip")
                current.destination?.let { append(" to ${it.name}") }
                current.route?.let {
                    append(": ${GeoMath.formatDistance(it.distanceMeters)}, ")
                    append("${GeoMath.formatDuration(it.durationSeconds)}, ETA ${GeoMath.formatEta(it.durationSeconds)}, ")
                    append("source ${it.source}, profile ${it.profile}")
                }
            }
            try {
                val id = connectClient.sendTripSummary(summary)
                _state.update {
                    it.copy(connectBusy = false, connectMessage = "Trip summary task created: $id")
                }
            } catch (error: Exception) {
                _state.update {
                    it.copy(
                        connectBusy = false,
                        connectMessage = "Could not send trip summary: ${error.message ?: "request failed"}",
                    )
                }
            }
        }
    }

    // ------------------------------------------------------------- Offline maps

    fun refreshOfflineRegions() {
        refreshOfflineGraphs()
        val manager = OfflineManager.getInstance(getApplication())
        manager.listOfflineRegions(object : OfflineManager.ListOfflineRegionsCallback {
            override fun onList(regions: Array<OfflineRegion>?) {
                val list = regions?.toList().orEmpty()
                _state.update { s ->
                    s.copy(
                        offlineRegions = list.map { region ->
                            OfflineRegionUi(
                                id = region.id,
                                name = String(region.metadata, Charsets.UTF_8),
                                state = "checking",
                                progress = 0f,
                                complete = false,
                            )
                        }
                    )
                }
                for (region in list) {
                    region.getStatus(object : OfflineRegion.OfflineRegionStatusCallback {
                        override fun onStatus(status: OfflineRegionStatus?) {
                            if (status != null) upsertRegion(statusToUi(region, status))
                        }

                        override fun onError(error: String?) {
                            _state.update { it.copy(offlineMessage = "Status error: ${error ?: "unknown"}") }
                        }
                    })
                }
            }

            override fun onError(error: String) {
                _state.update { it.copy(offlineMessage = "Offline database error: $error") }
            }
        })
    }

    fun refreshOfflineGraphs() {
        val list = graphManager.status(settings.offlineGraphUrl).map {
            OfflineGraphUi(it.id, it.name, it.installed, it.sizeBytes)
        }
        _state.update { it.copy(offlineGraphs = list) }
    }

    fun downloadRoadGraph(id: String) {
        val name = _state.value.offlineGraphs.firstOrNull { it.id == id }?.name ?: id
        _state.update { it.copy(offlineMessage = "Downloading $name road graph from ${settings.offlineGraphUrl}...") }
        viewModelScope.launch {
            try {
                val size = graphManager.download(id, settings.offlineGraphUrl)
                refreshOfflineGraphs()
                _state.update {
                    it.copy(
                        offlineMessage = "$name road graph saved (${size / 1024} KB). Road routing works offline for this region."
                    )
                }
            } catch (e: Exception) {
                _state.update {
                    it.copy(offlineMessage = "Road graph download failed for $name: ${e.message ?: "network error"}")
                }
            }
        }
    }

    fun deleteRoadGraph(id: String) {
        val name = _state.value.offlineGraphs.firstOrNull { it.id == id }?.name ?: id
        graphManager.delete(id)
        refreshOfflineGraphs()
        _state.update { it.copy(offlineMessage = "$name road graph deleted.") }
    }

    fun downloadOfflinePreset(preset: MapConfig.OfflinePreset) {
        val app = getApplication<Application>()
        val def = OfflineTilePyramidRegionDefinition(
            MapConfig.STYLE_URL,
            boundsFor(preset.center, preset.spanDegrees),
            preset.minZoom,
            preset.maxZoom,
            app.resources.displayMetrics.density,
        )
        _state.update { it.copy(offlineMessage = "Starting download for ${preset.name}...") }
        OfflineManager.getInstance(app).createOfflineRegion(
            def,
            preset.name.toByteArray(Charsets.UTF_8),
            object : OfflineManager.CreateOfflineRegionCallback {
                override fun onCreate(region: OfflineRegion) {
                    _state.update { s ->
                        val entry = OfflineRegionUi(
                            id = region.id,
                            name = preset.name,
                            state = "downloading",
                            progress = 0f,
                            complete = false,
                        )
                        s.copy(
                            offlineRegions = s.offlineRegions.filterNot { it.id == region.id } + entry,
                            offlineMessage = "Downloading ${preset.name} (zoom ${preset.minZoom.toInt()}-${preset.maxZoom.toInt()})...",
                        )
                    }
                    region.setObserver(object : OfflineRegion.OfflineRegionObserver {
                        override fun onStatusChanged(status: OfflineRegionStatus) {
                            val ui = statusToUi(region, status)
                            upsertRegion(ui)
                            if (ui.complete) {
                                _state.update { it.copy(offlineMessage = "${preset.name} is saved for offline use.") }
                            }
                        }

                        override fun onError(error: org.maplibre.android.offline.OfflineRegionError) {
                            _state.update {
                                it.copy(offlineMessage = "Offline error: ${error.message.ifBlank { error.reason }}")
                            }
                        }

                        override fun mapboxTileCountLimitExceeded(limit: Long) {
                            _state.update {
                                it.copy(offlineMessage = "Tile limit reached ($limit). Delete a region first.")
                            }
                        }
                    })
                    // A new MapLibre region starts inactive. Activate it to start the download.
                    region.setDownloadState(OfflineRegion.STATE_ACTIVE)
                    region.getStatus(object : OfflineRegion.OfflineRegionStatusCallback {
                        override fun onStatus(status: OfflineRegionStatus?) {
                            if (status != null) upsertRegion(statusToUi(region, status))
                        }

                        override fun onError(error: String?) {
                            _state.update { it.copy(offlineMessage = "Status error: ${error ?: "unknown"}") }
                        }
                    })
                }

                override fun onError(error: String) {
                    _state.update { it.copy(offlineMessage = "Could not create region: $error") }
                }
            },
        )
    }

    fun deleteOfflineRegion(id: Long) {
        OfflineManager.getInstance(getApplication()).getOfflineRegion(
            id,
            object : OfflineManager.GetOfflineRegionCallback {
                override fun onRegion(region: OfflineRegion) {
                    region.delete(object : OfflineRegion.OfflineRegionDeleteCallback {
                        override fun onDelete() {
                            _state.update { s ->
                                s.copy(
                                    offlineRegions = s.offlineRegions.filterNot { it.id == id },
                                    offlineMessage = "Offline region deleted.",
                                )
                            }
                        }

                        override fun onError(error: String) {
                            _state.update { it.copy(offlineMessage = "Delete error: $error") }
                        }
                    })
                }

                override fun onRegionNotFound() {
                    refreshOfflineRegions()
                }

                override fun onError(error: String) {
                    _state.update { it.copy(offlineMessage = "Delete error: $error") }
                }
            },
        )
    }

    private fun upsertRegion(ui: OfflineRegionUi) {
        _state.update { s ->
            val exists = s.offlineRegions.any { it.id == ui.id }
            val list = if (exists) {
                s.offlineRegions.map { if (it.id == ui.id) ui else it }
            } else {
                s.offlineRegions + ui
            }
            s.copy(offlineRegions = list)
        }
    }

    private fun statusToUi(region: OfflineRegion, status: OfflineRegionStatus): OfflineRegionUi {
        val required = status.requiredResourceCount
        val completed = status.completedResourceCount
        val progress = when {
            status.isComplete -> 1f
            required > 0 -> (completed.toFloat() / required.toFloat()).coerceIn(0f, 1f)
            else -> 0f
        }
        val state = when {
            status.isComplete -> "complete"
            status.downloadState == OfflineRegion.STATE_ACTIVE -> "downloading"
            else -> "paused"
        }
        return OfflineRegionUi(
            id = region.id,
            name = String(region.metadata, Charsets.UTF_8),
            state = state,
            progress = progress,
            complete = status.isComplete,
        )
    }

    private fun boundsFor(center: GeoPoint, spanDegrees: Double): LatLngBounds {
        val half = spanDegrees / 2.0
        // MapLibre order: latNorth, lonEast, latSouth, lonWest.
        return LatLngBounds.from(
            center.lat + half,
            center.lon + half,
            center.lat - half,
            center.lon - half,
        )
    }

    // ------------------------------------------------------------- Settings

    fun saveSettings(
        ollamaUrl: String,
        ollamaModel: String,
        connectUrl: String,
        connectToken: String,
        voiceEnabled: Boolean,
        offlineGraphUrl: String = settings.offlineGraphUrl,
        trafficFeedUrl: String = settings.trafficFeedUrl,
        mapillaryToken: String = settings.mapillaryToken,
        avoidTolls: Boolean = settings.avoidTolls,
        gpsBatterySaver: Boolean = settings.gpsBatterySaver,
        mapillaryEnabled: Boolean = true,
    ) {
        settings.ollamaUrl = ollamaUrl
        settings.ollamaModel = ollamaModel
        settings.connectUrl = connectUrl
        settings.connectToken = connectToken
        settings.voiceEnabled = voiceEnabled
        settings.offlineGraphUrl = offlineGraphUrl
        settings.trafficFeedUrl = trafficFeedUrl
        if (mapillaryEnabled) settings.mapillaryToken = mapillaryToken
        settings.avoidTolls = avoidTolls
        settings.gpsBatterySaver = gpsBatterySaver
        _state.update {
            it.copy(
                voiceEnabled = voiceEnabled,
                avoidTolls = avoidTolls,
                gpsBatterySaver = gpsBatterySaver,
                connectOverview = null,
                connectMessage = null,
                settingsMessage = "Settings saved on this device.",
                streetImageryMessage = StreetImagery.config(mapillaryToken, true).statusText,
            )
        }
        refreshOfflineGraphs()
        applyGpsPolicy(force = true)
    }

    fun getSettings(): SettingsSnapshot = SettingsSnapshot(
        ollamaUrl = settings.ollamaUrl,
        ollamaModel = settings.ollamaModel,
        connectUrl = settings.connectUrl,
        connectToken = settings.connectToken,
        voiceEnabled = settings.voiceEnabled,
        offlineGraphUrl = settings.offlineGraphUrl,
        trafficFeedUrl = settings.trafficFeedUrl,
        mapillaryToken = settings.mapillaryToken,
        avoidTolls = settings.avoidTolls,
        gpsBatterySaver = settings.gpsBatterySaver,
    )

    data class SettingsSnapshot(
        val ollamaUrl: String,
        val ollamaModel: String,
        val connectUrl: String,
        val connectToken: String,
        val voiceEnabled: Boolean,
        val offlineGraphUrl: String,
        val trafficFeedUrl: String,
        val mapillaryToken: String,
        val avoidTolls: Boolean,
        val gpsBatterySaver: Boolean,
    )

    override fun onCleared() {
        if (gpsStarted) {
            runCatching { locationManager.removeUpdates(locationListener) }
        }
        tts?.stop()
        tts?.shutdown()
        tts = null
        super.onCleared()
    }
}
