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
import com.tgg.maps.data.SettingsStore
import com.tgg.maps.data.StarAiClient
import com.tgg.maps.data.StarAiReply
import com.tgg.maps.data.TggConnectClient
import com.tgg.maps.map.MapConfig
import com.tgg.maps.navigation.GeoMath
import com.tgg.maps.navigation.GeoPoint
import com.tgg.maps.navigation.LocalPlaces
import com.tgg.maps.navigation.NavigationEngine
import com.tgg.maps.navigation.NavigationSnapshot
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

data class MapsUiState(
    val userLocation: GeoPoint = MapConfig.CHESTER_CENTER,
    val hasGpsFix: Boolean = false,
    val gpsStatus: String = "GPS waiting for a fix",
    val query: String = "",
    val searchResults: List<Place> = emptyList(),
    val searchBusy: Boolean = false,
    val searchMessage: String? = null,
    val destination: Place? = null,
    val route: Route? = null,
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
    val starMessages: List<ChatMessage> = listOf(
        ChatMessage(
            fromUser = false,
            text = "Star AI ready. Ask about your route or say \"take me to Studio 808\".",
        )
    ),
    val starBusy: Boolean = false,
    val connectOverview: ConnectOverview? = null,
    val connectBusy: Boolean = false,
    val connectMessage: String? = null,
    val offlineRegions: List<OfflineRegionUi> = emptyList(),
    val offlineMessage: String? = null,
    val settingsMessage: String? = null,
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
    private val engine = NavigationEngine()
    private val voiceGuide = VoiceGuide()
    private val locationManager =
        app.getSystemService(Application.LOCATION_SERVICE) as LocationManager

    private val _state = MutableStateFlow(
        MapsUiState(
            voiceEnabled = settings.voiceEnabled,
            offlineRegions = emptyList(),
        )
    )
    val state: StateFlow<MapsUiState> = _state.asStateFlow()

    private var searchJob: Job? = null
    private var gpsStarted = false
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    private val locationListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            onNewLocation(GeoPoint(location.latitude, location.longitude), fromGps = true)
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
        val providers = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
        ).filter { provider ->
            runCatching { locationManager.isProviderEnabled(provider) }.getOrDefault(false)
        }
        if (providers.isEmpty()) {
            _state.update { it.copy(gpsStatus = "Location services are off") }
            return
        }
        locationManager.removeUpdates(locationListener)
        for (provider in providers) {
            runCatching {
                locationManager.requestLocationUpdates(
                    provider,
                    1000L,
                    1f,
                    locationListener,
                    Looper.getMainLooper(),
                )
                val last = locationManager.getLastKnownLocation(provider)
                if (last != null) {
                    onNewLocation(GeoPoint(last.latitude, last.longitude), fromGps = true)
                }
            }
        }
        gpsStarted = true
        _state.update {
            if (it.hasGpsFix) it else it.copy(gpsStatus = "GPS searching...")
        }
    }

    fun onPermissionDenied() {
        _state.update { it.copy(gpsStatus = "Location permission denied") }
    }

    private fun onNewLocation(point: GeoPoint, fromGps: Boolean = false) {
        val current = _state.value
        val route = current.route
        val gpsLabel = if (fromGps) "GPS active" else current.gpsStatus
        if (!current.navigationActive || route == null) {
            _state.update {
                it.copy(
                    userLocation = point,
                    hasGpsFix = it.hasGpsFix || fromGps,
                    gpsStatus = gpsLabel,
                )
            }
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
            _state.update {
                it.copy(
                    userLocation = point,
                    hasGpsFix = it.hasGpsFix || fromGps,
                    gpsStatus = gpsLabel,
                    currentStepIndex = stepIndex,
                    snapshot = snapshot,
                    navigationActive = false,
                    lastSpoken = cue ?: it.lastSpoken,
                    routeNotice = "Arrived at ${current.destination?.name ?: "destination"}",
                )
            }
            return
        }
        _state.update {
            it.copy(
                userLocation = point,
                hasGpsFix = it.hasGpsFix || fromGps,
                gpsStatus = gpsLabel,
                currentStepIndex = stepIndex,
                snapshot = snapshot,
                lastSpoken = cue ?: it.lastSpoken,
            )
        }
        if (snapshot.shouldReroute && !current.rerouting) {
            reroute(point)
        }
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
                    rerouting = false,
                    currentStepIndex = 0,
                    routeNotice = "Planning route to ${place.name}...",
                    followUser = true,
                )
            }
            engine.reset()
            voiceGuide.reset()
            val osrmRoute = try {
                navigationApi.route(from, place.point)
            } catch (_: Exception) {
                null
            }
            val route = osrmRoute ?: offlineRoute(from, place.point, place.name)
            val notice = if (osrmRoute != null) {
                "Route ready: OSRM + OpenStreetMap"
            } else {
                "Offline route: network unavailable, direct line to destination."
            }
            _state.update {
                it.copy(
                    route = route,
                    routeNotice = notice,
                    currentStepIndex = 0,
                    rerouteCount = 0,
                    navigationActive = true,
                    followUser = true,
                    snapshot = null,
                )
            }
            onNewLocation(from)
        }
    }

    fun stopNavigation(clearRoute: Boolean = true) {
        engine.reset()
        voiceGuide.reset()
        _state.update {
            if (clearRoute) {
                it.copy(
                    navigationActive = false,
                    route = null,
                    snapshot = null,
                    destination = null,
                    currentStepIndex = 0,
                    rerouting = false,
                    routeNotice = null,
                    lastSpoken = null,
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
    }

    private fun reroute(from: GeoPoint) {
        val destination = _state.value.destination ?: return
        if (_state.value.rerouting) return
        viewModelScope.launch {
            _state.update { it.copy(rerouting = true) }
            engine.reset()
            voiceGuide.reset()
            val osrmRoute = try {
                navigationApi.route(from, destination.point)
            } catch (_: Exception) {
                null
            }
            val route = osrmRoute ?: offlineRoute(from, destination.point, destination.name)
            val notice = if (osrmRoute != null) {
                "Off route. Rerouted via OSRM."
            } else {
                "Off route. Network unavailable: offline direct reroute."
            }
            _state.update {
                it.copy(
                    route = route,
                    rerouting = false,
                    rerouteCount = it.rerouteCount + 1,
                    currentStepIndex = 0,
                    routeNotice = notice,
                )
            }
            onNewLocation(from)
        }
    }

    private fun offlineRoute(from: GeoPoint, to: GeoPoint, destinationName: String): Route {
        val distance = GeoMath.haversineMeters(from, to)
        val duration = distance / 13.4
        val steps = listOf(
            RouteStep("Head toward $destinationName", "depart", distance, duration, from),
            RouteStep("Arrive at $destinationName", "arrive", 0.0, 0.0, to),
        )
        return Route(
            points = listOf(from, to),
            steps = steps,
            distanceMeters = distance,
            durationSeconds = duration,
            source = "offline-direct",
        )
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

    // ------------------------------------------------------------- Controls

    fun toggle3D() = _state.update { it.copy(is3D = !it.is3D) }

    fun setVoiceEnabled(enabled: Boolean) {
        settings.voiceEnabled = enabled
        _state.update { it.copy(voiceEnabled = enabled) }
    }

    fun recenter() = _state.update { it.copy(recenterTick = it.recenterTick + 1, followUser = true) }

    fun stopFollowing() = _state.update { it.copy(followUser = false) }

    private fun speak(text: String) {
        if (!settings.voiceEnabled) return
        val localTts = tts ?: return
        if (ttsReady) {
            localTts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "tgg-maps-cue")
        }
    }

    // ------------------------------------------------------------- Star AI

    fun askStar(prompt: String) {
        val clean = prompt.trim()
        if (clean.isEmpty()) return
        _state.update {
            it.copy(
                starMessages = it.starMessages + ChatMessage(fromUser = true, text = clean),
                starBusy = true,
            )
        }
        viewModelScope.launch {
            val context = buildTripContext(_state.value)
            val reply: StarAiReply = starAiClient.ask(clean, context)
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

    fun probeOllama() {
        _state.update { it.copy(starBusy = true) }
        viewModelScope.launch {
            val ok = starAiClient.probe()
            val url = settings.ollamaUrl
            val text = if (ok) {
                "Ollama is reachable at $url."
            } else {
                "Ollama is not reachable at $url. Star AI will use its offline answers."
            }
            _state.update {
                it.copy(
                    starBusy = false,
                    starMessages = it.starMessages + ChatMessage(
                        fromUser = false,
                        text = text,
                        source = if (ok) "ollama" else "local",
                    ),
                )
            }
        }
    }

    private fun buildTripContext(state: MapsUiState): String {
        val lines = ArrayList<String>()
        lines.add("Current position: ${"%.4f".format(Locale.US, state.userLocation.lat)}, ${"%.4f".format(Locale.US, state.userLocation.lon)}")
        state.destination?.let { lines.add("Destination: ${it.name} (${it.address})") }
        state.route?.let { route ->
            lines.add(
                "Route source: ${route.source}; total ${GeoMath.formatDistance(route.distanceMeters)}; " +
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
                    append("source ${it.source}")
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
    ) {
        settings.ollamaUrl = ollamaUrl
        settings.ollamaModel = ollamaModel
        settings.connectUrl = connectUrl
        settings.connectToken = connectToken
        settings.voiceEnabled = voiceEnabled
        _state.update {
            it.copy(
                voiceEnabled = voiceEnabled,
                connectOverview = null,
                connectMessage = null,
                settingsMessage = "Settings saved on this device.",
            )
        }
    }

    fun getSettings(): SettingsSnapshot = SettingsSnapshot(
        ollamaUrl = settings.ollamaUrl,
        ollamaModel = settings.ollamaModel,
        connectUrl = settings.connectUrl,
        connectToken = settings.connectToken,
        voiceEnabled = settings.voiceEnabled,
    )

    data class SettingsSnapshot(
        val ollamaUrl: String,
        val ollamaModel: String,
        val connectUrl: String,
        val connectToken: String,
        val voiceEnabled: Boolean,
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
