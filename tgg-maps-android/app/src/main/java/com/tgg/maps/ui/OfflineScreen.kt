package com.tgg.maps.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.tgg.maps.map.MapConfig
import com.tgg.maps.ui.theme.TggBlack
import com.tgg.maps.ui.theme.TggDanger
import com.tgg.maps.ui.theme.TggDim
import com.tgg.maps.ui.theme.TggGold
import com.tgg.maps.ui.theme.TggGoldBright
import com.tgg.maps.ui.theme.TggLine
import com.tgg.maps.ui.theme.TggOk
import com.tgg.maps.ui.theme.TggText

@Composable
fun OfflineScreen(vm: MapsViewModel, state: MapsUiState) {
    LaunchedEffect(Unit) { vm.refreshOfflineRegions() }

    Column(
        Modifier
            .fillMaxSize()
            .background(TggBlack)
            .verticalScroll(rememberScrollState())
            .padding(14.dp)
    ) {
        TggScreenHeader(
            title = "OFFLINE MAPS",
            subtitle = "MapLibre stores the OpenFreeMap style, vector tiles and glyphs on the phone.",
        )
        Spacer(Modifier.height(10.dp))

        TggPanel {
            Text("HOW IT WORKS", style = MaterialTheme.typography.labelSmall, color = TggGold)
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Pick a region and download it while you have a network connection. " +
                    "MapLibre's offline database keeps the map on this device. " +
                    "Road graphs are real OpenStreetMap road data for offline turn-by-turn routing. " +
                    "Without a road graph or network, TGG Maps shows a direct line and labels it honestly; it is not road navigation.",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
            )
        }

        state.offlineMessage?.let { message ->
            Spacer(Modifier.height(8.dp))
            TggPanel(borderColor = TggGold.copy(alpha = 0.45f)) {
                Text(
                    text = message,
                    style = MaterialTheme.typography.bodySmall,
                    color = TggGoldBright,
                )
            }
        }

        Spacer(Modifier.height(12.dp))
        Text("DOWNLOAD REGIONS", style = MaterialTheme.typography.labelSmall, color = TggGold)
        Spacer(Modifier.height(6.dp))
        MapConfig.OFFLINE_PRESETS.forEach { preset ->
            TggPanel(modifier = Modifier.padding(bottom = 8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(preset.name, style = MaterialTheme.typography.titleMedium, color = TggText)
                        Text(
                            "Zoom ${preset.minZoom.toInt()}–${preset.maxZoom.toInt()} · about ${(preset.spanDegrees * 111).toInt()} km wide",
                            style = MaterialTheme.typography.bodySmall,
                            color = TggDim,
                        )
                    }
                    TggActionButton(
                        text = "Download",
                        onClick = { vm.downloadOfflinePreset(preset) },
                        primary = true,
                    )
                }
            }
        }

        Spacer(Modifier.height(12.dp))
        Text("OFFLINE ROAD GRAPHS", style = MaterialTheme.typography.labelSmall, color = TggGold)
        Spacer(Modifier.height(4.dp))
        Text(
            text = "Real OpenStreetMap road graphs for offline road routing. " +
                "Stock URL: ${vm.getSettings().offlineGraphUrl} (change it in Settings).",
            style = MaterialTheme.typography.bodySmall,
            color = TggDim,
        )
        Spacer(Modifier.height(6.dp))
        val graphs = state.offlineGraphs.ifEmpty {
            MapConfig.OFFLINE_PRESETS.map {
                OfflineGraphUi(it.id, it.name, false, 0L)
            }
        }
        graphs.forEach { graph ->
            TggPanel(
                modifier = Modifier.padding(bottom = 8.dp),
                borderColor = if (graph.installed) TggOk.copy(alpha = 0.5f) else TggLine,
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(graph.name, style = MaterialTheme.typography.titleMedium, color = TggText)
                        Text(
                            text = if (graph.installed) {
                                "Road graph installed · ${graph.sizeBytes / 1024} KB · real road routing offline"
                            } else {
                                "Road graph not installed"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = if (graph.installed) TggOk else TggDim,
                        )
                    }
                    if (graph.installed) {
                        TggActionButton(
                            text = "Delete graph",
                            onClick = { vm.deleteRoadGraph(graph.id) },
                        )
                    } else {
                        TggActionButton(
                            text = "Download graph",
                            onClick = { vm.downloadRoadGraph(graph.id) },
                            primary = true,
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(8.dp))
        Text("SAVED ON THIS DEVICE", style = MaterialTheme.typography.labelSmall, color = TggGold)
        Spacer(Modifier.height(6.dp))
        if (state.offlineRegions.isEmpty()) {
            TggPanel {
                Text(
                    text = "No offline regions yet.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TggDim,
                )
            }
        } else {
            state.offlineRegions.forEach { region ->
                TggPanel(
                    modifier = Modifier.padding(bottom = 8.dp),
                    borderColor = if (region.complete) TggOk.copy(alpha = 0.5f) else TggLine,
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(region.name.ifBlank { "Region ${region.id}" }, style = MaterialTheme.typography.titleMedium, color = TggText)
                            Text(
                                text = when {
                                    region.complete -> "Complete · saved offline"
                                    region.state == "downloading" -> "Downloading · ${(region.progress * 100).toInt()}%"
                                    region.state == "checking" -> "Checking status..."
                                    else -> "Paused · ${(region.progress * 100).toInt()}%"
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = if (region.complete) TggOk else TggDim,
                            )
                        }
                        TggActionButton(
                            text = "Delete",
                            onClick = { vm.deleteOfflineRegion(region.id) },
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    LinearProgressIndicator(
                        progress = { region.progress },
                        modifier = Modifier.fillMaxWidth().height(5.dp),
                        color = if (region.complete) TggOk else TggGold,
                        trackColor = TggLine,
                    )
                }
            }
        }
    }
}
