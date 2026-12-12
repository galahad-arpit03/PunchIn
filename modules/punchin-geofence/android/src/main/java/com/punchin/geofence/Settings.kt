package com.punchin.geofence

import android.content.Context
import android.provider.Settings as AndroidSettings

/** What the phone needs to punch on its own, kept on the phone. Nothing here leaves it except in a punch. */
data class Office(
  val name: String,
  val latitude: Double,
  val longitude: Double,
  val punchRadius: Float,
  val exitRadius: Float,
)

data class Config(val supabaseUrl: String, val apiKey: String, val deviceKey: String, val office: Office)

class Settings(context: Context) {
  private val prefs = context.getSharedPreferences("punchin_geofence", Context.MODE_PRIVATE)
  private val resolver = context.contentResolver

  var config: Config?
    get() {
      val url = prefs.getString("url", null) ?: return null
      return Config(
        url,
        prefs.getString("apiKey", "")!!,
        prefs.getString("deviceKey", "")!!,
        Office(
          prefs.getString("officeName", "")!!,
          java.lang.Double.longBitsToDouble(prefs.getLong("lat", 0)),
          java.lang.Double.longBitsToDouble(prefs.getLong("lng", 0)),
          prefs.getFloat("punchRadius", 100f),
          prefs.getFloat("exitRadius", 150f),
        ),
      )
    }
    set(value) {
      val edit = prefs.edit()
      if (value == null) {
        edit.clear()
      } else {
        edit.putString("url", value.supabaseUrl)
          .putString("apiKey", value.apiKey)
          .putString("deviceKey", value.deviceKey)
          .putString("officeName", value.office.name)
          .putLong("lat", java.lang.Double.doubleToRawLongBits(value.office.latitude))
          .putLong("lng", java.lang.Double.doubleToRawLongBits(value.office.longitude))
          .putFloat("punchRadius", value.office.punchRadius)
          .putFloat("exitRadius", value.office.exitRadius)
      }
      edit.apply()
    }

  /** Which office and key the circles were last registered for, and in which boot. */
  fun signature(c: Config) = "${c.deviceKey}|${c.office}"
  var registeredFor: String?
    get() = prefs.getString("registeredFor", null)
    set(value) { prefs.edit().putString("registeredFor", value).putInt("registeredBoot", bootCount()).apply() }
  fun registeredThisBoot() = prefs.getInt("registeredBoot", -2) == bootCount()

  /** Set when the server no longer knows this phone's key, so the app can get a new one. */
  var deviceRejected: Boolean
    get() = prefs.getBoolean("deviceRejected", false)
    set(value) { prefs.edit().putBoolean("deviceRejected", value).apply() }

  /** Shown in the app, so people can see that it's working. */
  fun note(kind: String, text: String) {
    prefs.edit().putString("${kind}Text", text).putLong("${kind}At", System.currentTimeMillis()).apply()
  }

  fun noteText(kind: String) = prefs.getString("${kind}Text", null)
  fun noteAt(kind: String) = prefs.getLong("${kind}At", 0)

  /** Changes on every restart, so we know whether the uptime clock can still be compared. */
  fun bootCount() = AndroidSettings.Global.getInt(resolver, AndroidSettings.Global.BOOT_COUNT, -1)
}
