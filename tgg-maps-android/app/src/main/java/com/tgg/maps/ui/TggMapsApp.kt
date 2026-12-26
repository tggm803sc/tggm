package com.tgg.maps.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tgg.maps.ui.theme.TggBlack
import com.tgg.maps.ui.theme.TggDim
import com.tgg.maps.ui.theme.TggGoldBright
import com.tgg.maps.ui.theme.TggLine
import com.tgg.maps.ui.theme.TggObsidian

private data class TabItem(val label: String, val icon: ImageVector)

private val TABS = listOf(
    TabItem("Map", Icons.Filled.Place),
    TabItem("Star AI", Icons.Filled.Star),
    TabItem("Connect", Icons.Filled.Share),
    TabItem("Offline", Icons.Filled.KeyboardArrowDown),
    TabItem("Settings", Icons.Filled.Settings),
)

@Composable
fun TggMapsApp(vm: MapsViewModel, onRequestLocation: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    var tab by rememberSaveable { mutableIntStateOf(0) }

    LaunchedEffect(tab) {
        if (tab == 3) vm.refreshOfflineRegions()
    }

    Scaffold(
        containerColor = TggBlack,
        bottomBar = {
            TggBottomBar(selected = tab, onSelect = { tab = it })
        },
    ) { padding ->
        Box(
            Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            when (tab) {
                0 -> MapScreen(vm = vm, state = state, onRequestLocation = onRequestLocation)
                1 -> StarAiScreen(vm = vm, state = state)
                2 -> ConnectScreen(vm = vm, state = state)
                3 -> OfflineScreen(vm = vm, state = state)
                else -> SettingsScreen(vm = vm, state = state)
            }
        }
    }
}

@Composable
private fun TggBottomBar(selected: Int, onSelect: (Int) -> Unit) {
    Surface(color = TggObsidian) {
        Column {
            HorizontalDivider(color = TggLine)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 6.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceEvenly,
            ) {
                TABS.forEachIndexed { index, item ->
                    val isSelected = selected == index
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(12.dp))
                            .background(
                                if (isSelected) TggGoldBright.copy(alpha = 0.12f) else TggObsidian
                            )
                            .clickable { onSelect(index) }
                            .padding(vertical = 7.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Icon(
                            imageVector = item.icon,
                            contentDescription = item.label,
                            tint = if (isSelected) TggGoldBright else TggDim,
                            modifier = Modifier.size(22.dp),
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = item.label,
                            style = MaterialTheme.typography.labelSmall,
                            color = if (isSelected) TggGoldBright else TggDim,
                        )
                    }
                }
            }
        }
    }
}
