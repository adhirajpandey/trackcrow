package app.trackcrow.sms

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

object SpikeStore {
  private fun prefs(context: Context) = context.getSharedPreferences("sms-spike", Context.MODE_PRIVATE)

  fun config(context: Context) = mapOf(
    "endpoint" to (prefs(context).getString("endpoint", "") ?: ""),
    "testSender" to (prefs(context).getString("testSender", "") ?: "")
  )

  fun configure(context: Context, endpoint: String, testSender: String) {
    prefs(context).edit().putString("endpoint", endpoint).putString("testSender", testSender).commit()
  }

  @Synchronized
  fun record(context: Context, event: String, metadata: Map<String, Any?>) {
    // Explicit fields prevent an accidental body or token from entering preferences or logcat.
    val row = JSONObject().put("event", event).put("recordedAt", System.currentTimeMillis())
    listOf("eventId", "sender", "receivedAt", "parts", "characters", "multipartMatches", "credentialReadable", "httpStatus")
      .forEach { key -> metadata[key]?.let { row.put(key, it) } }
    val rows = JSONArray(prefs(context).getString("events", "[]"))
    rows.put(row)
    val bounded = JSONArray()
    for (index in maxOf(0, rows.length() - 50) until rows.length()) bounded.put(rows.get(index))
    prefs(context).edit().putString("events", bounded.toString()).commit()
    Log.i("TrackCrowSmsSpike", row.toString())
  }

  fun events(context: Context): String = prefs(context).getString("events", "[]") ?: "[]"
}
