package com.tgg.maps

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.content.ContextCompat
import com.tgg.maps.ui.MapsViewModel
import com.tgg.maps.ui.TggMapsApp
import com.tgg.maps.ui.theme.TggMapsTheme

class MainActivity : ComponentActivity() {

    private val vm: MapsViewModel by viewModels()

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val granted = result[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            result[Manifest.permission.ACCESS_COARSE_LOCATION] == true ||
            hasLocationPermission()
        if (granted) {
            vm.startGps()
        } else {
            vm.onPermissionDenied()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleIntent(intent)
        setContent {
            TggMapsTheme {
                TggMapsApp(
                    vm = vm,
                    onRequestLocation = { ensureLocationPermission() },
                )
            }
        }
        ensureLocationPermission()
    }

    public override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    /** Handles deep links from TGG World, TGG OS, TGG Phone and TGG Watch. */
    private fun handleIntent(intent: Intent?) {
        val uri = intent?.data?.toString() ?: return
        vm.openDeepLink(uri)
    }

    private fun hasLocationPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED
    }

    private fun ensureLocationPermission() {
        if (hasLocationPermission()) {
            vm.startGps()
        } else {
            permissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                )
            )
        }
    }
}
