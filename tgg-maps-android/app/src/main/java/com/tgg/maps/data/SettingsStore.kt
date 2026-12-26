package com.tgg.maps.data

import android.content.Context

/**
 * Local app settings. Stored in private SharedPreferences.
 * Secret values (TGG Connect token, optional Mapillary token) are never logged.
 */
class SettingsStore(context: Context) {
    private val prefs = context.applicationContext
        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    var ollamaUrl: String
        get() = prefs.getString(KEY_OLLAMA_URL, DEFAULT_OLLAMA_URL) ?: DEFAULT_OLLAMA_URL
        set(value) = prefs.edit().putString(KEY_OLLAMA_URL, value.trim()).apply()

    var ollamaModel: String
        get() = prefs.getString(KEY_OLLAMA_MODEL, DEFAULT_OLLAMA_MODEL) ?: DEFAULT_OLLAMA_MODEL
        set(value) = prefs.edit().putString(KEY_OLLAMA_MODEL, value.trim()).apply()

    var connectUrl: String
        get() = prefs.getString(KEY_CONNECT_URL, DEFAULT_CONNECT_URL) ?: DEFAULT_CONNECT_URL
        set(value) = prefs.edit().putString(KEY_CONNECT_URL, value.trim()).apply()

    var connectToken: String
        get() = prefs.getString(KEY_CONNECT_TOKEN, "") ?: ""
        set(value) = prefs.edit().putString(KEY_CONNECT_TOKEN, value.trim()).apply()

    var offlineGraphUrl: String
        get() = prefs.getString(KEY_GRAPH_URL, OfflineGraphManager.DEFAULT_GRAPH_BASE_URL)
            ?: OfflineGraphManager.DEFAULT_GRAPH_BASE_URL
        set(value) = prefs.edit().putString(KEY_GRAPH_URL, value.trim()).apply()

    var trafficFeedUrl: String
        get() = prefs.getString(KEY_TRAFFIC_URL, "") ?: ""
        set(value) = prefs.edit().putString(KEY_TRAFFIC_URL, value.trim()).apply()

    var mapillaryToken: String
        get() = prefs.getString(KEY_MAPILLARY_TOKEN, "") ?: ""
        set(value) = prefs.edit().putString(KEY_MAPILLARY_TOKEN, value.trim()).apply()

    var voiceEnabled: Boolean
        get() = prefs.getBoolean(KEY_VOICE_ENABLED, true)
        set(value) = prefs.edit().putBoolean(KEY_VOICE_ENABLED, value).apply()

    var unitsMetric: Boolean
        get() = prefs.getBoolean(KEY_UNITS_METRIC, true)
        set(value) = prefs.edit().putBoolean(KEY_UNITS_METRIC, value).apply()

    var avoidTolls: Boolean
        get() = prefs.getBoolean(KEY_AVOID_TOLLS, false)
        set(value) = prefs.edit().putBoolean(KEY_AVOID_TOLLS, value).apply()

    var gpsBatterySaver: Boolean
        get() = prefs.getBoolean(KEY_GPS_BATTERY_SAVER, false)
        set(value) = prefs.edit().putBoolean(KEY_GPS_BATTERY_SAVER, value).apply()

    companion object {
        const val PREFS_NAME = "tgg_maps_settings"
        const val DEFAULT_OLLAMA_URL = "http://10.0.2.2:11434"
        const val DEFAULT_OLLAMA_MODEL = "llama3.2"
        const val DEFAULT_CONNECT_URL = "http://10.0.2.2:10050"
        private const val KEY_OLLAMA_URL = "ollama_url"
        private const val KEY_OLLAMA_MODEL = "ollama_model"
        private const val KEY_CONNECT_URL = "connect_url"
        private const val KEY_CONNECT_TOKEN = "connect_token"
        private const val KEY_GRAPH_URL = "offline_graph_url"
        private const val KEY_TRAFFIC_URL = "traffic_feed_url"
        private const val KEY_MAPILLARY_TOKEN = "mapillary_token"
        private const val KEY_VOICE_ENABLED = "voice_enabled"
        private const val KEY_UNITS_METRIC = "units_metric"
        private const val KEY_AVOID_TOLLS = "avoid_tolls"
        private const val KEY_GPS_BATTERY_SAVER = "gps_battery_saver"
    }
}
