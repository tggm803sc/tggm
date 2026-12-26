package com.tgg.maps.features

import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TrafficAdapterTest {
    private val now = 1_800_000_000_000L

    private fun feed(updated: Long): String =
        """{"source":"open-data-demo","updated_at":$updated,"segments":[{"id":"s1","road":"Main Street","speed_kph":30,"free_flow_kph":50,"updated_at":$updated}]}"""

    @Test
    fun defaultAdapterNeverInventsTraffic() = runBlocking {
        val result = TrafficService().fetch(emptyList())
        assertTrue(result is TrafficResult.Unavailable)
        val reason = (result as TrafficResult.Unavailable).reason
        assertTrue(reason.contains("does not invent"))
        assertFalse(regexNumbers(reason))
    }

    private fun regexNumbers(s: String): Boolean = Regex("\\d").containsMatchIn(s)

    @Test
    fun freshFeedIsLive() = runBlocking {
        val server = MockWebServer()
        server.enqueue(MockResponse().setBody(feed(now - 60_000L)))
        server.start()
        try {
            val adapter = OpenTrafficFeedAdapter(urlProvider = { server.url("/traffic.json").toString() }, nowMillis = { now })
            val result = adapter.fetch(emptyList())
            assertTrue(result is TrafficResult.Live)
            val live = result as TrafficResult.Live
            assertEquals("open-data-demo", live.source)
            assertEquals(1, live.segments.size)
            assertEquals(30, live.segments[0].speedKph)
        } finally {
            server.shutdown()
        }
    }

    @Test
    fun staleFeedIsUnavailable() = runBlocking {
        val server = MockWebServer()
        server.enqueue(MockResponse().setBody(feed(now - 20 * 60_000L)))
        server.start()
        try {
            val adapter = OpenTrafficFeedAdapter(urlProvider = { server.url("/traffic.json").toString() }, nowMillis = { now })
            val result = adapter.fetch(emptyList())
            assertTrue(result is TrafficResult.Unavailable)
            assertTrue((result as TrafficResult.Unavailable).reason.contains("stale"))
        } finally {
            server.shutdown()
        }
    }

    @Test
    fun staleSegmentAndBadJsonAndBlankUrlAreUnavailable() = runBlocking {
        val server = MockWebServer()
        server.enqueue(MockResponse().setBody("""{"source":"x","updated_at":${now},"segments":[{"id":"s","road":"A","speed_kph":20,"free_flow_kph":40,"updated_at":${now - 60 * 60_000L}}]}"""))
        server.enqueue(MockResponse().setBody("not json"))
        server.enqueue(MockResponse().setResponseCode(503))
        server.start()
        try {
            val adapter = OpenTrafficFeedAdapter(urlProvider = { server.url("/traffic.json").toString() }, nowMillis = { now })
            assertTrue(adapter.fetch(emptyList()) is TrafficResult.Unavailable)
            assertTrue(adapter.fetch(emptyList()) is TrafficResult.Unavailable)
            assertTrue(adapter.fetch(emptyList()) is TrafficResult.Unavailable)
        } finally {
            server.shutdown()
        }
        val blank = OpenTrafficFeedAdapter(urlProvider = { "  " }, nowMillis = { now })
        val result = blank.fetch(emptyList())
        assertTrue(result is TrafficResult.Unavailable)
        assertTrue((result as TrafficResult.Unavailable).reason.contains("No live traffic feed URL"))
    }

    @Test
    fun invalidSegmentsAreSkipped() = runBlocking {
        val json = """{"source":"x","updated_at":${now},"segments":[{"id":"a","road":"A","speed_kph":-1,"free_flow_kph":40,"updated_at":${now}},{"id":"b","road":"B","speed_kph":10,"free_flow_kph":0,"updated_at":${now}}]}"""
        val server = MockWebServer()
        server.enqueue(MockResponse().setBody(json))
        server.start()
        try {
            val adapter = OpenTrafficFeedAdapter(urlProvider = { server.url("/t.json").toString() }, nowMillis = { now })
            assertTrue(adapter.fetch(emptyList()) is TrafficResult.Unavailable)
        } finally {
            server.shutdown()
        }
    }

    @Test
    fun stoppedTrafficIsValidButBadSourceTimestampAndSpeedAreRejected() = runBlocking {
        val server = MockWebServer()
        val valid = feed(now).replace("\"speed_kph\":30", "\"speed_kph\":0")
        server.enqueue(MockResponse().setBody(valid))
        server.enqueue(MockResponse().setBody(valid.replace("open-data-demo", "")))
        server.enqueue(MockResponse().setBody(valid.replace("\"speed_kph\":0", "\"speed_kph\":999")))
        server.enqueue(MockResponse().setBody(valid.replace("\"updated_at\":$now}]}", "\"updated_at\":\"bad\"}]}")))
        server.enqueue(MockResponse().setResponseCode(302).addHeader("Location", "/redirected"))
        server.start()
        try {
            val adapter = OpenTrafficFeedAdapter(urlProvider = { server.url("/traffic").toString() }, nowMillis = { now })
            val live = adapter.fetch(emptyList()) as TrafficResult.Live
            assertEquals(0, live.segments.single().speedKph)
            repeat(4) { assertTrue(adapter.fetch(emptyList()) is TrafficResult.Unavailable) }
            assertEquals(5, server.requestCount)
        } finally {
            server.shutdown()
        }
    }

    @Test
    fun parsesIsoAndEpochTimes() {
        assertEquals(now, OpenTrafficFeedAdapter.parseTimeMillis("2027-01-15T08:00:00Z"))
        assertEquals(now, OpenTrafficFeedAdapter.parseTimeMillis(now))
        assertEquals(now, OpenTrafficFeedAdapter.parseTimeMillis(now.toString()))
        assertEquals(null, OpenTrafficFeedAdapter.parseTimeMillis("bad"))
        assertEquals(null, OpenTrafficFeedAdapter.parseTimeMillis(null))
    }
}
