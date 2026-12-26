package app.trackcrow.sms

import android.animation.AnimatorSet
import android.animation.ObjectAnimator
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

/** One step at a time, over and over: what to do, a sketch of the row, and a dot that taps it. */
internal class GuideView(context: Context, config: JSONObject) : FrameLayout(context) {
  private class Step(val text: String, val label: String, val menu: Boolean)

  private val loop = Handler(Looper.getMainLooper())
  private val colors = config.getJSONObject("colors")
  private val steps = config.getJSONArray("steps").let { list ->
    List(list.length()) { list.getJSONObject(it).run { Step(getString("text"), getString("label"), optBoolean("menu")) } }
  }
  private val done = config.getString("done")
  private val back = config.getString("back")
  private var index = 0

  private val count = text("Medium_500", 11f, "muted")
  private val what = text("Bold_700", 16f, "ink").apply {
    maxLines = 2
    gravity = Gravity.CENTER_VERTICAL
    setAutoSizeTextTypeUniformWithConfiguration(11, 16, 1, TypedValue.COMPLEX_UNIT_SP)
  }
  private val label = text("SemiBold_600", 13f, "ink").apply { maxLines = 1 }
  private val target = FrameLayout(context).apply {
    background = box(color("card"), color("ring"), 2)
    setPadding(dp(8), dp(5), dp(8), dp(5))
  }
  private val row = FrameLayout(context).apply { background = box(color("card"), color("line"), 1) }
  private val dot = View(context).apply {
    background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color("dot")) }
    alpha = 0f
  }
  private val body = LinearLayout(context).apply {
    orientation = LinearLayout.VERTICAL
    setPadding(dp(12), dp(8), dp(12), dp(10))
    addView(count, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
    addView(what, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
    addView(row, LinearLayout.LayoutParams(MATCH_PARENT, dp(40)))
  }

  init {
    setBackgroundColor(color("paper"))
    addView(body, LayoutParams(MATCH_PARENT, MATCH_PARENT))
    addView(dot, LayoutParams(dp(24), dp(24)))
    show()
  }

  override fun onDetachedFromWindow() {
    loop.removeCallbacksAndMessages(null)
    super.onDetachedFromWindow()
  }

  private fun show() {
    val step = steps[index]
    count.text = if (steps.size > 1) "${index + 1} of ${steps.size}" else ""
    what.text = step.text
    // "Choose this" points at a drawing, so TalkBack also gets the name in it.
    contentDescription = if (step.text.contains(step.label)) step.text else "${step.text}: ${step.label}"
    row.removeAllViews()
    target.removeAllViews()
    label.text = step.label
    if (step.menu) {
      row.addView(label, LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER_VERTICAL).apply { marginStart = dp(10) })
      target.addView(text("Bold_700", 15f, "ink").apply { text = "⋮" }, LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))
      row.addView(target, LayoutParams(dp(30), dp(32), Gravity.END or Gravity.CENTER_VERTICAL).apply { marginEnd = dp(4) })
    } else {
      target.addView(label, LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER_VERTICAL))
      row.addView(target, LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }
    post { tap(step.menu) }
    if (steps.size > 1) loop.postDelayed({ index = (index + 1) % steps.size; show() }, STEP_MS)
    else loop.postDelayed({ show() }, STEP_MS)
  }

  /** Android's own animation settings apply, so with animations off the dot just rests on the target. */
  private fun tap(menu: Boolean) {
    val x = (if (menu) row.right - dp(19) else row.left + dp(90)).toFloat() - dot.width / 2
    val y = (row.top + row.bottom) / 2f - dot.height / 2
    dot.scaleX = 1f
    dot.scaleY = 1f
    fun animate(property: String, time: Long, delay: Long, vararg values: Float) =
      ObjectAnimator.ofFloat(dot, property, *values).setDuration(time).apply { startDelay = delay }
    AnimatorSet().apply {
      playTogether(
        animate("translationX", 600, 300, width / 2f, x),
        animate("translationY", 600, 300, height.toFloat(), y),
        animate("alpha", 300, 300, 0f, 0.85f),
        animate("scaleX", 320, 1000, 1f, 0.65f, 1f),
        animate("scaleY", 320, 1000, 1f, 0.65f, 1f),
      )
      start()
    }
  }

  /** The way back shows up only if the app hasn't returned by itself. */
  fun finished() {
    loop.removeCallbacksAndMessages(null)
    removeAllViews()
    contentDescription = done
    addView(LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      addView(text("Bold_700", 22f, "onDone").apply {
        text = "✓"
        gravity = Gravity.CENTER
        background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color("done")) }
      }, LinearLayout.LayoutParams(dp(44), dp(44)))
      addView(text("Bold_700", 15f, "ink").apply { text = done; gravity = Gravity.CENTER; setPadding(dp(8), dp(8), dp(8), 0) })
      addView(text("Medium_500", 13f, "muted").apply {
        gravity = Gravity.CENTER
        setPadding(dp(8), dp(2), dp(8), 0)
        loop.postDelayed({ text = back }, RETURN_MS)
      })
    }, LayoutParams(MATCH_PARENT, MATCH_PARENT))
  }

  private fun text(weight: String, size: Float, ink: String) = TextView(context).apply {
    val (name, number) = weight.split("_")
    typeface = runCatching { Typeface.createFromAsset(context.assets, "fonts/BricolageGrotesque_$number$name.ttf") }
      .getOrDefault(Typeface.DEFAULT_BOLD)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
    setTextColor(color(ink))
    includeFontPadding = false
  }

  private fun box(fill: Int, line: Int, width: Int) = GradientDrawable().apply {
    setColor(fill)
    setStroke(dp(width), line)
    cornerRadius = dp(8).toFloat()
  }

  private fun color(name: String) = Color.parseColor(colors.getString(name))
  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

  private companion object {
    const val STEP_MS = 2600L
    const val RETURN_MS = 2500L
  }
}
