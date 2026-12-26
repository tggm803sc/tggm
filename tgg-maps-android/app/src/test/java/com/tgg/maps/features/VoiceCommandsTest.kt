package com.tgg.maps.features

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceCommandsTest {

    @Test
    fun destinations() {
        assertEquals(VoiceCommand.NavigateTo("Studio 808"), VoiceCommands.parse("navigate to Studio 808"))
        assertEquals(VoiceCommand.NavigateTo("Tgg Hq"), VoiceCommands.parse("take me to tgg hq"))
        assertEquals(VoiceCommand.NavigateTo("Rock Hill"), VoiceCommands.parse("Drive to Rock Hill!"))
        assertEquals(VoiceCommand.NavigateTo("Chester"), VoiceCommands.parse("walk to chester"))
    }

    @Test
    fun homeAndWork() {
        assertEquals(VoiceCommand.GoHome, VoiceCommands.parse("take me home"))
        assertEquals(VoiceCommand.GoHome, VoiceCommands.parse("go home"))
        assertEquals(VoiceCommand.GoWork, VoiceCommands.parse("go to work"))
        assertEquals(VoiceCommand.GoWork, VoiceCommands.parse("Navigate to work"))
    }

    @Test
    fun navigationControls() {
        assertEquals(VoiceCommand.StartNavigation, VoiceCommands.parse("start navigation"))
        assertEquals(VoiceCommand.StopNavigation, VoiceCommands.parse("cancel navigation"))
        assertEquals(VoiceCommand.SaveParking, VoiceCommands.parse("save parking spot"))
        assertEquals(VoiceCommand.NextStepInfo, VoiceCommands.parse("what is the next turn?"))
    }

    @Test
    fun settingsCommands() {
        assertEquals(VoiceCommand.AvoidTolls(true), VoiceCommands.parse("avoid tolls"))
        assertEquals(VoiceCommand.AvoidTolls(false), VoiceCommands.parse("allow tolls"))
        assertEquals(VoiceCommand.SetVoice(false), VoiceCommands.parse("mute voice"))
        assertEquals(VoiceCommand.SetVoice(true), VoiceCommands.parse("turn on voice"))
        assertEquals(VoiceCommand.ChangeProfile(TravelProfile.WALKING), VoiceCommands.parse("walking mode"))
        assertEquals(VoiceCommand.ChangeProfile(TravelProfile.CYCLING), VoiceCommands.parse("cycling profile"))
        assertEquals(VoiceCommand.ChangeProfile(TravelProfile.TRUCK), VoiceCommands.parse("truck mode"))
        assertEquals(VoiceCommand.ChangeProfile(TravelProfile.DRIVING), VoiceCommands.parse("car mode"))
    }

    @Test
    fun nearbyAndFavorites() {
        assertEquals(VoiceCommand.FindNearby("fuel"), VoiceCommands.parse("find gas"))
        assertEquals(VoiceCommand.FindNearby("fuel"), VoiceCommands.parse("nearest gas station"))
        assertEquals(VoiceCommand.FindNearby("charging"), VoiceCommands.parse("find charger"))
        assertEquals(VoiceCommand.FindNearby("restaurant"), VoiceCommands.parse("restaurants near me"))
        assertEquals(VoiceCommand.FindNearby("grocery"), VoiceCommands.parse("find grocery near me"))
        assertEquals(VoiceCommand.NavigateToFavorite("Studio 808"), VoiceCommands.parse("save favorite Studio 808"))
    }

    @Test
    fun questionsFallThrough() {
        val q = VoiceCommands.parse("How does offline navigation work?")
        assertTrue(q is VoiceCommand.AskQuestion)
        assertEquals("How does offline navigation work?", (q as VoiceCommand.AskQuestion).text)
        assertEquals(VoiceCommand.None, VoiceCommands.parse("   "))
    }
}
