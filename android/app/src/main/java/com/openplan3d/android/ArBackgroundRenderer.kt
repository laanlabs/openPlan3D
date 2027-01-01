package com.openplan3d.android

import android.opengl.GLES11Ext
import android.opengl.GLES20
import com.google.ar.core.Coordinates2d
import com.google.ar.core.Frame
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer

/** Draws the ARCore camera image as a full-screen textured quad behind the app's controls. */
class ArBackgroundRenderer {
    private var quadProgram = 0
    private var quadPosition = 0
    private var quadTexCoord = 0
    private var quadTexCoordTransformed: FloatBuffer =
        ByteBuffer.allocateDirect(4 * 2 * Float.SIZE_BYTES).order(ByteOrder.nativeOrder()).asFloatBuffer()
    private val quadVertices: FloatBuffer =
        ByteBuffer.allocateDirect(4 * 3 * Float.SIZE_BYTES).order(ByteOrder.nativeOrder()).asFloatBuffer().apply {
            put(floatArrayOf(-1f, -1f, 0f, -1f, 1f, 0f, 1f, -1f, 0f, 1f, 1f, 0f))
            position(0)
        }

    var textureId = -1
        private set

    fun createOnGlThread() {
        val textures = IntArray(1)
        GLES20.glGenTextures(1, textures, 0)
        textureId = textures[0]
        val target = GLES11Ext.GL_TEXTURE_EXTERNAL_OES
        GLES20.glBindTexture(target, textureId)
        GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(target, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)

        val vertexShader = loadShader(GLES20.GL_VERTEX_SHADER, VERTEX_SHADER)
        val fragmentShader = loadShader(GLES20.GL_FRAGMENT_SHADER, FRAGMENT_SHADER)
        quadProgram = GLES20.glCreateProgram()
        GLES20.glAttachShader(quadProgram, vertexShader)
        GLES20.glAttachShader(quadProgram, fragmentShader)
        GLES20.glLinkProgram(quadProgram)
        val linked = IntArray(1)
        GLES20.glGetProgramiv(quadProgram, GLES20.GL_LINK_STATUS, linked, 0)
        if (linked[0] != GLES20.GL_TRUE) {
            val log = GLES20.glGetProgramInfoLog(quadProgram)
            GLES20.glDeleteProgram(quadProgram)
            quadProgram = 0
            throw RuntimeException("Could not link camera shader: $log")
        }
        quadPosition = GLES20.glGetAttribLocation(quadProgram, "a_Position")
        quadTexCoord = GLES20.glGetAttribLocation(quadProgram, "a_TexCoord")
    }

    fun draw(frame: Frame) {
        if (frame.hasDisplayGeometryChanged()) {
            quadVertices.position(0)
            quadTexCoordTransformed.position(0)
            frame.transformCoordinates2d(
                Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES,
                quadVertices,
                Coordinates2d.TEXTURE_NORMALIZED,
                quadTexCoordTransformed,
            )
        }
        if (frame.timestamp == 0L) return
        GLES20.glDisable(GLES20.GL_DEPTH_TEST)
        GLES20.glDepthMask(false)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, textureId)
        GLES20.glUseProgram(quadProgram)
        quadVertices.position(0)
        GLES20.glVertexAttribPointer(quadPosition, 3, GLES20.GL_FLOAT, false, 0, quadVertices)
        quadTexCoordTransformed.position(0)
        GLES20.glVertexAttribPointer(quadTexCoord, 2, GLES20.GL_FLOAT, false, 0, quadTexCoordTransformed)
        GLES20.glEnableVertexAttribArray(quadPosition)
        GLES20.glEnableVertexAttribArray(quadTexCoord)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        GLES20.glDisableVertexAttribArray(quadPosition)
        GLES20.glDisableVertexAttribArray(quadTexCoord)
        GLES20.glDepthMask(true)
        GLES20.glEnable(GLES20.GL_DEPTH_TEST)
    }

    private fun loadShader(type: Int, source: String): Int {
        val shader = GLES20.glCreateShader(type)
        GLES20.glShaderSource(shader, source)
        GLES20.glCompileShader(shader)
        val compiled = IntArray(1)
        GLES20.glGetShaderiv(shader, GLES20.GL_COMPILE_STATUS, compiled, 0)
        if (compiled[0] == 0) {
            val log = GLES20.glGetShaderInfoLog(shader)
            GLES20.glDeleteShader(shader)
            throw RuntimeException("Could not compile camera shader: $log")
        }
        return shader
    }

    companion object {
        private const val VERTEX_SHADER =
            "attribute vec4 a_Position; attribute vec2 a_TexCoord; varying vec2 v_TexCoord; " +
                "void main() { gl_Position = a_Position; v_TexCoord = a_TexCoord; }"
        private const val FRAGMENT_SHADER =
            "#extension GL_OES_EGL_image_external : require\n" +
                "precision mediump float; varying vec2 v_TexCoord; uniform samplerExternalOES sTexture; " +
                "void main() { gl_FragColor = texture2D(sTexture, v_TexCoord); }"
    }
}
