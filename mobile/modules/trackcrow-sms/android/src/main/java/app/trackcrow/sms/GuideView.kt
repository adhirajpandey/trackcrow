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

/**
 * What to tap in settings. The window can't tell which page is open, so several steps show at once and a dot
 * taps each in turn.
 */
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

  private val dot = View(context).apply {
    background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color("dot")) }
    alpha = 0f
  }
  private val rows = steps.mapIndexed { place, step -> row(step, if (steps.size > 1) place + 1 else 0) }

  init {
    val title = if (steps.size > 1) config.getString("title") else steps[0].text
    // "Choose this" points at a drawing, so TalkBack also gets the name in it.
    contentDescription = when {
      steps.size > 1 -> "$title. ${steps.joinToString(". ") { it.text }}"
      title.contains(steps[0].label) -> title
      else -> "$title: ${steps[0].label}"
    }
    setBackgroundColor(color("paper"))
    addView(LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(12), dp(8), dp(12), dp(10))
      addView(text("Bold_700", 15f, "ink").apply { text = title; gravity = Gravity.CENTER_VERTICAL; fit(15f) }, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
      rows.forEach { row ->
        val size = if (rows.size > 1) LinearLayout.LayoutParams(MATCH_PARENT, 0, 1.2f) else LinearLayout.LayoutParams(MATCH_PARENT, dp(40))
        addView(row, size.apply { topMargin = dp(4) })
      }
    }, LayoutParams(MATCH_PARENT, MATCH_PARENT))
    addView(dot, LayoutParams(dp(20), dp(20)))
    loop.post(::tap)
  }

  override fun onDetachedFromWindow() {
    loop.removeCallbacksAndMessages(null)
    super.onDetachedFromWindow()
  }

  /** The row as Android draws it, with a ring around the part to tap. */
  private fun row(step: Step, number: Int) = LinearLayout(context).apply {
    gravity = Gravity.CENTER_VERTICAL
    if (number > 0) addView(text("Bold_700", 12f, "muted").apply { text = "$number" }, LinearLayout.LayoutParams(dp(16), WRAP_CONTENT))
    val label = text("SemiBold_600", 13f, "ink").apply {
      text = step.label
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(8), dp(2), dp(8), dp(2))
      fit(13f)
    }
    addView(LinearLayout(context).apply {
      background = if (step.menu) box(color("card"), color("line"), 1) else box(color("card"), color("ring"), 2)
      addView(label, LinearLayout.LayoutParams(0, MATCH_PARENT, 1f))
      if (step.menu)
        addView(text("Bold_700", 14f, "ink").apply {
          text = "⋮"
          gravity = Gravity.CENTER
          background = box(color("card"), color("ring"), 2)
        }, LinearLayout.LayoutParams(dp(28), MATCH_PARENT))
    }, LinearLayout.LayoutParams(0, MATCH_PARENT, 1f))
  }

  /** Android's own animation settings apply, so with animations off the dot just rests on the target. */
  private fun tap() {
    val row = rows[index]
    val body = row.parent as View
    val x = (body.left + row.right - dp(24)).toFloat()
    val y = body.top + (row.top + row.bottom) / 2f - dot.height / 2
    fun animate(property: String, time: Long, delay: Long, vararg values: Float) =
      ObjectAnimator.ofFloat(dot, property, *values).setDuration(time).apply { startDelay = delay }
    AnimatorSet().apply {
      playTogether(
        animate("translationX", 450, 0, if (index == 0) width / 2f else dot.translationX, x),
        animate("translationY", 450, 0, if (index == 0) height.toFloat() else dot.translationY, y),
        animate("alpha", 250, 0, if (index == 0) 0f else dot.alpha, 0.85f),
        animate("scaleX", 320, 550, 1f, 0.65f, 1f),
        animate("scaleY", 320, 550, 1f, 0.65f, 1f),
      )
      start()
    }
    index = (index + 1) % rows.size
    loop.postDelayed(::tap, if (index == 0) REST_MS else STEP_MS)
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

  /** Shrinks with the window, so large text still fits. */
  private fun TextView.fit(size: Float) {
    val most = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, size, resources.displayMetrics).toInt()
    maxLines = 1
    setAutoSizeTextTypeUniformWithConfiguration(dp(10), maxOf(most, dp(11)), 1, TypedValue.COMPLEX_UNIT_PX)
  }

  private fun box(fill: Int, line: Int, width: Int) = GradientDrawable().apply {
    setColor(fill)
    setStroke(dp(width), line)
    cornerRadius = dp(8).toFloat()
  }

  private fun color(name: String) = Color.parseColor(colors.getString(name))
  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

  private companion object {
    const val STEP_MS = 1100L
    const val REST_MS = 2200L
    const val RETURN_MS = 2500L
  }
}
