package com.tgg.maps.map

import android.util.Log
import com.tgg.maps.navigation.GeoPoint
import com.tgg.maps.navigation.Place
import com.tgg.maps.navigation.Route
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.Style
import org.maplibre.android.style.expressions.Expression
import org.maplibre.android.style.layers.CircleLayer
import org.maplibre.android.style.layers.FillExtrusionLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory.circleColor
import org.maplibre.android.style.layers.PropertyFactory.circleRadius
import org.maplibre.android.style.layers.PropertyFactory.circleStrokeColor
import org.maplibre.android.style.layers.PropertyFactory.circleStrokeWidth
import org.maplibre.android.style.layers.PropertyFactory.fillExtrusionBase
import org.maplibre.android.style.layers.PropertyFactory.fillExtrusionColor
import org.maplibre.android.style.layers.PropertyFactory.fillExtrusionHeight
import org.maplibre.android.style.layers.PropertyFactory.fillExtrusionOpacity
import org.maplibre.android.style.layers.PropertyFactory.lineCap
import org.maplibre.android.style.layers.PropertyFactory.lineColor
import org.maplibre.android.style.layers.PropertyFactory.lineJoin
import org.maplibre.android.style.layers.PropertyFactory.lineWidth
import org.maplibre.android.style.layers.PropertyFactory.visibility
import org.maplibre.android.style.sources.GeoJsonSource
import org.maplibre.geojson.Feature
import org.maplibre.geojson.FeatureCollection
import org.maplibre.geojson.LineString
import org.maplibre.geojson.Point

/**
 * Owns every MapLibre style mutation: route line, markers, 3D buildings and camera.
 * All calls happen on the main thread from Compose effects and style callbacks.
 */
class MapController {

    private var map: MapLibreMap? = null
    private var style: Style? = null
    private var styleReady = false
    private var current3D = false
    private var lastRoute: Route? = null

    fun attach(mapLibreMap: MapLibreMap) {
        map = mapLibreMap
    }

    fun onStyleLoaded(loaded: Style) {
        style = loaded
        styleReady = true
        loaded.addSource(GeoJsonSource(ROUTE_SOURCE, emptyCollection()))
        loaded.addSource(GeoJsonSource(USER_SOURCE, emptyCollection()))
        loaded.addSource(GeoJsonSource(DEST_SOURCE, emptyCollection()))
        loaded.addLayer(
            LineLayer(ROUTE_CASING_LAYER, ROUTE_SOURCE).withProperties(
                lineColor("#070708"),
                lineWidth(11f),
                lineCap(Property.LINE_CAP_ROUND),
                lineJoin(Property.LINE_JOIN_ROUND),
            )
        )
        loaded.addLayer(
            LineLayer(ROUTE_LAYER, ROUTE_SOURCE).withProperties(
                lineColor("#FFD75E"),
                lineWidth(6f),
                lineCap(Property.LINE_CAP_ROUND),
                lineJoin(Property.LINE_JOIN_ROUND),
            )
        )
        loaded.addLayer(
            CircleLayer(DEST_LAYER, DEST_SOURCE).withProperties(
                circleColor("#D4AF37"),
                circleRadius(9f),
                circleStrokeColor("#070708"),
                circleStrokeWidth(3f),
            )
        )
        loaded.addLayer(
            CircleLayer(USER_LAYER, USER_SOURCE).withProperties(
                circleColor("#F6F2E8"),
                circleRadius(8f),
                circleStrokeColor("#D4AF37"),
                circleStrokeWidth(4f),
            )
        )
        setup3dBuildings(loaded)
    }

    /**
     * Adds gold-tinted 3D buildings from the OpenStreetMap building layer that
     * the OpenFreeMap vector style already carries. The layer toggles with 3D.
     */
    private fun setup3dBuildings(loaded: Style) {
        val sourceId = BUILDING_SOURCES.firstOrNull { loaded.getSource(it) != null } ?: run {
            Log.w(TAG, "No OpenMapTiles vector source found; 3D buildings stay off.")
            return
        }
        if (loaded.getLayer(BUILDINGS_LAYER) != null) return
        val height = Expression.interpolate(
            Expression.linear(),
            Expression.zoom(),
            Expression.stop(13, 0),
            Expression.stop(16, Expression.get("render_height")),
        )
        val layer = FillExtrusionLayer(BUILDINGS_LAYER, sourceId)
            .withSourceLayer("building")
            .apply { minZoom = 13f }
            .withProperties(
                fillExtrusionColor("#5A4718"),
                fillExtrusionOpacity(0.85f),
                fillExtrusionHeight(height),
                fillExtrusionBase(Expression.get("render_min_height")),
                visibility(if (current3D) Property.VISIBLE else Property.NONE),
            )
        loaded.addLayer(layer)
    }

    fun update3d(enabled: Boolean) {
        current3D = enabled
        val loaded = style ?: return
        if (!styleReady) return
        if (loaded.getLayer(BUILDINGS_LAYER) != null) {
            loaded.getLayerAs<FillExtrusionLayer>(BUILDINGS_LAYER)?.setProperties(
                visibility(if (enabled) Property.VISIBLE else Property.NONE)
            )
        }
    }

    fun updateUser(point: GeoPoint) {
        if (!styleReady) return
        val feature = Feature.fromGeometry(Point.fromLngLat(point.lon, point.lat))
        style?.getSourceAs<GeoJsonSource>(USER_SOURCE)?.setGeoJson(
            FeatureCollection.fromFeatures(listOf(feature))
        )
    }

    fun updateDestination(place: Place?) {
        if (!styleReady) return
        val source = style?.getSourceAs<GeoJsonSource>(DEST_SOURCE) ?: return
        if (place == null) {
            source.setGeoJson(emptyCollection())
        } else {
            val feature = Feature.fromGeometry(Point.fromLngLat(place.point.lon, place.point.lat))
            source.setGeoJson(FeatureCollection.fromFeatures(listOf(feature)))
        }
    }

    fun updateRoute(route: Route?) {
        if (!styleReady) return
        val source = style?.getSourceAs<GeoJsonSource>(ROUTE_SOURCE) ?: return
        if (route == null || route.points.size < 2) {
            source.setGeoJson(emptyCollection())
            lastRoute = route
            return
        }
        val line = LineString.fromLngLats(route.points.map { Point.fromLngLat(it.lon, it.lat) })
        source.setGeoJson(FeatureCollection.fromFeatures(listOf(Feature.fromGeometry(line))))
        if (route != lastRoute) {
            lastRoute = route
            fitRoute(route)
        }
    }

    private fun fitRoute(route: Route) {
        val map = map ?: return
        val minLat = route.points.minOf { it.lat } - 0.01
        val maxLat = route.points.maxOf { it.lat } + 0.01
        val minLon = route.points.minOf { it.lon } - 0.01
        val maxLon = route.points.maxOf { it.lon } + 0.01
        // MapLibre order: latNorth, lonEast, latSouth, lonWest.
        val bounds = LatLngBounds.from(maxLat, maxLon, minLat, minLon)
        map.animateCamera(CameraUpdateFactory.newLatLngBounds(bounds, 110), 700)
    }

    fun navigateCamera(point: GeoPoint, is3D: Boolean, bearing: Double) {
        val map = map ?: return
        val position = CameraPosition.Builder()
            .target(LatLng(point.lat, point.lon))
            .zoom(MapConfig.NAV_ZOOM)
            .tilt(if (is3D) MapConfig.NAV_TILT else 0.0)
            .bearing(bearing)
            .build()
        map.animateCamera(CameraUpdateFactory.newCameraPosition(position), 800)
    }

    fun overviewCamera(point: GeoPoint, is3D: Boolean, zoom: Double = MapConfig.DEFAULT_ZOOM) {
        val map = map ?: return
        val position = CameraPosition.Builder()
            .target(LatLng(point.lat, point.lon))
            .zoom(zoom)
            .tilt(if (is3D) 45.0 else 0.0)
            .bearing(if (is3D) -18.0 else 0.0)
            .build()
        map.animateCamera(CameraUpdateFactory.newCameraPosition(position), 600)
    }

    private fun emptyCollection(): FeatureCollection =
        FeatureCollection.fromFeatures(emptyList<Feature>())

    companion object {
        private const val TAG = "TggMapController"
        const val ROUTE_SOURCE = "tgg-route-source"
        const val ROUTE_CASING_LAYER = "tgg-route-casing"
        const val ROUTE_LAYER = "tgg-route-line"
        const val USER_SOURCE = "tgg-user-source"
        const val USER_LAYER = "tgg-user-dot"
        const val DEST_SOURCE = "tgg-destination-source"
        const val DEST_LAYER = "tgg-destination-pin"
        const val BUILDINGS_LAYER = "tgg-3d-buildings"
        private val BUILDING_SOURCES = listOf("openmaptiles", "openfreemap", "vector")
    }
}
