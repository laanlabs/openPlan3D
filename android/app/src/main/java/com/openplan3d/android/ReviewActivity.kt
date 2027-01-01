package com.openplan3d.android

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.EditText
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import com.google.android.material.button.MaterialButton
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean

/** Shows the captured outline, lets the user name the room and tune its height/depth, then hands it off. */
class ReviewActivity : AppCompatActivity() {
    private lateinit var preview: PlanPreviewView
    private lateinit var roomName: EditText
    private lateinit var ceilingHeight: EditText
    private lateinit var wallThickness: EditText
    private lateinit var sendWeb: MaterialButton
    private lateinit var saveJson: MaterialButton
    private lateinit var shareJson: MaterialButton
    private lateinit var back: MaterialButton
    private lateinit var status: TextView

    private var points: List<PlanPoint> = emptyList()
    private var pendingSaveJson: String? = null
    private val uploading = AtomicBoolean(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_review)
        preview = findViewById(R.id.plan_preview)
        roomName = findViewById(R.id.room_name)
        ceilingHeight = findViewById(R.id.ceiling_height)
        wallThickness = findViewById(R.id.wall_thickness)
        sendWeb = findViewById(R.id.send_web)
        saveJson = findViewById(R.id.save_json)
        shareJson = findViewById(R.id.share_json)
        back = findViewById(R.id.back)
        status = findViewById(R.id.review_status)

        val xs = intent.getDoubleArrayExtra(EXTRA_XS) ?: doubleArrayOf()
        val zs = intent.getDoubleArrayExtra(EXTRA_ZS) ?: doubleArrayOf()
        points = RoomPlanBuilder.clean(
            xs.indices.take(minOf(xs.size, zs.size)).map { PlanPoint(xs[it], zs[it]) },
        )
        if (points.size < 3) {
            finish()
            return
        }
        preview.setPoints(points)
        roomName.setText(getString(R.string.room_name_default))
        ceilingHeight.setText("2.5")
        wallThickness.setText("0.15")

        sendWeb.setOnClickListener { sendToWeb() }
        saveJson.setOnClickListener { chooseSaveLocation() }
        shareJson.setOnClickListener { shareCurrentJson() }
        back.setOnClickListener { finish() }
    }

    private fun currentJson(): String? {
        val name = roomName.text.toString().trim().ifEmpty { getString(R.string.room_name_default) }
        val height = ceilingHeight.text.toString().replace(',', '.').toDoubleOrNull()
        val thickness = wallThickness.text.toString().replace(',', '.').toDoubleOrNull()
        if (height == null || height < 2.0 || height > 5.0 || thickness == null || thickness < 0.05 || thickness > 0.5) {
            status.setText(R.string.invalid_values)
            return null
        }
        return try {
            RoomPlanBuilder.build(
                roomName = name,
                rawPoints = points,
                ceilingHeight = height,
                wallThickness = thickness,
                floorName = getString(R.string.floor_name),
                notes = getString(R.string.plan_notes),
            )
        } catch (error: IllegalArgumentException) {
            status.setText(if (error.message?.contains("crosses") == true) R.string.self_intersect else R.string.invalid_values)
            null
        }
    }

    private fun sendToWeb() {
        val json = currentJson() ?: return
        if (!uploading.compareAndSet(false, true)) return
        setBusy(true)
        status.setText(R.string.sending)
        val baseUrl = getString(R.string.handoff_base_url)
        Thread {
            try {
                val result = HandoffClient.upload(json, baseUrl)
                runOnUiThread {
                    uploading.set(false)
                    setBusy(false)
                    status.text = getString(R.string.sent, result.code)
                    openEditor(baseUrl, result.code)
                }
            } catch (error: Exception) {
                runOnUiThread {
                    uploading.set(false)
                    setBusy(false)
                    status.text = getString(R.string.send_failed, error.message ?: error.javaClass.simpleName)
                }
            }
        }.start()
    }

    private fun openEditor(baseUrl: String, code: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(HandoffClient.editorUrl(baseUrl, code))))
        } catch (error: Exception) {
            status.text = getString(R.string.open_browser_failed, code)
        }
    }

    private fun safeRoomName(): String =
        roomName.text.toString().trim().ifEmpty { getString(R.string.room_name_default) }
            .replace(Regex("[^\\p{L}\\p{N}._-]+"), "-").trim('-').ifEmpty { "room" }

    private fun chooseSaveLocation() {
        val json = currentJson() ?: return
        pendingSaveJson = json
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/json"
            putExtra(Intent.EXTRA_TITLE, "${safeRoomName()}-openplan3d.json")
        }
        @Suppress("DEPRECATION")
        startActivityForResult(intent, CREATE_JSON_REQUEST)
    }

    private fun shareCurrentJson() {
        val json = currentJson() ?: return
        try {
            val folder = File(cacheDir, "share").apply { mkdirs() }
            val file = File(folder, "${safeRoomName()}-openplan3d.json")
            file.writeText(json)
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
            val send = Intent(Intent.ACTION_SEND).apply {
                type = "application/json"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, "${safeRoomName()} — OpenPlan3D")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(Intent.createChooser(send, getString(R.string.share_json)))
        } catch (error: Exception) {
            status.text = getString(R.string.save_failed, error.message ?: error.javaClass.simpleName)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != CREATE_JSON_REQUEST) return
        val json = pendingSaveJson
        pendingSaveJson = null
        val uri = data?.data ?: return
        if (resultCode != Activity.RESULT_OK || json == null) return
        try {
            val stream = contentResolver.openOutputStream(uri) ?: error("No output stream")
            stream.use { it.write(json.toByteArray(Charsets.UTF_8)) }
            status.setText(R.string.saved)
        } catch (error: Exception) {
            status.text = getString(R.string.save_failed, error.message ?: error.javaClass.simpleName)
        }
    }

    private fun setBusy(busy: Boolean) {
        sendWeb.isEnabled = !busy
        saveJson.isEnabled = !busy
        shareJson.isEnabled = !busy
        back.isEnabled = !busy
    }

    companion object {
        const val EXTRA_XS = "xs"
        const val EXTRA_ZS = "zs"
        private const val CREATE_JSON_REQUEST = 501
    }
}
