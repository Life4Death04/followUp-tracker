package com.mobilesalescrm.securecapture

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.core.SessionConfig
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File

class SecureCaptureActivity : ComponentActivity() {
  private lateinit var previewView: PreviewView
  private lateinit var captureButton: Button
  private lateinit var cancelButton: Button
  private var imageCapture: ImageCapture? = null
  private var temporaryFile: File? = null
  private var captureInProgress = false
  private var closing = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    configureSecureWindow()

    if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
      failAndFinish(R.string.secure_capture_permission_missing)
      return
    }

    setContentView(createContentView())
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() = finishSecureCapture()
    })
    startCamera()
  }

  override fun onDestroy() {
    temporaryFile?.takeIf(File::exists)?.delete()
    temporaryFile = null
    super.onDestroy()
  }

  private fun configureSecureWindow() {
    window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
      )
    }

    WindowCompat.enableEdgeToEdge(window)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      window.attributes.layoutInDisplayCutoutMode =
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      window.attributes.layoutInDisplayCutoutMode =
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
  }

  private fun createContentView(): View {
    val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
    previewView = PreviewView(this).apply {
      implementationMode = PreviewView.ImplementationMode.PERFORMANCE
      scaleType = PreviewView.ScaleType.FILL_CENTER
    }
    root.addView(previewView, FrameLayout.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT,
    ))

    val safeControls = FrameLayout(this)
    root.addView(safeControls, FrameLayout.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT,
    ))

    val title = TextView(this).apply {
      text = getString(R.string.secure_capture_title)
      setTextColor(Color.WHITE)
      textSize = 20f
      gravity = Gravity.CENTER
      setShadowLayer(6f, 0f, 2f, Color.BLACK)
    }
    safeControls.addView(title, FrameLayout.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      dp(56),
      Gravity.TOP,
    ))

    val actions = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      setPadding(dp(16), dp(12), dp(16), dp(12))
      background = roundedBackground(0xB3000000.toInt(), dp(20).toFloat())
    }
    cancelButton = actionButton(R.string.secure_capture_cancel, 0xFF3F4652.toInt()).apply {
      setOnClickListener { finishSecureCapture() }
    }
    captureButton = actionButton(R.string.secure_capture_take_photo, 0xFF176B4D.toInt()).apply {
      isEnabled = false
      setOnClickListener { capturePhoto() }
    }
    actions.addView(cancelButton, LinearLayout.LayoutParams(0, dp(56), 1f).apply {
      marginEnd = dp(12)
    })
    actions.addView(captureButton, LinearLayout.LayoutParams(0, dp(56), 1f))
    safeControls.addView(actions, FrameLayout.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.WRAP_CONTENT,
      Gravity.BOTTOM,
    ).apply {
      leftMargin = dp(16)
      rightMargin = dp(16)
      bottomMargin = dp(16)
    })

    ViewCompat.setOnApplyWindowInsetsListener(safeControls) { view, windowInsets ->
      val insets = windowInsets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
      )
      applySafePadding(view, insets)
      windowInsets
    }
    ViewCompat.requestApplyInsets(safeControls)
    return root
  }

  private fun startCamera() {
    val providerFuture = ProcessCameraProvider.getInstance(this)
    providerFuture.addListener({
      if (closing) return@addListener
      try {
        val cameraProvider = providerFuture.get()
        val preview = Preview.Builder().build().also {
          it.surfaceProvider = previewView.surfaceProvider
        }
        val capture = ImageCapture.Builder()
          .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
          .setTargetRotation(previewView.display.rotation)
          .build()
        val sessionConfig = SessionConfig(useCases = listOf(preview, capture))
        cameraProvider.bindToLifecycle(
          this,
          CameraSelector.DEFAULT_BACK_CAMERA,
          sessionConfig,
        )
        imageCapture = capture
        captureButton.isEnabled = true
      } catch (_: Exception) {
        failAndFinish(R.string.secure_capture_camera_error)
      }
    }, ContextCompat.getMainExecutor(this))
  }

  private fun capturePhoto() {
    val capture = imageCapture ?: return
    if (captureInProgress) return

    captureInProgress = true
    captureButton.isEnabled = false
    cancelButton.isEnabled = false
    val output = try {
      PendingCaptureStore.createTemporaryFile(this).also { temporaryFile = it }
    } catch (_: Exception) {
      failAndFinish(R.string.secure_capture_save_error)
      return
    }
    val options = ImageCapture.OutputFileOptions.Builder(output).build()
    capture.takePicture(
      options,
      ContextCompat.getMainExecutor(this),
      object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
          if (closing) {
            output.delete()
            return
          }
          try {
            PendingCaptureStore.publish(this@SecureCaptureActivity, output)
            temporaryFile = null
            finishSecureCapture()
          } catch (_: Exception) {
            failAndFinish(R.string.secure_capture_save_error)
          }
        }

        override fun onError(exception: ImageCaptureException) {
          if (!closing) failAndFinish(R.string.secure_capture_save_error)
        }
      },
    )
  }

  private fun actionButton(label: Int, color: Int) = Button(this).apply {
    text = getString(label)
    setTextColor(Color.WHITE)
    textSize = 17f
    isAllCaps = false
    background = roundedBackground(color, dp(14).toFloat())
  }

  private fun roundedBackground(color: Int, radius: Float) = GradientDrawable().apply {
    setColor(color)
    cornerRadius = radius
  }

  private fun applySafePadding(view: View, insets: Insets) {
    view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
  }

  private fun failAndFinish(message: Int) {
    Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    finishSecureCapture()
  }

  private fun finishSecureCapture() {
    closing = true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) finishAndRemoveTask() else finish()
  }

  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
}
