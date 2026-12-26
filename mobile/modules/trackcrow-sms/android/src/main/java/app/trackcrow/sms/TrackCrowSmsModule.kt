package app.trackcrow.sms

import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.text.format.DateFormat
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.MessageDigest

class TrackCrowSmsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TrackCrowSms")
    Function("setSenderConfig") { json: String ->
      appContext.reactContext?.let { SmsSenders.setConfig(it, json) } ?: false
    }
    // Bind messages to a server and session without storing its token in AsyncStorage.
    Function("sessionFingerprint") { apiUrl: String, token: String ->
      MessageDigest.getInstance("SHA-256").digest("$apiUrl\u0000$token".toByteArray(Charsets.UTF_8))
        .joinToString("") { "%02x".format(it.toInt() and 0xff) }
    }
    Function("is24HourClock") {
      appContext.reactContext?.let(DateFormat::is24HourFormat) ?: true
    }
    Function("installedFromFile") {
      val context = appContext.reactContext
      if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return@Function false
      runCatching { context.packageManager.getInstallSourceInfo(context.packageName).packageSource }.getOrNull() in
        listOf(PackageInstaller.PACKAGE_SOURCE_LOCAL_FILE, PackageInstaller.PACKAGE_SOURCE_DOWNLOADED_FILE)
    }
    Function("alwaysLocationLabel") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) null
      else appContext.reactContext?.packageManager?.backgroundPermissionOptionLabel?.toString()
    }
    /** Opens on top of the app in the same task, so Back and the small guide both return to it. */
    AsyncFunction("openAppInfo") {
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      runCatching {
        activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", activity.packageName, null)))
      }.isSuccess
    }
    AsyncFunction("showGuide") { config: String, promise: Promise ->
      val activity = appContext.currentActivity ?: return@AsyncFunction promise.resolve(false)
      activity.runOnUiThread { GuideActivity.show(activity, config) { promise.resolve(it) } }
    }
    AsyncFunction("hideGuide") { promise: Promise ->
      Handler(Looper.getMainLooper()).post { GuideActivity.hide(); promise.resolve(null) }
    }
    AsyncFunction("lastLocation") { maxAgeMs: Double, timeoutMs: Double, promise: Promise ->
      val context = appContext.reactContext ?: return@AsyncFunction promise.resolve(null)
      PaymentLocation.read(context, maxAgeMs.toLong(), timeoutMs.toLong()) { promise.resolve(it) }
    }
  }
}
