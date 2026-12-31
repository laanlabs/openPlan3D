package com.openplan3d.android

import com.google.gson.GsonBuilder
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import java.util.UUID
import kotlin.math.abs
import kotlin.math.hypot

/** A corner on the floor, in metres, in RoomPlan's ground plane (x right, z away from the AR origin). */
data class PlanPoint(val x: Double, val z: Double)

/**
 * Turns a room outline captured with ARCore into the same prepared RoomPlan JSON the web
 * editor and the iOS app exchange. The web imports it as walls, one room and its section;
 * no editor or other data is duplicated here.
 */
object RoomPlanBuilder {
    const val MIN_WALL_LENGTH = 0.05

    private val gson = GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create()

    /**
     * The corners in capture order, without a repeated closing corner or consecutive taps on the
     * same spot, wound the way the web detects rooms (positive signed area) and centred on the
     * polygon's centroid so the file does not carry the AR session's arbitrary origin.
     */
    fun clean(rawPoints: List<PlanPoint>): List<PlanPoint> {
        val points = mutableListOf<PlanPoint>()
        for (point in rawPoints) {
            if (points.isEmpty() || distance(points.last(), point) >= MIN_WALL_LENGTH) points.add(point)
        }
        while (points.size > 1 && distance(points.first(), points.last()) < MIN_WALL_LENGTH) points.removeAt(points.size - 1)
        if (points.size < 3) return emptyList()
        if (signedArea(points) < 0) points.reverse()
        val cx = points.sumOf { it.x } / points.size
        val cz = points.sumOf { it.z } / points.size
        return points.map { PlanPoint(it.x - cx, it.z - cz) }
    }

    /** Shoelace area of the outline (positive for the winding the web's room detection expects). */
    fun signedArea(points: List<PlanPoint>): Double {
        var sum = 0.0
        for (i in points.indices) {
            val a = points[i]
            val b = points[(i + 1) % points.size]
            sum += a.x * b.z - b.x * a.z
        }
        return sum / 2
    }

    /** Whether no two non-adjacent edges of the closed outline touch or cross. */
    fun isSimple(points: List<PlanPoint>): Boolean {
        val n = points.size
        if (n < 3) return false
        for (i in 0 until n) {
            val a = points[i]
            val b = points[(i + 1) % n]
            for (j in i + 1 until n) {
                // Adjacent edges share a corner: skipping them avoids reporting that corner.
                if (j == i || j == (i + 1) % n || i == (j + 1) % n) continue
                val c = points[j]
                val d = points[(j + 1) % n]
                if (segmentsTouch(a, b, c, d)) return false
            }
        }
        return true
    }

    /**
     * Builds the "OpenPlan3D JSON" handoff for one room.
     *
     * @param roomName display name of the room (the section's displayName)
     * @param rawPoints corners captured in AR, in metres, in any winding
     * @param idProvider identifiers for the walls, in corner order; the app uses random UUIDs
     */
    fun build(
        roomName: String,
        rawPoints: List<PlanPoint>,
        ceilingHeight: Double = 2.5,
        wallThickness: Double = 0.15,
        floorName: String = "Ground Floor",
        notes: String = "Created with OpenPlan3D for Android (ARCore).",
        idProvider: () -> String = { UUID.randomUUID().toString() },
    ): String {
        require(ceilingHeight > 0) { "Ceiling height must be positive." }
        require(wallThickness > 0) { "Wall thickness must be positive." }
        val points = clean(rawPoints)
        require(points.size >= 3) { "A room needs at least 3 corners." }
        require(abs(signedArea(points)) > 0.01) { "The room has no area." }
        require(isSimple(points)) { "The room outline crosses itself." }

        val walls = JsonArray()
        for (i in points.indices) {
            val a = points[i]
            val b = points[(i + 1) % points.size]
            val dx = b.x - a.x
            val dz = b.z - a.z
            val length = hypot(dx, dz)
            val ux = dx / length
            val uz = dz / length
            val midX = (a.x + b.x) / 2
            val midZ = (a.z + b.z) / 2
            val transform = JsonArray().apply {
                // Column-major 4x4: local X along the wall, Y up, Z = X cross Y; translation at 12..14.
                add(ux); add(0.0); add(uz); add(0.0)
                add(0.0); add(1.0); add(0.0); add(0.0)
                add(-uz); add(0.0); add(ux); add(0.0)
                add(midX); add(ceilingHeight / 2); add(midZ); add(1.0)
            }
            walls.add(JsonObject().apply {
                addProperty("identifier", idProvider())
                add("dimensions", JsonArray().apply { add(length); add(ceilingHeight); add(wallThickness) })
                add("transform", transform)
                add("category", JsonObject().apply { add("wall", JsonObject()) })
                addProperty("story", 0)
            })
        }

        val section = JsonObject().apply {
            add("center", JsonArray().apply { add(0.0); add(0.0); add(0.0) })
            addProperty("label", "room")
            addProperty("displayName", roomName)
            addProperty("color", "#aaccdd")
            addProperty("ceilingHeight", ceilingHeight)
            addProperty("story", 0)
        }
        val root = JsonObject().apply {
            addProperty("openplanPrepared", true)
            addProperty("openplanHandoffVersion", 1)
            add("walls", walls)
            add("doors", JsonArray())
            add("windows", JsonArray())
            add("openings", JsonArray())
            add("objects", JsonArray())
            add("sections", JsonArray().apply { add(section) })
            add("stories", JsonArray().apply {
                add(JsonObject().apply {
                    addProperty("index", 0)
                    addProperty("name", floorName)
                })
            })
            add("floors", JsonArray())
            add("defaults", JsonObject().apply {
                addProperty("ceilingHeight", ceilingHeight)
                addProperty("interiorWallThickness", wallThickness)
                addProperty("exteriorWallThickness", wallThickness)
            })
            addProperty("version", 2)
            addProperty("planNotes", notes)
        }
        return gson.toJson(root)
    }

    private fun distance(a: PlanPoint, b: PlanPoint): Double = hypot(a.x - b.x, a.z - b.z)

    private fun cross(a: PlanPoint, b: PlanPoint, c: PlanPoint): Double =
        (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)

    private fun onSegment(a: PlanPoint, b: PlanPoint, p: PlanPoint): Boolean =
        p.x >= minOf(a.x, b.x) - 1e-9 && p.x <= maxOf(a.x, b.x) + 1e-9 &&
            p.z >= minOf(a.z, b.z) - 1e-9 && p.z <= maxOf(a.z, b.z) + 1e-9

    private fun segmentsTouch(a: PlanPoint, b: PlanPoint, c: PlanPoint, d: PlanPoint): Boolean {
        val o1 = cross(a, b, c)
        val o2 = cross(a, b, d)
        val o3 = cross(c, d, a)
        val o4 = cross(c, d, b)
        if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true
        // Collinear or touching cases: an endpoint on the other edge.
        return (abs(o1) < 1e-9 && onSegment(a, b, c)) || (abs(o2) < 1e-9 && onSegment(a, b, d)) ||
            (abs(o3) < 1e-9 && onSegment(c, d, a)) || (abs(o4) < 1e-9 && onSegment(c, d, b))
    }
}
