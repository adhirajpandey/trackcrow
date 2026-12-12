package app.trackcrow.sms

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TrackCrowSmsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TrackCrowSmsSpike")
    AsyncFunction("configure") { endpoint: String, testSender: String ->
      SpikeStore.configure(requireNotNull(appContext.reactContext), endpoint, testSender)
    }
    AsyncFunction("getConfig") { SpikeStore.config(requireNotNull(appContext.reactContext)) }
    AsyncFunction("getEvents") { SpikeStore.events(requireNotNull(appContext.reactContext)) }
    AsyncFunction("record") { event: String, metadata: Map<String, Any?> ->
      SpikeStore.record(requireNotNull(appContext.reactContext), event, metadata)
    }
  }
}
