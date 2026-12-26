package com.tgg.maps.features

import java.util.Locale

/** Hands-free navigation commands parsed by Star AI from typed or spoken text. */
sealed interface VoiceCommand {
    data class NavigateTo(val query: String) : VoiceCommand
    data class NavigateToFavorite(val name: String) : VoiceCommand
    data class FindNearby(val category: String) : VoiceCommand
    data class ChangeProfile(val profile: TravelProfile) : VoiceCommand
    data class AvoidTolls(val on: Boolean) : VoiceCommand
    data class SetVoice(val on: Boolean) : VoiceCommand
    data object GoHome : VoiceCommand
    data object GoWork : VoiceCommand
    data object StartNavigation : VoiceCommand
    data object StopNavigation : VoiceCommand
    data object SaveParking : VoiceCommand
    data object NextStepInfo : VoiceCommand
    data class AskQuestion(val text: String) : VoiceCommand
    data object None : VoiceCommand
}

object VoiceCommands {

    fun parse(text: String): VoiceCommand {
        val original = text.trim()
        if (original.isEmpty()) return VoiceCommand.None
        val lower = original.lowercase(Locale.US)
            .replace(Regex("\\s+"), " ")
            .trim()
            .trimEnd('.', '!', '?', ',', ';', ':')

        // Navigation destinations first, so "take me home" is not a search.
        exact(lower, "take me home", "go home", "navigate home", "drive home", "head home", "home")?.let {
            return VoiceCommand.GoHome
        }
        exact(lower, "go to work", "take me to work", "navigate to work", "drive to work", "work")?.let {
            return VoiceCommand.GoWork
        }
        exact(lower, "start navigation", "start route", "start trip", "begin navigation", "resume navigation")
            ?.let { return VoiceCommand.StartNavigation }
        exact(lower, "stop navigation", "end route", "cancel navigation", "end navigation", "stop route", "stop trip")
            ?.let { return VoiceCommand.StopNavigation }
        exact(lower, "save parking", "remember where i parked", "save parking spot", "remember parking", "mark parking")
            ?.let { return VoiceCommand.SaveParking }
        exact(lower, "next turn", "what is the next turn", "what's the next turn", "next instruction", "what is the next instruction")
            ?.let { return VoiceCommand.NextStepInfo }

        if (exact(lower, "avoid tolls", "no tolls", "avoid toll roads", "avoid toll roads on", "avoid toll") != null) {
            return VoiceCommand.AvoidTolls(true)
        }
        if (exact(lower, "allow tolls", "use tolls", "tolls on", "avoid tolls off") != null) {
            return VoiceCommand.AvoidTolls(false)
        }
        if (exact(lower, "mute", "mute voice", "voice off", "turn off voice", "silence voice", "silent") != null) {
            return VoiceCommand.SetVoice(false)
        }
        if (exact(lower, "unmute", "voice on", "turn on voice", "enable voice", "sound on") != null) {
            return VoiceCommand.SetVoice(true)
        }

        profileCommand(lower)?.let { return it }

        nearbyCommand(lower)?.let { return it }

        Regex("^(?:navigate to|take me to|drive to|go to|directions to|route to)\\s+(.+)$")
            .find(lower)?.groupValues?.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() }?.let { target ->
                return VoiceCommand.NavigateTo(cleanTarget(original, target))
            }
        Regex("^walk to\\s+(.+)$").find(lower)?.groupValues?.getOrNull(1)?.trim()
            ?.takeIf { it.isNotEmpty() }?.let { target ->
                return VoiceCommand.NavigateTo(cleanTarget(original, target))
            }

        Regex("^(?:save favorites?|save favorite|favorite)\\s+(.+)$").find(lower)
            ?.groupValues?.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() }?.let { name ->
                return VoiceCommand.NavigateToFavorite(cleanTarget(original, name))
            }

        return VoiceCommand.AskQuestion(original)
    }

    private fun exact(text: String, vararg options: String): String? =
        if (text in options) text else null

    private fun profileCommand(lower: String): VoiceCommand? {
        val profile = when {
            lower.contains("walking") || lower == "walk mode" || lower == "walk profile" -> TravelProfile.WALKING
            lower.contains("cycling") || lower.contains("bicycle") || lower == "bike mode" || lower == "bike profile" -> TravelProfile.CYCLING
            lower.contains("truck") -> TravelProfile.TRUCK
            lower == "driving mode" || lower == "driving profile" || lower == "car mode" || lower == "car profile" -> TravelProfile.DRIVING
            else -> null
        } ?: return null
        if (lower.contains("mode") || lower.contains("profile")) {
            return VoiceCommand.ChangeProfile(profile)
        }
        return null
    }

    private fun nearbyCommand(lower: String): VoiceCommand? {
        val category = when {
            lower.contains("gas station") || lower.contains("gas near") || lower == "find gas" ||
                lower == "nearest gas" || lower == "fuel" || lower == "find fuel" -> "fuel"
            lower.contains("charging station") || lower.contains("ev charg") || lower == "find charger" ||
                lower == "charger" || lower == "charging" -> "charging"
            lower.contains("restaurant") || lower.contains("food near") || lower == "find food" ||
                lower == "food" || lower == "coffee" || lower == "cafe" -> "restaurant"
            lower.contains("grocery") || lower.contains("supermarket") || lower == "find grocery" -> "grocery"
            else -> null
        } ?: return null
        if (lower.contains("find") || lower.contains("near") || lower.contains("nearest") ||
            lower == "gas station" || lower == "ev charging" || lower == "restaurants" || lower == "restaurant"
        ) {
            return VoiceCommand.FindNearby(category)
        }
        return null
    }

    /** Keep the user's casing for the destination part when possible. */
    private fun cleanTarget(original: String, lowerTarget: String): String {
        val idx = original.lowercase(Locale.US).lastIndexOf(lowerTarget)
        val trimmed = if (idx >= 0 && idx + lowerTarget.length <= original.length) {
            original.substring(idx, idx + lowerTarget.length)
        } else {
            lowerTarget
        }
        return trimmed.trim().trimEnd('.', '!', '?', ',').split(" ")
            .joinToString(" ") { word ->
                if (word.length > 1 && word == word.lowercase(Locale.US) &&
                    (word == "sc" || word == "nc") == false
                ) {
                    word.replaceFirstChar { it.uppercase(Locale.US) }
                } else {
                    word.replaceFirstChar { it.uppercase(Locale.US) }
                }
            }
    }
}
