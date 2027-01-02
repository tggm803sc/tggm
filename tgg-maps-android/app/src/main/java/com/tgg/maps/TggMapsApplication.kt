package com.tgg.maps

import android.app.Application
import org.maplibre.android.MapLibre

class TggMapsApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        // MapLibre needs one-time initialization before any MapView is created.
        MapLibre.getInstance(this)
    }
}
