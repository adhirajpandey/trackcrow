package app.trackcrow.sms

import android.app.Activity
import android.app.ActivityOptions
import android.app.PictureInPictureParams
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Rational
import java.lang.ref.WeakReference
import org.json.JSONObject

/**
 * A small window that stays over Android's settings and shows what to tap. It uses picture-in-picture,
 * so it needs no access of its own, and Android decides where it sits and lets people move or close it.
 */
class GuideActivity : Activity() {
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var guide: GuideView
  private var permission: String? = null
  private var stopped = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    current = WeakReference(this)
    val config = runCatching { JSONObject(intent.getStringExtra(CONFIG).orEmpty()) }.getOrNull()
    // Nothing to show after Android recreates the window on its own.
    if (config == null || savedInstanceState != null) return end(false)
    permission = config.optString("permission").ifEmpty { null }
    guide = GuideView(this, config)
    setContentView(guide)
    if (!isInPictureInPictureMode && !runCatching { enterPictureInPictureMode(shape()) }.getOrDefault(false)) return end(false)
    handler.postDelayed(watch, WATCH_MS)
  }

  override fun onPictureInPictureModeChanged(small: Boolean, newConfig: Configuration) {
    super.onPictureInPictureModeChanged(small, newConfig)
    when {
      small -> report(true)
      // Opened to full size by the person. Closed, it has already stopped.
      !stopped -> backToApp()
    }
  }

  override fun onResume() {
    super.onResume()
    if (isInPictureInPictureMode) report(true)
  }

  override fun onStart() {
    super.onStart()
    stopped = false
  }

  override fun onStop() {
    super.onStop()
    stopped = true
    end(false)
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    if (current?.get() === this) current = null
    super.onDestroy()
  }

  /** Shows a tick once access is on, then goes back to the app. The app closes this window when it opens. */
  private val watch = object : Runnable {
    override fun run() {
      if (permission?.let { checkSelfPermission(it) } != PackageManager.PERMISSION_GRANTED) {
        handler.postDelayed(this, WATCH_MS)
        return
      }
      guide.finished()
      handler.postDelayed(::openApp, TICK_MS)
    }
  }

  private fun backToApp() {
    openApp()
    end(false)
  }

  /** Android allows this from a small window only while settings is open in the app's own task, see `openAppInfo`. */
  private fun openApp() {
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      runCatching { startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)) }
    }
  }

  private fun end(shown: Boolean) {
    report(shown)
    if (!isFinishing) finishAndRemoveTask()
  }

  companion object {
    private const val CONFIG = "config"
    private const val WATCH_MS = 400L
    private const val TICK_MS = 900L
    private const val OPEN_LIMIT_MS = 1500L
    private var current: WeakReference<GuideActivity>? = null
    private var waiting: ((Boolean) -> Unit)? = null

    private fun shape() = PictureInPictureParams.Builder().setAspectRatio(Rational(8, 5)).build()

    private fun report(shown: Boolean) {
      waiting?.invoke(shown)
      waiting = null
    }

    /** Calls back once the small window is up, or with false when this phone can't show it. */
    fun show(from: Activity, config: String, done: (Boolean) -> Unit) {
      hide()
      if (!from.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return done(false)
      waiting = done
      val intent = Intent(from as Context, GuideActivity::class.java).putExtra(CONFIG, config).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val options = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) ActivityOptions.makeLaunchIntoPip(shape()).toBundle() else null
      if (runCatching { from.startActivity(intent, options) }.isFailure) return report(false)
      Handler(Looper.getMainLooper()).postDelayed({ report(false) }, OPEN_LIMIT_MS)
    }

    fun hide() {
      current?.get()?.let { if (!it.isFinishing) it.finishAndRemoveTask() }
      current = null
    }
  }
}
