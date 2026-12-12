package com.mobilesalescrm.securecapture

import android.content.Context
import android.net.Uri
import android.system.Os
import java.io.File
import java.io.RandomAccessFile
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.TimeUnit

internal object PendingCaptureStore {
  private const val DIRECTORY_NAME = "secure_capture"
  private const val PENDING_FILE_NAME = "pending.jpg"
  private const val LOCK_FILE_NAME = ".lock"
  private const val HANDOFF_PREFIX = "handoff-"
  private val signalPattern = Regex("^[0-9a-f]{64}-[0-9]+$")
  private val staleHandoffAgeMillis = TimeUnit.DAYS.toMillis(7)

  fun createTemporaryFile(context: Context): File {
    val directory = directory(context)
    cleanupTemporaryFiles(context)
    return File(directory, "capture-${UUID.randomUUID()}.tmp")
  }

  fun publish(context: Context, temporaryFile: File) = withStoreLock(context) {
    require(temporaryFile.parentFile?.canonicalFile == directory(context).canonicalFile)
    require(temporaryFile.name.endsWith(".tmp"))
    Os.rename(temporaryFile.absolutePath, pendingFile(context).absolutePath)
    cleanupStaleHandoffsLocked(context)
  }

  fun pendingSignal(context: Context): String? = withStoreLock(context) {
    pendingFile(context).takeIf(File::isFile)?.captureSignal()
  }

  fun consume(context: Context, expectedSignal: String): String? = withStoreLock(context) {
    if (!signalPattern.matches(expectedSignal)) return@withStoreLock null

    val pending = pendingFile(context)
    if (!pending.isFile || pending.captureSignal() != expectedSignal) return@withStoreLock null

    val handoff = File(directory(context), "$HANDOFF_PREFIX$expectedSignal.jpg")
    Os.rename(pending.absolutePath, handoff.absolutePath)
    Uri.fromFile(handoff).toString()
  }

  fun cleanupTemporaryFiles(context: Context) = withStoreLock(context) {
    directory(context).listFiles()
      ?.filter { it.isFile && it.name.endsWith(".tmp") }
      ?.forEach(File::delete)
  }

  private fun cleanupStaleHandoffsLocked(context: Context) {
    val cutoff = System.currentTimeMillis() - staleHandoffAgeMillis
    directory(context).listFiles()
      ?.filter { it.isFile && it.name.startsWith(HANDOFF_PREFIX) && it.lastModified() < cutoff }
      ?.forEach(File::delete)
  }

  private fun pendingFile(context: Context) = File(directory(context), PENDING_FILE_NAME)

  private fun directory(context: Context) = File(context.filesDir, DIRECTORY_NAME).apply {
    if (!exists() && !mkdirs()) error("Unable to create secure capture directory")
  }

  private fun <T> withStoreLock(context: Context, block: () -> T): T {
    val lockFile = File(directory(context), LOCK_FILE_NAME)
    return RandomAccessFile(lockFile, "rw").use { randomAccessFile ->
      randomAccessFile.channel.use { channel ->
        channel.lock().use { block() }
      }
    }
  }

  private fun File.sha256(): String {
    val digest = MessageDigest.getInstance("SHA-256")
    inputStream().buffered().use { input ->
      val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
      while (true) {
        val count = input.read(buffer)
        if (count < 0) break
        digest.update(buffer, 0, count)
      }
    }
    return digest.digest().joinToString("") { byte -> "%02x".format(byte) }
  }

  private fun File.captureSignal() = "${sha256()}-${Os.stat(absolutePath).st_ino}"
}
