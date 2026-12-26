package com.tgg.maps.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import android.content.Intent
import com.tgg.maps.features.NearbyCategory
import com.tgg.maps.features.TravelProfile
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.tgg.maps.navigation.GeoMath
import com.tgg.maps.navigation.LocalPlaces
import com.tgg.maps.navigation.Place
import com.tgg.maps.ui.theme.TggBlack
import com.tgg.maps.ui.theme.TggDanger
import com.tgg.maps.ui.theme.TggDim
import com.tgg.maps.ui.theme.TggGold
import com.tgg.maps.ui.theme.TggGoldBright
import com.tgg.maps.ui.theme.TggInfo
import com.tgg.maps.ui.theme.TggLine
import com.tgg.maps.ui.theme.TggObsidian
import com.tgg.maps.ui.theme.TggOk
import com.tgg.maps.ui.theme.TggPanel
import com.tgg.maps.ui.theme.TggPanelHigh
import com.tgg.maps.ui.theme.TggText

@Composable
fun MapScreen(vm: MapsViewModel, state: MapsUiState, onRequestLocation: () -> Unit) {
    val focusManager = LocalFocusManager.current
    val context = LocalContext.current
    val uriHandler = LocalUriHandler.current
    var searchFocused by remember { mutableStateOf(false) }

    Box(Modifier.fillMaxSize().background(TggBlack)) {
        TggMapView(
            userLocation = state.userLocation,
            route = state.route,
            destination = state.destination,
            is3D = state.is3D,
            followUser = state.followUser,
            navigationActive = state.navigationActive,
            currentStepIndex = state.currentStepIndex,
            recenterTick = state.recenterTick,
            modifier = Modifier.fillMaxSize(),
        )

        Column(
            Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .padding(10.dp)
        ) {
            Surface(
                color = TggPanel.copy(alpha = 0.96f),
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, TggLine),
            ) {
                Column(Modifier.padding(10.dp)) {
                    OutlinedTextField(
                        value = state.query,
                        onValueChange = { vm.search(it) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .onFocusChanged { searchFocused = it.isFocused },
                        placeholder = { Text("Search destination or TGG stop", color = TggDim) },
                        leadingIcon = {
                            Icon(Icons.Filled.Search, contentDescription = "Search", tint = TggGold)
                        },
                        trailingIcon = {
                            if (state.query.isNotEmpty() || state.searchResults.isNotEmpty()) {
                                TextButton(onClick = {
                                    vm.clearSearch()
                                    focusManager.clearFocus()
                                }) {
                                    Text("Clear", color = TggGold)
                                }
                            }
                        },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = TggGold,
                            unfocusedBorderColor = TggLine,
                            focusedTextColor = TggText,
                            unfocusedTextColor = TggText,
                            cursorColor = TggGold,
                            focusedContainerColor = TggObsidian,
                            unfocusedContainerColor = TggObsidian,
                        ),
                    )
                    if (state.searchBusy) {
                        LinearProgressIndicator(
                            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                            color = TggGold,
                            trackColor = TggLine,
                        )
                    }
                    state.searchMessage?.let {
                        Text(
                            text = it,
                            style = MaterialTheme.typography.bodySmall,
                            color = TggDim,
                            modifier = Modifier.padding(top = 4.dp),
                        )
                    }
                    if ((searchFocused || state.query.isNotBlank()) && state.searchResults.isNotEmpty()) {
                        LazyColumn(
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(max = 240.dp)
                                .padding(top = 6.dp),
                        ) {
                            items(state.searchResults, key = { it.id }) { place ->
                                PlaceRow(place = place) {
                                    vm.startRoute(place)
                                    searchFocused = false
                                    focusManager.clearFocus()
                                }
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                TggChip(
                    text = if (state.hasGpsFix) "GPS active" else state.gpsStatus,
                    active = state.hasGpsFix,
                    color = if (state.hasGpsFix) TggOk else TggGoldBright,
                )
                TggChip(
                    text = if (state.is3D) "3D ON" else "3D OFF",
                    active = state.is3D,
                    onClick = { vm.toggle3D() },
                )
                TggChip(
                    text = if (state.voiceEnabled) "Voice ON" else "Voice OFF",
                    active = state.voiceEnabled,
                    onClick = { vm.setVoiceEnabled(!state.voiceEnabled) },
                )
                TggChip(text = "Recenter", onClick = { vm.recenter() })
                if (!state.hasGpsFix) {
                    TggChip(text = "Enable GPS", active = true, onClick = onRequestLocation)
                }
            }

            if (!state.navigationActive && state.route == null) {
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = "QUICK STOPS",
                        style = MaterialTheme.typography.labelSmall,
                        color = TggGold,
                        modifier = Modifier.align(Alignment.CenterVertically),
                    )
                    LocalPlaces.all.take(6).forEach { place ->
                        TggChip(
                            text = place.name.take(20),
                            onClick = { vm.startRoute(place) },
                        )
                    }
                }
            }

            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "TOOLS",
                    style = MaterialTheme.typography.labelSmall,
                    color = TggGold,
                    modifier = Modifier.align(Alignment.CenterVertically),
                )
                TggChip(
                    text = "Profile: ${state.profile.label}",
                    active = state.profile != TravelProfile.DRIVING,
                    onClick = { vm.cycleProfile() },
                )
                TggChip(
                    text = if (state.avoidTolls) "Avoid tolls ON" else "Avoid tolls OFF",
                    active = state.avoidTolls,
                    onClick = { vm.setAvoidTolls(!state.avoidTolls) },
                )
                TggChip(text = "Save Home", onClick = { vm.saveCurrentAsHome() })
                TggChip(text = "Save Work", onClick = { vm.saveCurrentAsWork() })
                TggChip(text = "Save Favorite", onClick = { vm.saveCurrentAsFavorite() })
                TggChip(text = "Save parking", onClick = { vm.saveParkingSpot() })
                if (state.home != null) TggChip(text = "Home", onClick = { vm.navigateHome() })
                if (state.work != null) TggChip(text = "Work", onClick = { vm.navigateWork() })
                if (state.parking != null) TggChip(text = "Parking", onClick = { vm.navigateParking() })
                state.favorites.forEach { fav ->
                    TggChip(text = "★ ${fav.name.take(16)}", onClick = { vm.navigateFavorite(fav.slot) })
                }
                TggChip(text = "Street view", onClick = {
                    vm.refreshStreetImageryStatus()
                    runCatching { uriHandler.openUri(vm.streetImageryUrl()) }
                })
                TggChip(text = "Share", onClick = {
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, vm.buildShareText())
                    }
                    runCatching { context.startActivity(Intent.createChooser(send, "Share TGG Maps trip")) }
                })
            }

            Spacer(Modifier.height(6.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "NEARBY",
                    style = MaterialTheme.typography.labelSmall,
                    color = TggGold,
                    modifier = Modifier.align(Alignment.CenterVertically),
                )
                NearbyCategory.entries.forEach { category ->
                    TggChip(text = category.label, onClick = { vm.searchNearby(category) })
                }
            }
            if (state.profile == TravelProfile.TRUCK) {
                Text(
                    text = "Truck mode: approximate routing only. Height, weight and commercial restrictions are not verified.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TggGoldBright,
                )
            }
            state.toolsMessage?.let { message ->
                Spacer(Modifier.height(4.dp))
                Surface(
                    color = TggObsidian.copy(alpha = 0.94f),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, TggGold.copy(alpha = 0.3f)),
                ) {
                    Text(
                        text = message,
                        style = MaterialTheme.typography.bodySmall,
                        color = TggGoldBright,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    )
                }
            }
        }

        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            state.routeNotice?.let { notice ->
                Surface(
                    color = TggObsidian.copy(alpha = 0.94f),
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, TggGold.copy(alpha = 0.35f)),
                ) {
                    Text(
                        text = notice,
                        style = MaterialTheme.typography.bodySmall,
                        color = TggGoldBright,
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                    )
                }
            }

            when {
                state.navigationActive && state.route != null -> NavigationHud(vm, state)
                state.route != null && state.snapshot?.arrived == true -> ArrivedCard(vm, state)
                state.route != null -> RouteReadyCard(vm, state)
            }
        }
    }
}

@Composable
private fun PlaceRow(place: Place, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(vertical = 9.dp, horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                text = place.name,
                style = MaterialTheme.typography.titleMedium,
                color = TggText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = place.address,
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Spacer(Modifier.width(8.dp))
        TggPill(
            text = if (place.source == "osm") "OSM" else "LOCAL",
            color = if (place.source == "osm") TggInfo else TggGoldBright,
        )
    }
}

@Composable
private fun NavigationHud(vm: MapsViewModel, state: MapsUiState) {
    val snapshot = state.snapshot
    val route = state.route ?: return
    Surface(
        color = TggPanel.copy(alpha = 0.97f),
        shape = RoundedCornerShape(22.dp),
        border = BorderStroke(1.dp, TggGold.copy(alpha = 0.5f)),
    ) {
        Column(Modifier.fillMaxWidth().padding(14.dp)) {
            if (snapshot == null) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(18.dp), color = TggGold, strokeWidth = 2.dp)
                    Spacer(Modifier.width(10.dp))
                    Text("Planning route to ${state.destination?.name ?: "destination"}...", color = TggText)
                }
                return@Column
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = GeoMath.formatDistance(snapshot.distanceToNextStepMeters),
                    style = MaterialTheme.typography.headlineSmall,
                    color = TggGoldBright,
                )
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(
                        text = snapshot.instruction,
                        style = MaterialTheme.typography.titleMedium,
                        color = TggText,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        text = "Step ${(snapshot.currentStepIndex + 1).coerceAtMost(route.steps.size.coerceAtLeast(1))} of ${route.steps.size.coerceAtLeast(1)} · ${route.source} · ${route.profile}",
                        style = MaterialTheme.typography.bodySmall,
                        color = TggDim,
                    )
                }
            }
            val step = route.steps.getOrNull(snapshot.currentStepIndex)
            val limitText = step?.speedLimitKph?.takeIf { it > 0 }?.let { "Limit $it km/h" }
            val laneText = step?.laneHint?.takeIf { it.isNotBlank() }
            if (limitText != null || laneText != null || step?.roadName != null) {
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    step?.roadName?.let {
                        Text(
                            text = "Road: $it",
                            style = MaterialTheme.typography.bodySmall,
                            color = TggText,
                        )
                    }
                    limitText?.let { TggPill(text = it, color = TggGoldBright) }
                    laneText?.let { TggPill(text = "Lanes: $it", color = TggInfo) }
                }
            }
            val alternatives = state.primaryRoute?.alternatives.orEmpty()
            if (alternatives.isNotEmpty()) {
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    TggChip(
                        text = "Primary · ${GeoMath.formatDistance(state.primaryRoute?.distanceMeters ?: route.distanceMeters)}",
                        active = state.activeAlternativeIndex == 0,
                        onClick = { vm.selectAlternative(0) },
                    )
                    alternatives.forEachIndexed { index, alt ->
                        TggChip(
                            text = "Alt ${index + 1} · ${GeoMath.formatDistance(alt.distanceMeters)}",
                            active = state.activeAlternativeIndex == index + 1,
                            onClick = { vm.selectAlternative(index + 1) },
                        )
                    }
                }
            }
            Spacer(Modifier.height(6.dp))
            LinearProgressIndicator(
                progress = { snapshot.progress },
                modifier = Modifier.fillMaxWidth().height(6.dp),
                color = TggGold,
                trackColor = TggLine,
            )
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    "Remaining ${GeoMath.formatDistance(snapshot.distanceRemainingMeters)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = TggText,
                )
                Text(
                    "ETA ${GeoMath.formatEta(route.durationSeconds * (1f - snapshot.progress))}",
                    style = MaterialTheme.typography.bodySmall,
                    color = TggText,
                )
                Text(
                    "Reroutes ${state.rerouteCount}",
                    style = MaterialTheme.typography.bodySmall,
                    color = TggDim,
                )
            }
            Text(
                text = state.trafficStatus,
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
                modifier = Modifier.padding(top = 4.dp),
            )
            Text(
                text = "GPS: ${state.gpsPolicyLabel.ifBlank { "waiting" }}",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
            )
            if (snapshot.offRoute) {
                Text(
                    text = "Off route by ${GeoMath.formatDistance(snapshot.distanceFromRouteMeters)}. Rerouting when confirmed.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TggDanger,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
            if (state.rerouting) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(top = 4.dp),
                ) {
                    CircularProgressIndicator(Modifier.size(14.dp), color = TggGold, strokeWidth = 2.dp)
                    Spacer(Modifier.width(8.dp))
                    Text("Rerouting...", style = MaterialTheme.typography.bodySmall, color = TggGoldBright)
                }
            }
            state.lastSpoken?.let {
                Text(
                    text = "Voice: $it",
                    style = MaterialTheme.typography.bodySmall,
                    color = TggDim,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TggActionButton(
                    text = "End",
                    onClick = { vm.stopNavigation() },
                    modifier = Modifier.weight(1f),
                    primary = true,
                )
                TggActionButton(
                    text = "Demo next fix",
                    onClick = { vm.simulateAdvance() },
                    modifier = Modifier.weight(1.4f),
                )
                TggActionButton(
                    text = "Demo off-route",
                    onClick = { vm.simulateOffRoute() },
                    modifier = Modifier.weight(1.4f),
                )
            }
            Text(
                text = "Demo buttons feed simulated GPS fixes for emulators and tests.",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
    }
}

@Composable
private fun ArrivedCard(vm: MapsViewModel, state: MapsUiState) {
    Surface(
        color = TggPanel.copy(alpha = 0.97f),
        shape = RoundedCornerShape(20.dp),
        border = BorderStroke(1.dp, TggOk.copy(alpha = 0.6f)),
    ) {
        Column(Modifier.fillMaxWidth().padding(14.dp)) {
            Text(
                text = "Arrived at ${state.destination?.name ?: "destination"}",
                style = MaterialTheme.typography.titleLarge,
                color = TggOk,
            )
            Text(
                text = "Trip complete. The route stays on the map until you clear it.",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
                modifier = Modifier.padding(top = 4.dp),
            )
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TggActionButton(
                    text = "Clear route",
                    onClick = { vm.stopNavigation() },
                    modifier = Modifier.weight(1f),
                    primary = true,
                )
            }
        }
    }
}

@Composable
private fun RouteReadyCard(vm: MapsViewModel, state: MapsUiState) {
    val route = state.route ?: return
    Surface(
        color = TggPanel.copy(alpha = 0.97f),
        shape = RoundedCornerShape(20.dp),
        border = BorderStroke(1.dp, TggLine),
    ) {
        Column(Modifier.fillMaxWidth().padding(14.dp)) {
            Text(
                text = "Route to ${state.destination?.name ?: "destination"}",
                style = MaterialTheme.typography.titleMedium,
                color = TggText,
            )
            Text(
                text = "${GeoMath.formatDistance(route.distanceMeters)} · ${GeoMath.formatDuration(route.durationSeconds)} · ${route.source}",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
                modifier = Modifier.padding(top = 2.dp),
            )
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TggActionButton(
                    text = "Start again",
                    onClick = {
                        val dest = state.destination
                        if (dest != null) vm.startRoute(dest)
                    },
                    modifier = Modifier.weight(1f),
                    primary = true,
                    enabled = state.destination != null,
                )
                TggActionButton(
                    text = "Clear",
                    onClick = { vm.stopNavigation() },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}
