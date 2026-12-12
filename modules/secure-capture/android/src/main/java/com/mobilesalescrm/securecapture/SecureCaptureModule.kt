package com.mobilesalescrm.securecapture

import android.app.KeyguardManager
import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SecureCaptureModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SecureCapture")

    AsyncFunction("getPendingCaptureSignalAsync") {
      val context = applicationContext() ?: return@AsyncFunction null
      if (context.isDeviceLocked()) return@AsyncFunction null
      PendingCaptureStore.pendingSignal(context)
    }

    AsyncFunction("consumePendingCaptureAsync") { expectedSignal: String ->
      val context = applicationContext() ?: return@AsyncFunction null
      if (context.isDeviceLocked()) return@AsyncFunction null
      PendingCaptureStore.consume(context, expectedSignal)
    }
  }

  private fun applicationContext(): Context? = appContext.reactContext?.applicationContext

  private fun Context.isDeviceLocked(): Boolean {
    val keyguardManager = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    return keyguardManager.isDeviceLocked
  }
}
