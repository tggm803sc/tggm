package com.tgg.maps.car

import android.content.Intent
import androidx.car.app.CarAppService
import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.Session
import androidx.car.app.model.Action
import androidx.car.app.model.CarLocation
import androidx.car.app.model.Pane
import androidx.car.app.model.PaneTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import androidx.car.app.validation.HostValidator
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Trip snapshot shared from the phone UI to the Android Auto companion screen.
 * The full vector map stays on the phone; the car screen shows trip status and
 * the next maneuver so it stays simple, safe and readable while driving.
 */
object CarTripState {
    data class Data(
        val active: Boolean,
        val destination: String,
        val instruction: String,
        val remaining: String,
        val routeSource: String,
        val updatedAtMillis: Long,
    )

    @Volatile
    var current: Data = Data(
        active = false,
        destination = "No destination",
        instruction = "Plan a route on your phone to start.",
        remaining = "",
        routeSource = "",
        updatedAtMillis = 0L,
    )

    private val listeners = CopyOnWriteArrayList<() -> Unit>()

    fun addListener(listener: () -> Unit) {
        listeners.add(listener)
    }

    fun removeListener(listener: () -> Unit) {
        listeners.remove(listener)
    }

    fun update(data: Data) {
        current = data
        for (listener in listeners) {
            runCatching { listener() }
        }
    }
}

class TggMapsCarAppService : CarAppService() {
    override fun createHostValidator(): HostValidator =
        HostValidator.ALLOW_ALL_HOSTS_VALIDATOR

    override fun onCreateSession(): Session = TggMapsCarSession()
}

class TggMapsCarSession : Session() {
    override fun onCreateScreen(intent: Intent): Screen = TggMapsCarScreen(carContext)
}

/**
 * Android Auto / Car App Library screen. It shows the current trip status and
 * honest data source. It is built into the APK; it has not been tested on a
 * car head unit or Android Auto Desktop Head Unit in this workspace.
 */
class TggMapsCarScreen(carContext: CarContext) : Screen(carContext) {
    private val listener: () -> Unit = { invalidate() }

    init {
        CarTripState.addListener(listener)
    }

    override fun onGetTemplate(): Template {
        val s = CarTripState.current
        val pane = Pane.Builder()
            .addRow(
                Row.Builder()
                    .setTitle("TGG Maps 2027")
                    .addText(if (s.active) "Navigation active" else "Navigation idle")
                    .build()
            )
            .addRow(
                Row.Builder()
                    .setTitle("Destination")
                    .addText(s.destination)
                    .build()
            )
            .addRow(
                Row.Builder()
                    .setTitle("Next instruction")
                    .addText(s.instruction)
                    .build()
            )
        if (s.remaining.isNotBlank()) {
            pane.addRow(
                Row.Builder()
                    .setTitle("Remaining")
                    .addText(s.remaining)
                    .build()
            )
        }
        if (s.routeSource.isNotBlank()) {
            pane.addRow(
                Row.Builder()
                    .setTitle("Route source")
                    .addText(s.routeSource)
                    .build()
            )
        }
        pane.addRow(
            Row.Builder()
                .setTitle("Full map on phone")
                .addText("Open TGG Maps on your phone for the 3D map, search, offline and Star AI.")
                .build()
        )
        return PaneTemplate.Builder(pane.build())
            .setTitle("TGG Maps")
            .setHeaderAction(Action.APP_ICON)
            .build()
    }
}
