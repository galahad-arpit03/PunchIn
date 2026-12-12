package com.punchin.geofence

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings as AndroidSettings
import androidx.work.WorkManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class OfficeRecord : Record {
  @Field val name: String = ""
  @Field val latitude: Double = 0.0
  @Field val longitude: Double = 0.0
  @Field val punchRadius: Double = 100.0
  @Field val exitRadius: Double = 150.0
}

class ConfigRecord : Record {
  @Field val supabaseUrl: String = ""
  @Field val apiKey: String = ""
  @Field val deviceKey: String = ""
  @Field val office: OfficeRecord = OfficeRecord()
}

/** What the app's JavaScript can ask of the Android side. */
class PunchinGeofenceModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PunchinGeofence")

    /** Starts watching the office, or updates it. Returns a problem, or null if all is well. */
    AsyncFunction("start") { input: ConfigRecord ->
      val o = input.office
      val next = Config(
        input.supabaseUrl, input.apiKey, input.deviceKey,
        Office(o.name, o.latitude, o.longitude, o.punchRadius.toFloat(), o.exitRadius.toFloat()),
      )
      val settings = Settings(context)
      if (settings.config?.deviceKey != next.deviceKey) settings.deviceRejected = false
      settings.config = next
      if (Fences.alreadyWatching(context)) return@AsyncFunction null
      // Someone already at the office is punched in only when the office or the phone is new,
      // not when the circles are merely put back, or a manual punch-out would be undone.
      val fresh = settings.registeredFor != settings.signature(next)
      Fences.register(context, fresh)
    }

    AsyncFunction("stop") {
      Fences.unregister(context)
      WorkManager.getInstance(context).cancelUniqueWork("punchin-punches")
      Settings(context).config = null
    }

    Function("status") {
      val settings = Settings(context)
      val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      mapOf(
        "watching" to (settings.config != null),
        "backgroundLocation" to Fences.hasBackgroundLocation(context),
        "batteryUnrestricted" to power.isIgnoringBatteryOptimizations(context.packageName),
        "lastEvent" to settings.noteText("event")?.takeIf { it.isNotEmpty() },
        "lastEventAt" to settings.noteAt("event").toDouble(),
        "problem" to settings.noteText("problem")?.takeIf { it.isNotEmpty() },
        "deviceRejected" to settings.deviceRejected,
      )
    }

    /** Asks Android to stop putting PunchIn to sleep, which can delay or block automatic punches. */
    @SuppressLint("BatteryLife")
    Function("allowBackground") {
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      val ask = Intent(AndroidSettings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))
      try {
        activity.startActivity(ask)
      } catch (_: Exception) {
        activity.startActivity(Intent(AndroidSettings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
      }
    }
  }
}
