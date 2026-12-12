package app.trackcrow.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import com.facebook.react.HeadlessJsTaskService
import java.util.UUID

class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent)
    if (parts.isEmpty()) return
    val sender = parts.first().originatingAddress ?: return
    val label = SmsSenders.label(sender, SpikeStore.config(context).getValue("testSender")) ?: return
    if (parts.any { it.originatingAddress != sender }) return
    // Android delivers multipart PDUs in segment order within the same broadcast.
    val body = parts.joinToString("") { it.messageBody ?: "" }
    val eventId = UUID.randomUUID().toString()
    val receivedAt = parts.first().timestampMillis
    val metadata = mapOf(
      "eventId" to eventId, "sender" to label, "receivedAt" to receivedAt,
      "parts" to parts.size, "characters" to body.length
    )
    SpikeStore.record(context, "receiver", metadata)
    val service = Intent(context, SmsHeadlessTaskService::class.java)
      .putExtra("eventId", eventId).putExtra("sender", label).putExtra("body", body)
      .putExtra("receivedAt", receivedAt).putExtra("parts", parts.size)
    try {
      // SMS delivery temporarily allows background services. Test this exact path on the phone.
      // startForegroundService would require a notification and change the proposed design.
      context.startService(service)
      HeadlessJsTaskService.acquireWakeLockNow(context)
    } catch (_: RuntimeException) {
      // Never log exceptions carrying intents or message contents.
      SpikeStore.record(context, "service-start-failed", metadata)
    }
  }
}
