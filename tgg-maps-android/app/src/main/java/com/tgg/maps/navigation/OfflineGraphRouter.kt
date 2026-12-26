package com.tgg.maps.navigation

import com.tgg.maps.features.TravelProfile
import org.json.JSONObject
import java.io.BufferedReader
import java.io.Reader
import java.util.Locale
import java.util.PriorityQueue
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max

class OfflineRoutingException(message: String) : Exception(message)

data class GraphMeta(
    val region: String,
    val name: String,
    val generated: String,
    val center: GeoPoint,
    val radiusM: Double,
    val source: String,
    val postedSpeedTagsOnly: Boolean = false,
)

data class OfflineRouteOptions(
    val profile: TravelProfile = TravelProfile.DRIVING,
    val avoidTolls: Boolean = false,
    val alternatives: Boolean = true,
    val maxSnapMeters: Double = 900.0,
)

/**
 * True offline road routing over a downloaded OpenStreetMap road graph.
 *
 * The graph files are built from OpenStreetMap data (ODbL) by
 * scripts/build_road_graphs.py and contain real road segments, one-way
 * rules, toll flags, speed limits, lane counts and road names. This router
 * runs A* on the device with no network. It never returns a straight-line
 * fallback: if no road path exists it throws OfflineRoutingException.
 */
class OfflineRoadGraph(
    val meta: GraphMeta,
    val classes: List<String>,
    val names: List<String>,
    private val nodeLat: DoubleArray,
    private val nodeLon: DoubleArray,
    private val edgeFrom: IntArray,
    private val edgeTo: IntArray,
    private val edgeLength: DoubleArray,
    private val edgeSpeedLimit: IntArray,
    private val edgeClass: IntArray,
    private val edgeFlags: IntArray,
    private val edgeLanes: IntArray,
    private val edgeName: IntArray,
    private val edgeRef: IntArray,
    private val headOut: IntArray,
    private val nextOut: IntArray,
    private val headIn: IntArray,
    private val nextIn: IntArray,
) {
    val nodeCount: Int get() = nodeLat.size
    val edgeCount: Int get() = edgeFrom.size

    private data class Traversal(val edge: Int, val fromNode: Int, val toNode: Int)

    fun route(
        from: GeoPoint,
        to: GeoPoint,
        options: OfflineRouteOptions = OfflineRouteOptions(),
    ): Route {
        val startSnap = nearestNode(from, options.maxSnapMeters)
        val endSnap = nearestNode(to, options.maxSnapMeters)
        val primary = findPath(startSnap.first, endSnap.first, to, options, null)
            ?: throw OfflineRoutingException("No road path in ${meta.name} for ${options.profile.label}.")
        val route = buildRoute(
            from, to, startSnap, endSnap, primary, options, sourceTag = "offline-graph"
        )
        if (!options.alternatives || !options.profile.usesCarRoads) return route

        val alternatives = ArrayList<Route>()
        val penalty = HashMap<Int, Double>()
        val seenEdgeSets = ArrayList<Set<Int>>()
        seenEdgeSets.add(primary.map { it.edge }.toSet())
        for (t in primary) penalty[t.edge] = 4.0
        repeat(2) {
            val alt = findPath(startSnap.first, endSnap.first, to, options, penalty) ?: return@repeat
            val altEdges = alt.map { it.edge }.toSet()
            if (seenEdgeSets.any { it == altEdges }) return@repeat
            seenEdgeSets.add(altEdges)
            if (alt.sumOf { edgeLength[it.edge] } > primary.sumOf { edgeLength[it.edge] } * 1.8) return@repeat
            val altRoute = buildRoute(
                from, to, startSnap, endSnap, alt, options.copy(alternatives = false),
                sourceTag = "offline-graph-alt"
            )
            alternatives.add(altRoute.copy(source = "offline-graph"))
            for (t in alt) penalty[t.edge] = (penalty[t.edge] ?: 1.0) * 4.0
        }
        return route.copy(alternatives = alternatives)
    }

    private fun nearestNode(point: GeoPoint, maxMeters: Double): Pair<Int, Double> {
        if (nodeLat.isEmpty()) throw OfflineRoutingException("Road graph ${meta.region} is empty.")
        val lonScale = 111320.0 * cos(Math.toRadians(point.lat))
        var best = -1
        var bestSq = Double.MAX_VALUE
        for (i in nodeLat.indices) {
            val dx = (nodeLon[i] - point.lon) * lonScale
            val dy = (nodeLat[i] - point.lat) * 110540.0
            val d = dx * dx + dy * dy
            if (d < bestSq) {
                bestSq = d
                best = i
            }
        }
        val dist = GeoMath.haversineMeters(point, GeoPoint(nodeLat[best], nodeLon[best]))
        if (dist > maxMeters) {
            throw OfflineRoutingException(
                "No downloaded road graph near start or destination (${dist.toInt()} m to ${meta.name} graph)."
            )
        }
        return best to dist
    }

    private fun profileAllows(edge: Int, profile: TravelProfile, avoidTolls: Boolean): Boolean {
        val f = edgeFlags[edge]
        if (avoidTolls && (f and FLAG_TOLL) != 0) return false
        return when (profile) {
            TravelProfile.DRIVING -> (f and FLAG_CAR) != 0
            TravelProfile.TRUCK -> (f and FLAG_TRUCK) != 0
            TravelProfile.WALKING -> (f and FLAG_FOOT) != 0
            TravelProfile.CYCLING -> (f and FLAG_BIKE) != 0
        }
    }

    private fun speedMps(edge: Int, profile: TravelProfile): Double {
        val kph = when (profile) {
            TravelProfile.WALKING -> 5.0
            TravelProfile.CYCLING -> 15.0
            else -> {
                val limit = edgeSpeedLimit[edge]
                val base = if (limit > 0) limit.toDouble() else classDefaultSpeed(edgeClass[edge])
                if (profile == TravelProfile.TRUCK) max(15.0, base * 0.82) else base
            }
        }
        return max(1.0, kph) / 3.6
    }

    private fun classDefaultSpeed(classIdx: Int): Double {
        val cls = classes.getOrNull(classIdx) ?: return 40.0
        return when (cls) {
            "motorway" -> 105.0
            "trunk" -> 90.0
            "primary" -> 65.0
            "secondary" -> 55.0
            "tertiary" -> 50.0
            "residential" -> 35.0
            "living_street" -> 15.0
            "motorway_link" -> 60.0
            "trunk_link" -> 50.0
            "primary_link" -> 45.0
            "secondary_link" -> 40.0
            "tertiary_link" -> 35.0
            else -> 40.0
        }
    }

    private fun maxProfileSpeedMps(profile: TravelProfile): Double = when (profile) {
        TravelProfile.WALKING -> 1.6
        TravelProfile.CYCLING -> 4.6
        TravelProfile.TRUCK -> 24.0
        TravelProfile.DRIVING -> 30.0
    }

    private fun findPath(
        startNode: Int,
        endNode: Int,
        goal: GeoPoint,
        options: OfflineRouteOptions,
        penalty: Map<Int, Double>?,
    ): List<Traversal>? {
        if (startNode == endNode) return emptyList()
        val n = nodeLat.size
        val gScore = DoubleArray(n) { Double.MAX_VALUE }
        val fScore = DoubleArray(n) { Double.MAX_VALUE }
        val parentNode = IntArray(n) { -1 }
        val parentEdge = IntArray(n) { -1 }
        val closed = BooleanArray(n)
        val heap = PriorityQueue<Int>(Comparator { a, b ->
            val c = fScore[a].compareTo(fScore[b])
            if (c != 0) c else a.compareTo(b)
        })
        val maxSpeed = maxProfileSpeedMps(options.profile)
        fun heuristic(node: Int): Double =
            GeoMath.haversineMeters(GeoPoint(nodeLat[node], nodeLon[node]), goal) / maxSpeed

        gScore[startNode] = 0.0
        fScore[startNode] = heuristic(startNode)
        heap.add(startNode)

        fun relax(u: Int, v: Int, edge: Int) {
            if (closed[v]) return
            val p = penalty?.get(edge) ?: 1.0
            val cost = gScore[u] + edgeLength[edge] / speedMps(edge, options.profile) * p
            if (cost < gScore[v]) {
                gScore[v] = cost
                fScore[v] = cost + heuristic(v)
                parentNode[v] = u
                parentEdge[v] = edge
                heap.add(v)
            }
        }

        while (heap.isNotEmpty()) {
            val u = heap.poll()
            if (closed[u]) continue
            if (u == endNode) break
            closed[u] = true
            var e = headOut[u]
            while (e != -1) {
                if (profileAllows(e, options.profile, options.avoidTolls)) {
                    relax(u, edgeTo[e], e)
                }
                e = nextOut[e]
            }
            if (!options.profile.allowsOneway) {
                // Walking and cycling may use one-way streets in both directions.
                e = headIn[u]
                while (e != -1) {
                    if ((edgeFlags[e] and (FLAG_ONEWAY_FWD or FLAG_ONEWAY_REV)) != 0 &&
                        profileAllows(e, options.profile, options.avoidTolls)
                    ) {
                        relax(u, edgeFrom[e], e)
                    }
                    e = nextIn[e]
                }
            }
        }
        if (parentEdge[endNode] == -1) return null
        val rev = ArrayList<Traversal>()
        var v = endNode
        while (v != startNode) {
            val u = parentNode[v]
            val e = parentEdge[v]
            if (u < 0 || e < 0) return null
            rev.add(Traversal(e, u, v))
            v = u
        }
        rev.reverse()
        return rev
    }

    private fun buildRoute(
        from: GeoPoint,
        to: GeoPoint,
        startSnap: Pair<Int, Double>,
        endSnap: Pair<Int, Double>,
        path: List<Traversal>,
        options: OfflineRouteOptions,
        sourceTag: String,
    ): Route {
        val points = ArrayList<GeoPoint>()
        points.add(from)
        if (path.isEmpty()) {
            points.add(to)
        } else {
            for (t in path) {
                val pt = GeoPoint(nodeLat[t.toNode], nodeLon[t.toNode])
                if (GeoMath.haversineMeters(points.last(), pt) > 0.5) points.add(pt)
            }
            if (GeoMath.haversineMeters(points.last(), to) > 0.5) points.add(to)
        }
        if (points.size == 1) points.add(to)

        val snapStartMeters = GeoMath.haversineMeters(from, GeoPoint(nodeLat[startSnap.first], nodeLon[startSnap.first]))
        val snapEndMeters = GeoMath.haversineMeters(to, GeoPoint(nodeLat[endSnap.first], nodeLon[endSnap.first]))
        val connectorSpeed = speedMps(
            path.firstOrNull()?.edge ?: 0,
            options.profile
        ).let { if (path.isEmpty()) maxProfileSpeedMps(options.profile) else it }
        var distance = snapStartMeters + snapEndMeters
        var duration = (snapStartMeters + snapEndMeters) / connectorSpeed

        val steps = ArrayList<RouteStep>()
        var groupStart = 0
        while (groupStart < path.size) {
            var groupEnd = groupStart
            val first = path[groupStart]
            val nameIdx = edgeName[first.edge]
            val classIdx = edgeClass[first.edge]
            while (groupEnd + 1 < path.size &&
                edgeName[path[groupEnd + 1].edge] == nameIdx &&
                edgeClass[path[groupEnd + 1].edge] == classIdx
            ) {
                groupEnd += 1
            }
            var groupLen = 0.0
            var groupTime = 0.0
            for (k in groupStart..groupEnd) {
                val t = path[k]
                groupLen += edgeLength[t.edge]
                groupTime += edgeLength[t.edge] / speedMps(t.edge, options.profile)
            }
            distance += groupLen
            duration += groupTime
            val stepLen = groupLen + if (groupStart == 0) snapStartMeters else 0.0
            val stepTime = groupTime + if (groupStart == 0) snapStartMeters / connectorSpeed else 0.0
            val roadName = names.getOrNull(nameIdx)?.trim().orEmpty()
            val instruction = if (groupStart == 0) {
                if (roadName.isEmpty()) "Start on the road" else "Start on $roadName"
            } else {
                val prev = path[groupStart - 1]
                val prevBearing = bearingOf(prev)
                val nextBearing = bearingOf(first)
                val delta = ((nextBearing - prevBearing + 540.0) % 360.0) - 180.0
                val on = if (roadName.isEmpty()) "the road" else roadName
                when {
                    abs(delta) <= 25.0 -> "Continue straight onto $on"
                    delta > 25.0 && delta < 160.0 -> "Turn right onto $on"
                    delta < -25.0 && delta > -160.0 -> "Turn left onto $on"
                    else -> "Make a U-turn onto $on"
                }
            }
            val lanes = edgeLanes[first.edge].takeIf { it in 1..8 }
            // Legacy graphs mix estimated design speeds with posted limits. Never display those as legal limits.
            val limit = edgeSpeedLimit[first.edge].takeIf { meta.postedSpeedTagsOnly && it in 1..200 }
            steps.add(
                RouteStep(
                    instruction = instruction,
                    maneuver = if (groupStart == 0) "depart" else "turn",
                    distanceMeters = stepLen,
                    durationSeconds = stepTime,
                    location = GeoPoint(nodeLat[first.fromNode], nodeLon[first.fromNode]),
                    roadName = roadName.ifEmpty { null },
                    speedLimitKph = limit,
                    lanes = lanes,
                    laneHint = if (lanes != null && lanes >= 2) "$lanes lanes" else null,
                )
            )
            groupStart = groupEnd + 1
        }
        steps.add(
            RouteStep(
                instruction = "Arrive at your destination",
                maneuver = "arrive",
                distanceMeters = 0.0,
                durationSeconds = 0.0,
                location = to,
            )
        )
        return Route(
            points = points,
            steps = steps,
            distanceMeters = distance,
            durationSeconds = duration,
            source = sourceTag,
            profile = options.profile.id,
            avoidsTolls = options.avoidTolls,
        )
    }

    private fun bearingOf(t: Traversal): Double {
        val a = GeoPoint(nodeLat[t.fromNode], nodeLon[t.fromNode])
        val b = GeoPoint(nodeLat[t.toNode], nodeLon[t.toNode])
        return GeoMath.bearingDegrees(a, b)
    }

    companion object {
        const val FLAG_ONEWAY_FWD = 1
        const val FLAG_ONEWAY_REV = 2
        const val FLAG_TOLL = 4
        const val FLAG_CAR = 8
        const val FLAG_FOOT = 16
        const val FLAG_BIKE = 32
        const val FLAG_TRUCK = 64
        private const val MAGIC = "TGGGRAPH 1"

        fun parse(reader: Reader): OfflineRoadGraph {
            val br = if (reader is BufferedReader) reader else BufferedReader(reader)
            val magic = br.readLine()?.trim() ?: throw OfflineRoutingException("Empty road graph file.")
            if (magic != MAGIC) throw OfflineRoutingException("Unsupported road graph format: $magic")
            val metaJson = JSONObject(br.readLine() ?: throw OfflineRoutingException("Missing road graph header."))
            val centerArr = metaJson.optJSONArray("center")
            val meta = GraphMeta(
                region = metaJson.optString("region"),
                name = metaJson.optString("name", metaJson.optString("region")),
                generated = metaJson.optString("generated"),
                center = if (centerArr != null && centerArr.length() >= 2) {
                    GeoPoint(centerArr.optDouble(0), centerArr.optDouble(1))
                } else {
                    GeoPoint(0.0, 0.0)
                },
                radiusM = metaJson.optDouble("radius_m", 0.0),
                source = metaJson.optString("source", "OpenStreetMap contributors (ODbL)"),
                postedSpeedTagsOnly = metaJson.optString("speed_limit_semantics") == "posted_osm_only",
            )
            val classesArr = metaJson.optJSONArray("classes")
            val classes = ArrayList<String>()
            if (classesArr != null) for (i in 0 until classesArr.length()) classes.add(classesArr.optString(i))
            val namesArr = metaJson.optJSONArray("names")
            val names = ArrayList<String>()
            if (namesArr != null) for (i in 0 until namesArr.length()) names.add(namesArr.optString(i))

            val lats = ArrayList<Double>()
            val lons = ArrayList<Double>()
            val eFrom = ArrayList<Int>()
            val eTo = ArrayList<Int>()
            val eLen = ArrayList<Double>()
            val eSpeed = ArrayList<Int>()
            val eClass = ArrayList<Int>()
            val eFlags = ArrayList<Int>()
            val eLanes = ArrayList<Int>()
            val eName = ArrayList<Int>()
            val eRef = ArrayList<Int>()
            while (true) {
                val line = br.readLine() ?: break
                if (line.isEmpty()) continue
                if (line[0] == 'E' && line.length > 1 && line[1] == ' ') {
                    val p = line.split(' ')
                    if (p.size < 10) continue
                    eFrom.add(p[1].toInt())
                    eTo.add(p[2].toInt())
                    eLen.add(p[3].toDouble())
                    eSpeed.add(p[4].toInt())
                    eClass.add(p[5].toInt())
                    eFlags.add(p[6].toInt())
                    eLanes.add(p[7].toInt())
                    eName.add(p[8].toInt())
                    eRef.add(p[9].toInt())
                } else {
                    val comma = line.indexOf(',')
                    if (comma <= 0) continue
                    lats.add(line.substring(0, comma).toDouble())
                    lons.add(line.substring(comma + 1).toDouble())
                }
            }
            val nodeCount = lats.size
            val edgeCount = eFrom.size
            val from = IntArray(edgeCount)
            val to = IntArray(edgeCount)
            val headOut = IntArray(nodeCount) { -1 }
            val nextOut = IntArray(edgeCount) { -1 }
            val headIn = IntArray(nodeCount) { -1 }
            val nextIn = IntArray(edgeCount) { -1 }
            for (i in 0 until edgeCount) {
                val u = eFrom[i]
                val v = eTo[i]
                if (u !in 0 until nodeCount || v !in 0 until nodeCount) {
                    throw OfflineRoutingException("Road graph edge $i has a bad node index.")
                }
                from[i] = u
                to[i] = v
                nextOut[i] = headOut[u]
                headOut[u] = i
                nextIn[i] = headIn[v]
                headIn[v] = i
            }
            return OfflineRoadGraph(
                meta = meta,
                classes = classes,
                names = names,
                nodeLat = lats.toDoubleArray(),
                nodeLon = lons.toDoubleArray(),
                edgeFrom = from,
                edgeTo = to,
                edgeLength = eLen.toDoubleArray(),
                edgeSpeedLimit = eSpeed.toIntArray(),
                edgeClass = eClass.toIntArray(),
                edgeFlags = eFlags.toIntArray(),
                edgeLanes = eLanes.toIntArray(),
                edgeName = eName.toIntArray(),
                edgeRef = eRef.toIntArray(),
                headOut = headOut,
                nextOut = nextOut,
                headIn = headIn,
                nextIn = nextIn,
            )
        }
    }
}

fun formatSpeedLimit(kph: Int?): String? = kph?.takeIf { it > 0 }?.let {
    String.format(Locale.US, "%d km/h", it)
}
