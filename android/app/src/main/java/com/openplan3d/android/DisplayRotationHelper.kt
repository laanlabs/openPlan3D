package com.openplan3d.android

import android.content.Context
import android.hardware.display.DisplayManager
import android.view.Display
import android.view.Surface
import com.google.ar.core.Session

/** Tells the ARCore session when the viewport or the display rotation changed. */
class DisplayRotationHelper(context: Context) : DisplayManager.DisplayListener {
    private val displayManager = context.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
    private val display: Display? = displayManager.getDisplay(Display.DEFAULT_DISPLAY)
    private var viewportChanged = false
    private var viewportWidth = 0
    private var viewportHeight = 0

    fun onResume() {
        displayManager.registerDisplayListener(this, null)
    }

    fun onPause() {
        displayManager.unregisterDisplayListener(this)
    }

    fun onSurfaceChanged(width: Int, height: Int) {
        viewportWidth = width
        viewportHeight = height
        viewportChanged = true
    }

    fun updateSessionIfNeeded(session: Session) {
        if (!viewportChanged) return
        session.setDisplayGeometry(display?.rotation ?: Surface.ROTATION_0, viewportWidth, viewportHeight)
        viewportChanged = false
    }

    override fun onDisplayChanged(displayId: Int) {
        viewportChanged = true
    }

    override fun onDisplayAdded(displayId: Int) = Unit

    override fun onDisplayRemoved(displayId: Int) = Unit
}
