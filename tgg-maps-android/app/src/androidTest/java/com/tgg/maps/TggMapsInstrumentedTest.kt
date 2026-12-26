package com.tgg.maps

import android.Manifest
import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import androidx.test.uiautomator.UiDevice
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.RuleChain
import org.junit.runner.RunWith

/**
 * On-device checks for the TGG Maps 2027 UI. These run against a real
 * emulator or phone, not a JVM mock.
 *
 * The route tests accept both answers: OSRM/OpenStreetMap online routing, or
 * the honest offline fallback notice. They never require the direct-line
 * fallback to be called safe road navigation.
 */
@RunWith(AndroidJUnit4::class)
class TggMapsInstrumentedTest {

    private val grantLocation: GrantPermissionRule = GrantPermissionRule.grant(
        Manifest.permission.ACCESS_FINE_LOCATION,
        Manifest.permission.ACCESS_COARSE_LOCATION,
    )
    private val composeRule = createAndroidComposeRule<MainActivity>()

    @get:Rule
    val rules: RuleChain = RuleChain.outerRule(grantLocation).around(composeRule)

    private fun waitForText(text: String, substring: Boolean = false, timeoutMs: Long = 30_000) {
        composeRule.waitUntil(timeoutMs) {
            composeRule.onAllNodesWithText(text, substring = substring)
                .fetchSemanticsNodes().isNotEmpty()
        }
    }

    private fun waitForAnyText(vararg texts: String, timeoutMs: Long = 30_000): String {
        composeRule.waitUntil(timeoutMs) {
            texts.any { text ->
                composeRule.onAllNodesWithText(text, substring = true)
                    .fetchSemanticsNodes().isNotEmpty()
            }
        }
        return texts.first { text ->
            composeRule.onAllNodesWithText(text, substring = true)
                .fetchSemanticsNodes().isNotEmpty()
        }
    }

    private fun saveScreenshot(name: String) {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val device = UiDevice.getInstance(instrumentation)
        // Compose updates the semantics tree before the display surface and map
        // tiles settle. Wait in real time so the screenshot matches the state.
        Thread.sleep(3_000)
        device.waitForIdle(2_000)
        val bitmap = device.takeScreenshot()
        // connectedAndroidTest uninstalls the app after the run, so save each
        // screenshot to shared Downloads through MediaStore while tests run.
        // Unique name per run: MediaStore keeps hidden rows after files are deleted.
        val stampedName = name.removeSuffix(".png") + "-" + System.currentTimeMillis() + ".png"
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, stampedName)
            put(MediaStore.MediaColumns.MIME_TYPE, "image/png")
            put(
                MediaStore.MediaColumns.RELATIVE_PATH,
                Environment.DIRECTORY_DOWNLOADS + "/tgg-maps-screenshots",
            )
        }
        val resolver = instrumentation.targetContext.contentResolver
        val collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI
        val uri = resolver.insert(collection, values) ?: return
        resolver.openOutputStream(uri)?.use { stream ->
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)
        }
    }

    @Test
    fun mapScreen_showsCoreControls_andToggles3D() {
        waitForText("Search destination or TGG stop")
        waitForText("3D OFF")
        waitForText("Voice ON")
        waitForText("Recenter")
        waitForText("TGG HQ")
        saveScreenshot("01-map.png")

        composeRule.onNodeWithText("3D OFF").performClick()
        waitForText("3D ON")
        saveScreenshot("02-map-3d.png")
    }

    @Test
    fun bottomTabs_openEveryScreen() {
        waitForText("Search destination or TGG stop")

        composeRule.onNodeWithContentDescription("Star AI").performClick()
        waitForText("STAR AI")
        waitForText("How does offline work?")
        saveScreenshot("03-star-ai.png")

        composeRule.onNodeWithContentDescription("Connect").performClick()
        waitForText("TGG CONNECT")
        waitForText("Send trip summary")
        saveScreenshot("04-connect.png")

        composeRule.onNodeWithContentDescription("Offline").performClick()
        waitForText("OFFLINE MAPS")
        waitForText("Chester County")
        waitForText("Rock Hill")
        waitForText("Fort Mill")
        waitForText("Charlotte")
        waitForText("OFFLINE ROAD GRAPHS")
        saveScreenshot("05-offline.png")

        composeRule.onNodeWithContentDescription("Settings").performClick()
        waitForText("SETTINGS")
        waitForText("Ollama URL")
        saveScreenshot("06-settings.png")

        composeRule.onNodeWithContentDescription("Map").performClick()
        waitForText("Search destination or TGG stop")
    }

    @Test
    fun quickStop_plansRoute_withHonestNotice() {
        waitForText("TGG HQ")
        // Turn 3D on first so the navigation screenshot shows tilted 3D buildings.
        waitForText("3D OFF")
        composeRule.onNodeWithText("3D OFF").performClick()
        waitForText("3D ON")
        composeRule.onNodeWithText("Studio 808").performClick()

        val notice = waitForAnyText("Route ready: OSRM", "Offline route: network unavailable", "Offline road route")
        composeRule.onNodeWithText(notice, substring = true).assertIsDisplayed()
        assertFalse("Fallback must not call the direct line safe navigation", notice.contains("safe", ignoreCase = true))

        waitForText("Demo next fix")
        waitForText("Demo off-route")
        waitForText("Reroutes 0")
        saveScreenshot("07-navigation.png")
    }

    @Test
    fun demoFixes_advanceAndTriggerAutomaticReroute() {
        waitForText("TGG HQ")
        composeRule.onNodeWithText("Studio 808").performClick()
        waitForAnyText("Route ready: OSRM", "Offline route: network unavailable", "Offline road route")
        waitForText("Demo next fix")

        composeRule.onNodeWithText("Demo next fix").performClick()
        composeRule.waitForIdle()
        saveScreenshot("08-after-next-fix.png")

        composeRule.onNodeWithText("Demo off-route").performClick()
        waitForText("Reroutes 1", timeoutMs = 90_000)
        val rerouteNotice = waitForAnyText(
            "Off route. Rerouted via OSRM",
            "Off route. Rerouted via offline road graph",
            "Off route. Network unavailable",
            timeoutMs = 90_000,
        )
        assertFalse(rerouteNotice.contains("safe", ignoreCase = true))
        saveScreenshot("09-after-reroute.png")

        composeRule.onNodeWithText("End").performClick()
        composeRule.waitUntil(15_000) {
            composeRule.onAllNodesWithText("Demo next fix").fetchSemanticsNodes().isEmpty()
        }
        composeRule.waitUntil(15_000) {
            composeRule.onAllNodesWithText("Reroutes 1", substring = true)
                .fetchSemanticsNodes().isEmpty()
        }
        // After End, the search field keeps the last destination name.
        assertTrue(
            composeRule.onAllNodesWithText("Studio 808", substring = true)
                .fetchSemanticsNodes().isNotEmpty()
        )
    }

    private fun scrollClick(text: String) {
        composeRule.onNodeWithText(text).performScrollTo().performClick()
    }

    @Test
    fun phase3_savedPlacesParkingAndPrivateHistory() {
        waitForText("TGG HQ")
        composeRule.onNodeWithText("Studio 808").performClick()
        waitForAnyText("Route ready: OSRM", "Offline route: network unavailable", "Offline road route")

        scrollClick("Save Home")
        waitForText("Saved Studio 808 as Home", substring = true)
        scrollClick("Save Favorite")
        waitForText("favorites", substring = true)
        scrollClick("Save parking")
        waitForText("Parking spot saved", substring = true)

        composeRule.onNodeWithText("End").performClick()
        composeRule.waitUntil(15_000) {
            composeRule.onAllNodesWithText("Demo next fix").fetchSemanticsNodes().isEmpty()
        }

        composeRule.onNodeWithContentDescription("Settings").performClick()
        waitForText("PRIVATE TRIP HISTORY")
        waitForText("Home: Studio 808", substring = true)
        waitForText("Studio 808", substring = true)
        composeRule.onNodeWithText("Clear trip history").performScrollTo()
        Thread.sleep(1_500)
        saveScreenshot("18-saved-places-history.png")

        scrollClick("Clear trip history")
        waitForText("No trips yet", substring = true)
    }

    @Test
    fun phase3_profilesAvoidTollsAndHandsFreeCommands() {
        waitForText("Profile: Driving")
        scrollClick("Profile: Driving")
        waitForText("Profile: Walking")
        scrollClick("Profile: Walking")
        waitForText("Profile: Cycling")
        scrollClick("Profile: Cycling")
        waitForText("Profile: Truck")
        scrollClick("Profile: Truck")
        waitForText("Profile: Driving")

        scrollClick("Avoid tolls OFF")
        waitForText("Avoid tolls ON")
        scrollClick("Avoid tolls ON")
        waitForText("Avoid tolls OFF")

        composeRule.onNodeWithContentDescription("Star AI").performClick()
        waitForText("STAR AI")
        waitForText("Mic")
        composeRule.onNodeWithText("Save parking").performScrollTo().performClick()
        waitForText("Parking spot saved", substring = true)
        composeRule.onNodeWithText("Walking mode").performScrollTo().performClick()
        waitForText("Travel profile set to Walking", substring = true)
        saveScreenshot("19-star-ai-commands.png")
    }

}
