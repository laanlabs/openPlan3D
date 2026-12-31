package com.openplan3d.android

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.util.AttributeSet
import android.view.View
import kotlin.math.min

/** A small top-down view of the captured room for the review screen. */
class PlanPreviewView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {
    private val density = resources.displayMetrics.density
    private val floor = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = Color.rgb(226, 232, 240)
    }
    private val wall = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = Color.rgb(15, 23, 42)
        strokeWidth = 9f * density
        strokeJoin = Paint.Join.ROUND
        strokeCap = Paint.Cap.ROUND
    }
    private val corner = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = Color.rgb(16, 185, 129)
    }
    private val outline = Path()
    private var points: List<PlanPoint> = emptyList()

    fun setPoints(rawPoints: List<PlanPoint>) {
        points = RoomPlanBuilder.clean(rawPoints)
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (points.size < 3) return
        val padding = 18f * density
        val usableWidth = width - 2 * padding
        val usableHeight = height - 2 * padding
        if (usableWidth <= 0 || usableHeight <= 0) return

        val minX = points.minOf { it.x }
        val maxX = points.maxOf { it.x }
        val minZ = points.minOf { it.z }
        val maxZ = points.maxOf { it.z }
        val spanX = (maxX - minX).coerceAtLeast(0.01)
        val spanZ = (maxZ - minZ).coerceAtLeast(0.01)
        val scale = min(usableWidth / spanX.toFloat(), usableHeight / spanZ.toFloat())
        val offsetX = (width - spanX.toFloat() * scale) / 2f
        val offsetY = (height - spanZ.toFloat() * scale) / 2f
        fun screenX(x: Double) = offsetX + ((x - minX) * scale).toFloat()
        fun screenY(z: Double) = offsetY + ((z - minZ) * scale).toFloat()

        outline.reset()
        points.forEachIndexed { index, point ->
            if (index == 0) outline.moveTo(screenX(point.x), screenY(point.z))
            else outline.lineTo(screenX(point.x), screenY(point.z))
        }
        outline.close()
        canvas.drawPath(outline, floor)
        canvas.drawPath(outline, wall)
        for (point in points) canvas.drawCircle(screenX(point.x), screenY(point.z), 4f * density, corner)
    }
}
