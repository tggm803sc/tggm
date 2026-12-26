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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.tgg.maps.data.ConnectAdapter
import com.tgg.maps.data.ConnectTask
import com.tgg.maps.ui.theme.TggBlack
import com.tgg.maps.ui.theme.TggDanger
import com.tgg.maps.ui.theme.TggDim
import com.tgg.maps.ui.theme.TggGold
import com.tgg.maps.ui.theme.TggGoldBright
import com.tgg.maps.ui.theme.TggInfo
import com.tgg.maps.ui.theme.TggLine
import com.tgg.maps.ui.theme.TggOk
import com.tgg.maps.ui.theme.TggText

@Composable
fun ConnectScreen(vm: MapsViewModel, state: MapsUiState) {
    val settings = vm.getSettings()
    val overview = state.connectOverview

    Column(
        Modifier
            .fillMaxSize()
            .background(TggBlack)
            .verticalScroll(rememberScrollState())
            .padding(14.dp)
    ) {
        TggScreenHeader(
            title = "TGG CONNECT",
            subtitle = "Relay health, adapters and task ledger. Uses the token from Settings.",
        )
        Spacer(Modifier.height(10.dp))

        TggPanel {
            TggKeyValue("Relay URL", settings.connectUrl)
            TggKeyValue("Token", if (settings.connectToken.isBlank()) "Not set" else "Saved on device")
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TggActionButton(
                    text = if (state.connectBusy) "Loading..." else "Refresh",
                    onClick = { vm.refreshConnect() },
                    modifier = Modifier.weight(1f),
                    primary = true,
                    enabled = !state.connectBusy,
                )
                TggActionButton(
                    text = "Send trip summary",
                    onClick = { vm.sendTripSummary() },
                    modifier = Modifier.weight(1.4f),
                    enabled = !state.connectBusy,
                )
            }
            if (state.connectBusy) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(top = 8.dp),
                ) {
                    CircularProgressIndicator(Modifier.size(16.dp), color = TggGold, strokeWidth = 2.dp)
                    Text(
                        "Talking to TGG Connect...",
                        style = MaterialTheme.typography.bodySmall,
                        color = TggDim,
                        modifier = Modifier.padding(start = 8.dp),
                    )
                }
            }
            state.connectMessage?.let {
                Text(
                    text = it,
                    style = MaterialTheme.typography.bodySmall,
                    color = if (overview?.error != null) TggDanger else TggGoldBright,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
        }

        Spacer(Modifier.height(12.dp))
        if (overview != null) {
            TggPanel(borderColor = if (overview.health.ok) TggOk.copy(alpha = 0.5f) else TggDanger.copy(alpha = 0.5f)) {
                Text("RELAY", style = MaterialTheme.typography.labelSmall, color = TggGold)
                Spacer(Modifier.height(4.dp))
                Text(
                    text = if (overview.health.ok) "Online · ${overview.health.service}" else "Offline · ${overview.health.message}",
                    style = MaterialTheme.typography.titleMedium,
                    color = if (overview.health.ok) TggOk else TggDanger,
                )
                TggKeyValue("Registry access", if (overview.registryVerified) "Verified" else "Not verified")
                TggKeyValue("Task read access", if (overview.tasksVerified) "Verified" else "Not verified")
                TggKeyValue("Maps adapter", when {
                    overview.mapsAdapterReady -> "Registered · trip summary supported"
                    overview.registryVerified -> "Missing adapter or capability"
                    else -> "Not verified"
                })
                overview.error?.let {
                    Text(
                        text = it,
                        style = MaterialTheme.typography.bodySmall,
                        color = TggDim,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
            }

            Spacer(Modifier.height(12.dp))
            TggPanel {
                Text(
                    text = "ADAPTERS (${overview.adapters.size})",
                    style = MaterialTheme.typography.labelSmall,
                    color = TggGold,
                )
                Spacer(Modifier.height(6.dp))
                if (overview.adapters.isEmpty()) {
                    Text(
                        text = if (overview.registryVerified) "No registered adapters." else "Registry access not verified. Check registry:read and the token.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TggDim,
                    )
                } else {
                    overview.adapters.forEach { adapter -> AdapterRow(adapter) }
                }
            }

            Spacer(Modifier.height(12.dp))
            TggPanel {
                Text(
                    text = "RECENT TASKS (${overview.tasks.size})",
                    style = MaterialTheme.typography.labelSmall,
                    color = TggGold,
                )
                Spacer(Modifier.height(6.dp))
                if (overview.tasks.isEmpty()) {
                    Text(
                        text = if (overview.tasksVerified) "No recent tasks." else "Task access not verified. Check tasks:read and the token.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TggDim,
                    )
                } else {
                    overview.tasks.forEach { task -> TaskRow(task) }
                }
            }
        }

        Spacer(Modifier.height(12.dp))
        TggPanel {
            Text("HOW TO CONNECT", style = MaterialTheme.typography.labelSmall, color = TggGold)
            Spacer(Modifier.height(6.dp))
            Text(
                text = "1. Start the free local relay: node tgg-connect/server.mjs with TGG_CONNECT_TOKEN set.\n" +
                    "2. On an emulator use http://10.0.2.2:10050. On a phone prefer the private Tailscale HTTPS address.\n" +
                    "3. Register the adapter once with POST /v1/adapters: adapter_id tgg-maps-2027, capability maps.trip.summary.\n" +
                    "4. Create a scoped token for tgg-maps-2027 with registry:read, tasks:read and tasks:write for project tgg-maps-android, then paste it in Settings.\n" +
                    "5. The trip summary task targets tgg-maps-2027. The relay holds it as blocked until an operator approves it.",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
            )
        }
    }
}

@Composable
private fun AdapterRow(adapter: ConnectAdapter) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(Modifier.weight(1f)) {
            Text(adapter.name, style = MaterialTheme.typography.titleMedium, color = TggText)
            Text(adapter.id, style = MaterialTheme.typography.bodySmall, color = TggDim)
        }
        val color = when (adapter.status) {
            "active" -> TggOk
            "external" -> TggInfo
            "offline" -> TggDanger
            else -> TggGoldBright
        }
        TggPill(text = adapter.status.uppercase(), color = color)
    }
}

@Composable
private fun TaskRow(task: ConnectTask) {
    Column(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = task.operation.ifBlank { "task" },
                style = MaterialTheme.typography.titleMedium,
                color = TggText,
                modifier = Modifier.weight(1f),
            )
            TggPill(
                text = task.status.uppercase(),
                color = if (task.status == "succeeded") TggOk else TggGoldBright,
            )
        }
        Text(
            text = "${task.id.take(8)} → ${task.targetAdapter.ifBlank { "unassigned" }}",
            style = MaterialTheme.typography.bodySmall,
            color = TggDim,
        )
    }
}
