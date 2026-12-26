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
    var voiceEnabled by remember { mutableStateOf(initial.voiceEnabled) }

    Column(
        Modifier
            .fillMaxSize()
            .background(TggBlack)
            .verticalScroll(rememberScrollState())
            .padding(14.dp)
    ) {
        TggScreenHeader(
            title = "SETTINGS",
            subtitle = "Local endpoints for Ollama and TGG Connect. Nothing here uses a paid API.",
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
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Voice directions", style = MaterialTheme.typography.titleMedium, color = TggText)
                    Text(
                        "Uses the phone's offline text-to-speech engine.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TggDim,
                    )
                }
                Switch(
                    checked = voiceEnabled,
                    onCheckedChange = {
                        voiceEnabled = it
                        vm.setVoiceEnabled(it)
                    },
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = TggBlack,
                        checkedTrackColor = TggGold,
                        uncheckedThumbColor = TggDim,
                        uncheckedTrackColor = TggLine,
                    ),
                )
            }
        }

        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TggActionButton(
                text = "Save settings",
                onClick = {
                    vm.saveSettings(
                        ollamaUrl = ollamaUrl,
                        ollamaModel = ollamaModel,
                        connectUrl = connectUrl,
                        connectToken = connectToken,
                        voiceEnabled = voiceEnabled,
                    )
                },
                modifier = Modifier.weight(1f),
                primary = true,
            )
            TggActionButton(
                text = "Test Ollama",
                onClick = {
                    vm.saveSettings(ollamaUrl, ollamaModel, connectUrl, connectToken, voiceEnabled)
                    vm.probeOllama()
                },
                modifier = Modifier.weight(1f),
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
                    "Nominatim search · OSRM routing · Ollama (local, optional) · TGG Connect (local relay) · " +
                    "Android offline TextToSpeech. No paid APIs and no tracking.",
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
            )
        }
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
