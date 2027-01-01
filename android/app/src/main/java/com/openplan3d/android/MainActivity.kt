package com.openplan3d.android

import android.Manifest
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.os.Bundle
import android.util.Log
import android.view.WindowManager
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.google.android.material.button.MaterialButton
import com.google.ar.core.ArCoreApk
import com.google.ar.core.Config
import com.google.ar.core.Frame
import com.google.ar.core.HitResult
import com.google.ar.core.Plane
import com.google.ar.core.Session
import com.google.ar.core.exceptions.UnavailableException
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.abs

/**
 * ARCore room scan MVP: aim at each floor corner, tap "Add corner" for each one, then "Close room".
 * The corners become a prepared RoomPlan JSON that the web editor imports as one editable room.
 * There is no on-device plan editor here; that is the web editor.
 */
class MainActivity : AppCompatActivity() {
    private lateinit var surfaceView: GLSurfaceView
    private lateinit var aimText: TextView
    private lateinit var cornerCount: TextView
    private lateinit var addCorner: MaterialButton
    private lateinit var closeRoom: MaterialButton
    private lateinit var reset: MaterialButton
    private lateinit var reticle: ReticleView
    private lateinit var displayRotationHelper: DisplayRotationHelper

    private var renderer: ArRenderer? = null
    private var session: Session? = null
    private var installRequested = false
    private var arRunning = false
    private var fatalShown = false
    private var aimReady = false
    private var captureInFlight = false
    private val points = mutableListOf<PlanPoint>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }

        displayRotationHelper = DisplayRotationHelper(this)
        surfaceView = findViewById(R.id.ar_surface)
        aimText = findViewById(R.id.aim_text)
        cornerCount = findViewById(R.id.corner_count)
        addCorner = findViewById(R.id.add_corner)
        closeRoom = findViewById(R.id.close_room)
        reset = findViewById(R.id.reset)
        reticle = findViewById(R.id.reticle)

        val arRenderer = ArRenderer(this, displayRotationHelper)
        renderer = arRenderer
        surfaceView.setEGLContextClientVersion(2)
        surfaceView.preserveEGLContextOnPause = true
        surfaceView.setRenderer(arRenderer)
        surfaceView.renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY

        addCorner.setOnClickListener {
            if (!aimReady || captureInFlight) return@setOnClickListener
            captureInFlight = true
            updateControls()
            arRenderer.captureRequested = true
        }
        closeRoom.setOnClickListener { openReview() }
        reset.setOnClickListener {
            if (points.isEmpty()) return@setOnClickListener
            points.clear()
            captureInFlight = false
            updateControls()
        }
        updateControls()
    }

    override fun onResume() {
        super.onResume()
        if (!hasCameraPermission()) {
            requestCameraPermission()
            return
        }
        resumeAr()
    }

    override fun onPause() {
        super.onPause()
        if (arRunning) {
            displayRotationHelper.onPause()
            surfaceView.onPause()
            session?.pause()
            arRunning = false
        }
    }

    override fun onDestroy() {
        session?.close()
        session = null
        renderer?.session = null
        super.onDestroy()
    }

    private fun resumeAr() {
        if (arRunning) return
        try {
            if (session == null) {
                if (ArCoreApk.getInstance().checkAvailability(this).isUnsupported) {
                    showFatal(getString(R.string.ar_unavailable))
                    return
                }
                when (ArCoreApk.getInstance().requestInstall(this, installRequested)) {
                    ArCoreApk.InstallStatus.INSTALL_REQUESTED -> {
                        installRequested = true
                        return
                    }
                    ArCoreApk.InstallStatus.INSTALLED -> Unit
                }
                val newSession = Session(this)
                val config = Config(newSession).apply {
                    planeFindingMode = Config.PlaneFindingMode.HORIZONTAL_AND_VERTICAL
                    focusMode = Config.FocusMode.AUTO
                }
                newSession.configure(config)
                session = newSession
                renderer?.session = newSession
            }
            session?.resume()
            displayRotationHelper.onResume()
            surfaceView.onResume()
            arRunning = true
        } catch (error: UnavailableException) {
            showFatal(getString(R.string.ar_unavailable))
        } catch (error: SecurityException) {
            showFatal(getString(R.string.camera_permission))
        } catch (error: Exception) {
            Log.w("OpenPlan3D", "ARCore session could not start", error)
            showFatal(getString(R.string.ar_unavailable))
        }
    }

    private fun hasCameraPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    private fun requestCameraPermission() {
        if (ActivityCompat.shouldShowRequestPermissionRationale(this, Manifest.permission.CAMERA)) {
            AlertDialog.Builder(this)
                .setMessage(R.string.camera_permission)
                .setPositiveButton(android.R.string.ok) { _, _ ->
                    ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), CAMERA_PERMISSION_REQUEST)
                }
                .setNegativeButton(android.R.string.cancel) { _, _ -> finish() }
                .show()
        } else {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.CAMERA), CAMERA_PERMISSION_REQUEST)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != CAMERA_PERMISSION_REQUEST) return
        if (grantResults.firstOrNull() != PackageManager.PERMISSION_GRANTED) {
            if (!ActivityCompat.shouldShowRequestPermissionRationale(this, Manifest.permission.CAMERA)) {
                showFatal(getString(R.string.camera_permission))
            } else {
                Toast.makeText(this, R.string.camera_permission, Toast.LENGTH_LONG).show()
            }
        }
    }

    fun onAimChanged(ready: Boolean) {
        if (aimReady == ready) return
        aimReady = ready
        aimText.text = getString(if (ready) R.string.surface_ready else R.string.surface_searching)
        reticle.ready = ready
        updateControls()
    }

    fun onCornerCaptured(x: Double, z: Double) {
        captureInFlight = false
        points.add(PlanPoint(x, z))
        updateControls()
    }

    fun onCaptureMissed() {
        captureInFlight = false
        updateControls()
        Toast.makeText(this, R.string.capture_missed, Toast.LENGTH_SHORT).show()
    }

    fun onArError(error: Throwable) {
        showFatal(getString(R.string.ar_unavailable) + ": " + (error.message ?: error.javaClass.simpleName))
    }

    private fun updateControls() {
        cornerCount.text = getString(R.string.corners_count, points.size)
        addCorner.isEnabled = aimReady && !captureInFlight
        closeRoom.isEnabled = points.size >= 3
        reset.isEnabled = points.isNotEmpty()
    }

    private fun openReview() {
        val cleaned = RoomPlanBuilder.clean(points)
        if (cleaned.size < 3) {
            Toast.makeText(this, R.string.need_three, Toast.LENGTH_SHORT).show()
            return
        }
        if (abs(RoomPlanBuilder.signedArea(cleaned)) <= 0.01 || !RoomPlanBuilder.isSimple(cleaned)) {
            Toast.makeText(this, R.string.self_intersect, Toast.LENGTH_LONG).show()
            return
        }
        val xs = DoubleArray(cleaned.size) { cleaned[it].x }
        val zs = DoubleArray(cleaned.size) { cleaned[it].z }
        startActivity(
            Intent(this, ReviewActivity::class.java)
                .putExtra(ReviewActivity.EXTRA_XS, xs)
                .putExtra(ReviewActivity.EXTRA_ZS, zs),
        )
    }

    private fun showFatal(message: String) {
        if (fatalShown || isFinishing) return
        fatalShown = true
        AlertDialog.Builder(this)
            .setMessage(message)
            .setCancelable(false)
            .setPositiveButton(android.R.string.ok) { _, _ -> finish() }
            .show()
    }

    companion object {
        private const val CAMERA_PERMISSION_REQUEST = 42
    }
}

/** Draws the ARCore camera, hit-tests the centre of the screen and reports floor corners to the activity. */
private class ArRenderer(
    private val activity: MainActivity,
    private val displayRotation: DisplayRotationHelper,
) : GLSurfaceView.Renderer {
    var session: Session? = null

    @Volatile
    var captureRequested: Boolean = false

    private val background = ArBackgroundRenderer()
    private var viewportWidth = 0
    private var viewportHeight = 0
    private var lastAim = false

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES20.glClearColor(0f, 0f, 0f, 1f)
        try {
            background.createOnGlThread()
        } catch (error: Throwable) {
            activity.runOnUiThread { activity.onArError(error) }
        }
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        GLES20.glViewport(0, 0, width, height)
        viewportWidth = width
        viewportHeight = height
        displayRotation.onSurfaceChanged(width, height)
    }

    override fun onDrawFrame(gl: GL10?) {
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)
        val session = session ?: return
        displayRotation.updateSessionIfNeeded(session)
        try {
            session.setCameraTextureName(background.textureId)
            val frame = session.update()
            background.draw(frame)
            if (frame.timestamp == 0L) return
            val hit = floorHit(frame)
            val ready = hit != null
            if (ready != lastAim) {
                lastAim = ready
                activity.runOnUiThread { activity.onAimChanged(ready) }
            }
            if (captureRequested) {
                captureRequested = false
                if (hit != null) {
                    val pose = hit.hitPose
                    activity.runOnUiThread { activity.onCornerCaptured(pose.tx().toDouble(), pose.tz().toDouble()) }
                } else {
                    activity.runOnUiThread { activity.onCaptureMissed() }
                }
            }
        } catch (error: Throwable) {
            captureRequested = false
            activity.runOnUiThread { activity.onArError(error) }
        }
    }

    private fun floorHit(frame: Frame): HitResult? {
        if (viewportWidth <= 0 || viewportHeight <= 0) return null
        val hits = frame.hitTest(viewportWidth / 2f, viewportHeight / 2f)
        return hits.firstOrNull { hit ->
            val trackable = hit.trackable
            trackable is Plane && trackable.type == Plane.Type.HORIZONTAL_UPWARD_FACING
        }
    }
}
