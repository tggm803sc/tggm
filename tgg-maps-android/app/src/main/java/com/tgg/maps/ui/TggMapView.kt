package com.tgg.maps.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.tgg.maps.map.MapConfig
import com.tgg.maps.map.MapController
import com.tgg.maps.navigation.GeoMath
import com.tgg.maps.navigation.GeoPoint
import com.tgg.maps.navigation.Place
import com.tgg.maps.navigation.Route
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style

@Composable
fun TggMapView(
    userLocation: GeoPoint,
    route: Route?,
    destination: Place?,
    is3D: Boolean,
    followUser: Boolean,
    navigationActive: Boolean,
    currentStepIndex: Int,
    recenterTick: Int,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val controller = remember { MapController() }
    var styleReady by remember { mutableStateOf(false) }

    val mapView = remember {
        MapView(context).also { it.onCreate(null) }
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> mapView.onStart()
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                Lifecycle.Event.ON_STOP -> mapView.onStop()
                Lifecycle.Event.ON_DESTROY -> mapView.onDestroy()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            runCatching { mapView.onStop() }
            runCatching { mapView.onDestroy() }
        }
    }

    LaunchedEffect(Unit) {
        mapView.getMapAsync { map ->
            controller.attach(map)
            map.uiSettings.isAttributionEnabled = true
            map.uiSettings.isCompassEnabled = true
            map.uiSettings.isTiltGesturesEnabled = true
            map.uiSettings.isRotateGesturesEnabled = true
            map.setStyle(Style.Builder().fromUri(MapConfig.STYLE_URL)) { style ->
                controller.onStyleLoaded(style)
                styleReady = true
            }
        }
    }

    AndroidView(
        factory = { mapView },
        modifier = modifier,
    )

    LaunchedEffect(styleReady, route, userLocation, destination) {
        if (!styleReady) return@LaunchedEffect
        controller.updateRoute(route)
        controller.updateUser(userLocation)
        controller.updateDestination(destination)
    }

    LaunchedEffect(styleReady, is3D) {
        if (!styleReady) return@LaunchedEffect
        controller.update3d(is3D)
        if (!navigationActive) {
            controller.overviewCamera(userLocation, is3D)
        }
    }

    LaunchedEffect(styleReady, userLocation, is3D, navigationActive, route, followUser, currentStepIndex) {
        if (!styleReady || !followUser) return@LaunchedEffect
        if (navigationActive && route != null) {
            val bearing = bearingToNextStep(userLocation, route, currentStepIndex)
            controller.navigateCamera(userLocation, is3D, bearing)
        }
    }

    LaunchedEffect(recenterTick) {
        if (recenterTick > 0 && styleReady) {
            if (navigationActive && route != null) {
                controller.navigateCamera(
                    userLocation,
                    is3D,
                    bearingToNextStep(userLocation, route, currentStepIndex),
                )
            } else {
                controller.overviewCamera(userLocation, is3D)
            }
        }
    }
}

private fun bearingToNextStep(userLocation: GeoPoint, route: Route, currentStepIndex: Int): Double {
    val target = route.steps.getOrNull(currentStepIndex)?.location
        ?: route.points.getOrNull(route.points.size - 1)
        ?: return 0.0
    if (GeoMath.haversineMeters(userLocation, target) < 3.0) return 0.0
    return GeoMath.bearingDegrees(userLocation, target)
}
