package com.openplan3d.android

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.util.AttributeSet
import android.view.View

/** The aim point the AR hit-test uses: green when the floor is under it, white while searching. */
class ReticleView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
) : View(context, attrs) {
    private val density = resources.displayMetrics.density
    private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 2f * density
    }
    private val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val tick = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 2f * density
    }

    var ready: Boolean = false
        set(value) {
            if (field == value) return
            field = value
            invalidate()
        }

    override fun onDraw(canvas: Canvas) {
        val cx = width / 2f
        val cy = height / 2f
        val color = if (ready) Color.rgb(16, 185, 129) else Color.WHITE
        ring.color = color
        dot.color = color
        tick.color = color
        val radius = 12f * density
        canvas.drawCircle(cx, cy, radius, ring)
        canvas.drawCircle(cx, cy, 2.5f * density, dot)
        val gap = radius + 4f * density
        val arm = 7f * density
        canvas.drawLine(cx - gap - arm, cy, cx - gap, cy, tick)
        canvas.drawLine(cx + gap, cy, cx + gap + arm, cy, tick)
        canvas.drawLine(cx, cy - gap - arm, cx, cy - gap, tick)
        canvas.drawLine(cx, cy + gap, cx, cy + gap + arm, tick)
    }
}
