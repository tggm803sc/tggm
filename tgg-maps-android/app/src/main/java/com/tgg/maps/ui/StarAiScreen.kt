package com.tgg.maps.ui

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.Switch
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.tgg.maps.ui.theme.TggBlack
import com.tgg.maps.ui.theme.TggDim
import com.tgg.maps.ui.theme.TggGold
import com.tgg.maps.ui.theme.TggGoldBright
import com.tgg.maps.ui.theme.TggLine
import com.tgg.maps.ui.theme.TggObsidian
import com.tgg.maps.ui.theme.TggOk
import com.tgg.maps.ui.theme.TggPanel
import com.tgg.maps.ui.theme.TggText

@Composable
fun StarAiScreen(vm: MapsViewModel, state: MapsUiState) {
    var input by remember { mutableStateOf("") }
    // Explicit opt-in is not persisted and resets when leaving this screen.
    var shareTripContext by remember { mutableStateOf(false) }
    val speechLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val spoken = result.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
                ?.trim()
                .orEmpty()
            if (spoken.isNotEmpty()) vm.askStar(spoken, shareTripContext)
        } else {
            vm.askStar("Voice input returned no text. Type a command or try the mic again.")
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(TggBlack)
            .padding(14.dp)
    ) {
        TggScreenHeader(
            title = "STAR AI",
            subtitle = "Local assistant. Uses Ollama when reachable; otherwise answers offline.",
        )
        Spacer(Modifier.height(8.dp))

        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            itemsIndexed(state.starMessages) { _, message ->
                ChatBubble(message)
            }
            if (state.starBusy) {
                item {
                    Text(
                        text = "Star AI is working...",
                        style = MaterialTheme.typography.bodySmall,
                        color = TggGoldBright,
                        modifier = Modifier.padding(4.dp),
                    )
                }
            }
        }

        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf(
                "Summarize my route",
                "How does offline work?",
                "Avoid tolls",
                "Save parking",
                "Find gas",
                "Walking mode",
            ).forEach { prompt ->
                TggChip(text = prompt, onClick = { vm.askStar(prompt, shareTripContext) })
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Switch(checked = shareTripContext, onCheckedChange = { shareTripContext = it })
            Text("Share current trip and position with local model", style = MaterialTheme.typography.bodySmall,
                color = TggDim, modifier = Modifier.padding(start = 8.dp).weight(1f))
        }
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = input,
                onValueChange = { input = it },
                modifier = Modifier.weight(1f),
                placeholder = { Text("Ask Star AI", color = TggDim) },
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
            TggActionButton(
                text = "Mic",
                onClick = {
                    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        putExtra(RecognizerIntent.EXTRA_PROMPT, "Say a TGG Maps command")
                    }
                    runCatching { speechLauncher.launch(intent) }
                        .onFailure { vm.askStar("Voice input is not available on this device. Type a command instead.") }
                },
                modifier = Modifier.padding(start = 8.dp),
            )
            TggActionButton(
                text = "Send",
                enabled = !state.starBusy && !state.ollamaModelTestBusy,
                onClick = {
                    if (input.isNotBlank()) {
                        vm.askStar(input, shareTripContext)
                        input = ""
                    }
                },
                modifier = Modifier.padding(start = 8.dp),
                primary = true,
            )
        }
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            TggActionButton(
                text = if (state.ollamaProbeBusy) "Testing…" else "Test Ollama",
                onClick = { vm.probeOllama() },
                enabled = !state.ollamaProbeBusy && !state.ollamaModelTestBusy,
            )
            Text(
                text = vm.getSettings().ollamaModel,
                style = MaterialTheme.typography.bodySmall,
                color = TggDim,
                maxLines = 1,
                modifier = Modifier.padding(start = 8.dp),
            )
        }
        TggActionButton(
            text = if (state.ollamaModelTestBusy) "Testing model reply…" else "Test model reply · no trip data",
            onClick = { vm.testSavedOllamaModel() },
            enabled = !state.starBusy && !state.ollamaProbeBusy && !state.ollamaModelTestBusy,
            modifier = Modifier.fillMaxWidth(),
        )
        val saved = vm.getSettings()
        state.ollamaModelTest?.takeIf { it.endpoint == saved.ollamaUrl.trim().trimEnd('/') &&
            it.model == saved.ollamaModel.trim().ifEmpty { "llama3.2" } }?.let { result ->
            Text(result.status(), style = MaterialTheme.typography.bodySmall,
                color = if (result.ok) TggOk else TggGoldBright)
        }
        state.ollamaProbe?.takeIf { it.endpoint == saved.ollamaUrl.trim().trimEnd('/') }?.let { probe ->
            Text(probe.statusFor(saved.ollamaModel), style = MaterialTheme.typography.bodySmall,
                color = TggGoldBright, modifier = Modifier.padding(top = 6.dp))
        }
    }
}

@Composable
private fun ChatBubble(message: ChatMessage) {
    val isUser = message.fromUser
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start,
    ) {
        Surface(
            modifier = Modifier.widthIn(max = 320.dp),
            color = if (isUser) TggGold.copy(alpha = 0.18f) else TggPanel,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, if (isUser) TggGold.copy(alpha = 0.5f) else TggLine),
        ) {
            Column(Modifier.padding(11.dp)) {
                if (!isUser && message.source != null) {
                    val label = when (message.source) {
                        "ollama" -> "OLLAMA · LOCAL MODEL"
                        "command" -> "HANDS-FREE COMMAND"
                        else -> "OFFLINE STAR AI"
                    }
                    val color: Color = when (message.source) {
                        "ollama" -> TggOk
                        "command" -> TggGold
                        else -> TggGoldBright
                    }
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelSmall,
                        color = color,
                        modifier = Modifier.padding(bottom = 4.dp),
                    )
                }
                Text(
                    text = message.text,
                    style = MaterialTheme.typography.bodyMedium,
                    color = TggText,
                )
            }
        }
    }
}
