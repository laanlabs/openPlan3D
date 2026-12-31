package com.openplan3d.android

import com.google.gson.JsonParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class RoomPlanBuilderTest {
    private fun ids(): () -> String {
        var next = 1
        return { "00000000-0000-4000-8000-%012d".format(next++) }
    }

    private fun rectangle() = listOf(PlanPoint(0.0, 0.0), PlanPoint(6.0, 0.0), PlanPoint(6.0, 4.0), PlanPoint(0.0, 4.0))

    private fun generated() = RoomPlanBuilder.build(
        roomName = "QA Room",
        rawPoints = rectangle(),
        ceilingHeight = 2.5,
        wallThickness = 0.15,
        floorName = "Ground Floor",
        notes = "Created with OpenPlan3D for Android (ARCore).",
        idProvider = ids(),
    )

    @Test
    fun buildsOneCentredRoomWithFourClosedWalls() {
        val root = JsonParser.parseString(generated()).asJsonObject
        assertTrue(root.get("openplanPrepared").asBoolean)
        assertEquals(1, root.get("openplanHandoffVersion").asInt)
        assertEquals(2, root.get("version").asInt)

        val walls = root.getAsJsonArray("walls")
        assertEquals(4, walls.size())
        val first = walls[0].asJsonObject
        assertEquals("00000000-0000-4000-8000-000000000001", first.get("identifier").asString)
        assertEquals(listOf(6.0, 2.5, 0.15), first.getAsJsonArray("dimensions").map { it.asDouble })
        val transform = first.getAsJsonArray("transform").map { it.asDouble }
        assertEquals(16, transform.size)
        // The rectangle is centred on its centroid, so the first wall runs (-3,-2) -> (3,-2).
        assertEquals(1.0, transform[0], 1e-9)
        assertEquals(0.0, transform[2], 1e-9)
        assertEquals(0.0, transform[12], 1e-9)
        assertEquals(-2.0, transform[14], 1e-9)
        assertEquals(1.25, transform[13], 1e-9)
        // The fourth wall closes the room back to the first corner.
        val last = walls[3].asJsonObject.getAsJsonArray("transform").map { it.asDouble }
        assertEquals(-3.0, last[12], 1e-9)
        assertEquals(0.0, last[14], 1e-9)
        assertEquals(4.0, walls[1].asJsonObject.getAsJsonArray("dimensions")[0].asDouble, 1e-9)

        val section = root.getAsJsonArray("sections")[0].asJsonObject
        assertEquals("QA Room", section.get("displayName").asString)
        assertEquals("room", section.get("label").asString)
        assertEquals(listOf(0.0, 0.0, 0.0), section.getAsJsonArray("center").map { it.asDouble })
        assertEquals(2.5, section.get("ceilingHeight").asDouble, 1e-9)
        assertEquals("Ground Floor", root.getAsJsonArray("stories")[0].asJsonObject.get("name").asString)
    }

    @Test
    fun closesTheOutlineAndDropsRepeatedTaps() {
        val raw = rectangle() + listOf(PlanPoint(0.0, 0.0), PlanPoint(0.02, 0.0))
        val cleaned = RoomPlanBuilder.clean(raw)
        assertEquals(4, cleaned.size)
        assertTrue(RoomPlanBuilder.signedArea(cleaned) > 0)
        assertTrue(RoomPlanBuilder.isSimple(cleaned))
    }

    @Test
    fun cleaningIsIdempotentSoTheReviewScreenKeepsTheSameShape() {
        val once = RoomPlanBuilder.clean(rectangle())
        assertEquals(once, RoomPlanBuilder.clean(once))
    }

    @Test
    fun clockwiseInputStillHasPositiveArea() {
        val clockwise = rectangle().reversed()
        val cleaned = RoomPlanBuilder.clean(clockwise)
        assertTrue(RoomPlanBuilder.signedArea(cleaned) > 0)
        val json = RoomPlanBuilder.build("QA Room", clockwise, idProvider = ids())
        assertEquals(4, JsonParser.parseString(json).asJsonObject.getAsJsonArray("walls").size())
    }

    @Test
    fun refusesTooFewCornersAndCrossedOutlines() {
        assertThrows(IllegalArgumentException::class.java) {
            RoomPlanBuilder.build("a", listOf(PlanPoint(0.0, 0.0), PlanPoint(1.0, 0.0)), idProvider = ids())
        }
        val bowTie = listOf(PlanPoint(0.0, 0.0), PlanPoint(4.0, 4.0), PlanPoint(4.0, 0.0), PlanPoint(0.0, 4.0))
        assertFalse(RoomPlanBuilder.isSimple(bowTie))
        assertThrows(IllegalArgumentException::class.java) { RoomPlanBuilder.build("a", bowTie, idProvider = ids()) }
    }

    @Test
    fun matchesTheSharedWebContractFixture() {
        val candidates = listOf(
            File("../../tests/fixtures/android-room-handoff.json"),
            File("../tests/fixtures/android-room-handoff.json"),
            File("tests/fixtures/android-room-handoff.json"),
        )
        val fixture = candidates.firstOrNull { it.isFile }
        val expected = generated()
        assertTrue("tests/fixtures/android-room-handoff.json was not found", fixture != null)
        assertEquals(JsonParser.parseString(fixture!!.readText()), JsonParser.parseString(expected))
    }
}
