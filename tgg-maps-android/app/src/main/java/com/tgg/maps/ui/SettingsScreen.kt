package com.tgg.maps.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.tgg.maps.navigation.GeoMath
import com.tgg.maps.ui.theme.TggBlack
import com.tgg.maps.ui.theme.TggDim
import com.tgg.maps.ui.theme.TggGold
import com.tgg.maps.ui.theme.TggGoldBright
import com.tgg.maps.ui.theme.TggLine
import com.tgg.maps.ui.theme.TggObsidian
import com.tgg.maps.ui.theme.TggText

@Composable
fun SettingsScreen(vm: MapsViewModel, state: MapsUiState) {
    val initial = remember { vm.getSettings() }
    var ollamaUrl by remember { mutableStateOf(initial.ollamaUrl) }
    var ollamaModel by remember { mutableStateOf(initial.ollamaModel) }
    var connectUrl by remember { mutableStateOf(initial.connectUrl) }
    var connectToken by remember { mutableStateOf(initial.connectToken) }
    var offlineGraphUrl by remember { mutableStateOf(initial.offlineGraphUrl) }
    var trafficFeedUrl by remember { mutableStateOf(initial.trafficFeedUrl) }
    var mapillaryToken by remember { mutableStateOf(initial.mapillaryToken) }
    var voiceEnabled by remember { mutableStateOf(initial.voiceEnabled) }
    var avoidTolls by remember { mutableStateOf(state.avoidTolls) }
    var gpsBatterySaver by remember { mutableStateOf(state.gpsBatterySaver) }

    fun save() {
        vm.saveSettings(
            ollamaUrl = ollamaUrl,
            ollamaModel = ollamaModel,
            connectUrl = connectUrl,
            connectToken = connectToken,
            voiceEnabled = voiceEnabled,
            offlineGraphUrl = offlineGraphUrl,
            trafficFeedUrl = trafficFeedUrl,
            mapillaryToken = mapillaryToken,
            avoidTolls = avoidTolls,
            gpsBatterySaver = gpsBatterySaver,
        )
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(TggBlack)
            .verticalScroll(rememberScrollState())
            .padding(14.dp)
    ) {
        TggScreenHeader(
            title = "SETTINGS",
            subtitle = "Local endpoints and privacy settings. Nothing here uses a paid API.",
        )
        Spacer(Modifier.height(10.dp))

        TggPanel {
            Text("STAR AI · OLLAMA", style = MaterialTheme.typography.labelSmall, color = TggGold)
            Spacer(Modifier.height(8.dp))
            TggInput(
                label = "Ollama URL",
                value = ollamaUrl,
                onValueChange = { ollamaUrl = it },
                hint = "http://10.0.2.2:11434 on an emulator",
            )
            Spacer(Modifier.height(8.dp))
            TggInput(
                label = "Ollama model",
                value = ollamaModel,
                onValueChange = { ollamaModel = it },
                hint = "llama3.2 or any pulled local model",
            )
            Spacer(Modifier.height(8.dp))
            TggActionButton(
                text = if (state.ollamaProbeBusy) "Testing Ollama…" else "Test Ollama",
                onClick = { vm.probeOllama(ollamaUrl) },
                enabled = !state.ollamaProbeBusy,
                modifier = Modifier.fillMaxWidth(),
            )
            state.ollamaProbe?.takeIf { it.endpoint == ollamaUrl.trim().trimEnd('/') }?.let { probe ->
                Text(probe.statusFor(ollamaModel), style = MaterialTheme.typography.bodySmall,
                    color = TggGoldBright, modifier = Modifier.padding(top = 6.dp))
                if (probe.models.isNotEmpty()) {
                    Text("Available models · tap to select, then save settings",
                        style = MaterialTheme.typography.bodySmall, color = TggDim)
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        probe.models.forEach { model ->
                            TggChip(text = model, active = model == ollamaModel, onClick = { ollamaModel = model })
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(10.dp))
        TggPanel {
            Text("TGG CONNECT", style = MaterialTheme.typography.labelSmall, color = TggGold)
            Spacer(Modifier.height(8.dp))
            TggInput(
                label = "Relay URL",
                value = connectUrl,
                onValueChange = { connectUrl = it },
                hint = "http://10.0.2.2:10050 on an emulator",
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = connectToken,
                onValueChange = { connectToken = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("Scoped token", color = TggDim) },
                placeholder = { Text("Bearer token from TGG Connect", color = TggDim) },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                shape = RoundedCornerShape(14.dp),
                colors = tggFieldColors(),
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = "The token stays in private app storage on this device and is never logged.",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
            )
        }

        Spacer(Modifier.height(10.dp))
        TggPanel {
            Text("OFFLINE ROAD GRAPHS & OPEN DATA", style = MaterialTheme.typography.labelSmall, color = TggGold)
            Spacer(Modifier.height(8.dp))
            TggInput(
                label = "Road graph base URL",
                value = offlineGraphUrl,
                onValueChange = { offlineGraphUrl = it },
                hint = "http://10.0.2.2:10080 (serve offline-graphs/ here)",
            )
            Spacer(Modifier.height(8.dp))
            TggInput(
                label = "Traffic feed URL (optional)",
                value = trafficFeedUrl,
                onValueChange = { trafficFeedUrl = it },
                hint = "Open JSON feed. Blank = no live traffic shown",
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = mapillaryToken,
                onValueChange = { mapillaryToken = it },
                modifier = Modifier.fillMaxWidth(),
                label = { Text("Mapillary token (optional, free)", color = TggDim) },
                placeholder = { Text("Street-level imagery token", color = TggDim) },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                shape = RoundedCornerShape(14.dp),
                colors = tggFieldColors(),
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Street imagery is optional and uses Mapillary open imagery (CC BY-SA 4.0). " +
                    "Without a token TGG Maps opens the Mapillary web viewer instead. " +
                    "Traffic is never invented: a missing, old or invalid feed shows \"No live traffic\".",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
            )
            Spacer(Modifier.height(8.dp))
            SettingSwitchRow(
                title = "Avoid tolls",
                subtitle = "Prefers toll-free roads in offline road graphs; OSRM gets exclude=toll.",
                checked = avoidTolls,
                onChange = { avoidTolls = it },
            )
            Spacer(Modifier.height(6.dp))
            SettingSwitchRow(
                title = "Battery saver GPS",
                subtitle = "Uses fewer GPS updates while navigating. Idle tracking already slows down automatically.",
                checked = gpsBatterySaver,
                onChange = { gpsBatterySaver = it },
            )
        }

        Spacer(Modifier.height(10.dp))
        TggPanel {
            SettingSwitchRow(
                title = "Voice directions",
                subtitle = "Uses the phone's offline text-to-speech engine.",
                checked = voiceEnabled,
                onChange = {
                    voiceEnabled = it
                    vm.setVoiceEnabled(it)
                },
            )
        }

        Spacer(Modifier.height(10.dp))
        TggPanel {
            Text("SAVED PLACES", style = MaterialTheme.typography.labelSmall, color = TggGold)
            Spacer(Modifier.height(6.dp))
            Text(
                text = buildString {
                    append("Home: ")
                    append(state.home?.name ?: "not saved")
                    append("\nWork: ")
                    append(state.work?.name ?: "not saved")
                    append("\nFavorites: ")
                    append(if (state.favorites.isEmpty()) "none" else state.favorites.joinToString(", ") { it.name })
                    append("\nParking: ")
                    append(if (state.parking == null) "not saved" else "saved on this device")
                },
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
            )
            Text(
                text = "Saved places, parking and trip history stay in private app storage on this device. They are never uploaded.",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
                modifier = Modifier.padding(top = 6.dp),
            )
        }

        Spacer(Modifier.height(10.dp))
        TggPanel {
            Text("PRIVATE TRIP HISTORY", style = MaterialTheme.typography.labelSmall, color = TggGold)
            Spacer(Modifier.height(6.dp))
            if (state.tripHistory.isEmpty()) {
                Text(
                    text = "No trips yet. Trips save here when navigation ends or you arrive.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TggDim,
                )
            } else {
                state.tripHistory.take(3).forEach { trip ->
                    Text(
                        text = "${trip.destinationName} · ${GeoMath.formatDistance(trip.distanceMeters)} · " +
                            "${GeoMath.formatDuration(trip.durationSeconds)} · ${trip.profile} · ${trip.routeSource}",
                        style = MaterialTheme.typography.bodySmall,
                        color = TggText,
                        modifier = Modifier.padding(bottom = 4.dp),
                    )
                }
                if (state.tripHistory.size > 3) {
                    Text(
                        text = "${state.tripHistory.size} trips stored on this device.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TggDim,
                    )
                }
                Spacer(Modifier.height(6.dp))
                TggActionButton(text = "Clear trip history", onClick = { vm.clearTripHistory() })
            }
        }

        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TggActionButton(
                text = "Save settings",
                onClick = { save() },
                modifier = Modifier.weight(1f),
                primary = true,
            )
        }
        state.settingsMessage?.let {
            Text(
                text = it,
                style = MaterialTheme.typography.bodySmall,
                color = TggGoldBright,
                modifier = Modifier.padding(top = 8.dp),
            )
        }

        Spacer(Modifier.height(12.dp))
        TggPanel {
            Text("FREE AND OPEN SOURCE STACK", style = MaterialTheme.typography.labelSmall, color = TggGold)
            Spacer(Modifier.height(6.dp))
            Text(
                text = "MapLibre GL Native (BSD) · OpenStreetMap data (ODbL) · OpenFreeMap vector tiles · " +
                    "Nominatim search · OSRM / FOSSGIS routing · offline OSM road graphs · " +
                    "Overpass nearby search · Ollama (local, optional) · TGG Connect (local relay) · " +
                    "Android offline TextToSpeech · Mapillary open imagery (optional, CC BY-SA 4.0). " +
                    "No paid APIs and no tracking.",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
            )
        }
    }
}

@Composable
private fun SettingSwitchRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onChange: (Boolean) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = TggText)
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
            )
        }
        Switch(
            checked = checked,
            onCheckedChange = onChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = TggBlack,
                checkedTrackColor = TggGold,
                uncheckedThumbColor = TggDim,
                uncheckedTrackColor = TggLine,
            ),
        )
    }
}

@Composable
private fun TggInput(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    hint: String,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = Modifier.fillMaxWidth(),
        label = { Text(label, color = TggDim) },
        placeholder = { Text(hint, color = TggDim) },
        singleLine = true,
        shape = RoundedCornerShape(14.dp),
        colors = tggFieldColors(),
    )
}

@Composable
private fun tggFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = TggGold,
    unfocusedBorderColor = TggLine,
    focusedTextColor = TggText,
    unfocusedTextColor = TggText,
    cursorColor = TggGold,
    focusedContainerColor = TggObsidian,
    unfocusedContainerColor = TggObsidian,
)
