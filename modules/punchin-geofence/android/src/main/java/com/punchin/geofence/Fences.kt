package com.punchin.geofence

import android.Manifest
import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofencingRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.tasks.Tasks
import java.util.concurrent.TimeUnit

/**
 * Two circles around the office, matching the app's rules:
 * - ARRIVE: inside the punch-in circle for 3 minutes. Walking past doesn't count.
 * - LEAVE: out of the bigger punch-out circle. The gap between them stops GPS drift
 *   at the edge from punching people in and out.
 */
object Fences {
  const val ARRIVE = "arrive"
  const val LEAVE = "leave"
  const val DWELL_MS = 3 * 60 * 1000
  private const val CHECK_AGAIN = "punchin-check-fences"

  fun hasBackgroundLocation(context: Context): Boolean {
    val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    val background = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED
    return fine && background
  }

  private fun pendingIntent(context: Context): PendingIntent {
    val intent = Intent(context, GeofenceReceiver::class.java)
    // Geofencing fills in the event, so the intent must be mutable.
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
    return PendingIntent.getBroadcast(context, 0, intent, flags)
  }

  /**
   * `fresh` is true only when automatic punching is first set up or the office changes. Only
   * then does someone already inside get punched in. Re-adding the circles after a restart
   * must not, or a manual punch-out at the office would be undone.
   * Blocks until Google Play services answers, so call it off the main thread.
   */
  @SuppressLint("MissingPermission")
  fun register(context: Context, fresh: Boolean): String? {
    val settings = Settings(context)
    val config = settings.config ?: return "Not set up"
    if (!hasBackgroundLocation(context)) return "Location isn’t allowed all the time"
    val o = config.office
    val arrive = Geofence.Builder()
      .setRequestId(ARRIVE)
      .setCircularRegion(o.latitude, o.longitude, o.punchRadius)
      .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_DWELL)
      .setLoiteringDelay(DWELL_MS)
      .setNotificationResponsiveness(60_000)
      .setExpirationDuration(Geofence.NEVER_EXPIRE)
      .build()
    val leave = Geofence.Builder()
      .setRequestId(LEAVE)
      .setCircularRegion(o.latitude, o.longitude, o.exitRadius)
      .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_EXIT)
      .setNotificationResponsiveness(60_000)
      .setExpirationDuration(Geofence.NEVER_EXPIRE)
      .build()
    val request = GeofencingRequest.Builder()
      .setInitialTrigger(if (fresh) GeofencingRequest.INITIAL_TRIGGER_DWELL else 0)
      .addGeofences(listOf(arrive, leave))
      .build()
    val client = LocationServices.getGeofencingClient(context)
    return try {
      Tasks.await(client.removeGeofences(pendingIntent(context)), 20, TimeUnit.SECONDS)
      Tasks.await(client.addGeofences(request, pendingIntent(context)), 20, TimeUnit.SECONDS)
      scheduleChecks(context)
      settings.registeredFor = settings.signature(config)
      settings.note("problem", "")
      null
    } catch (e: Exception) {
      val text = describe(e)
      settings.registeredFor = null
      settings.note("problem", text)
      text
    }
  }

  /**
   * True when the circles are already in place for this office and key. Registering again
   * would restart Android's 3-minute timer for someone who just arrived, so don't.
   */
  fun alreadyWatching(context: Context): Boolean {
    val settings = Settings(context)
    val config = settings.config ?: return false
    return settings.registeredFor == settings.signature(config) && settings.registeredThisBoot() &&
      settings.noteText("problem").isNullOrEmpty() && hasBackgroundLocation(context)
  }

  fun unregister(context: Context) {
    try {
      Tasks.await(LocationServices.getGeofencingClient(context).removeGeofences(pendingIntent(context)), 20, TimeUnit.SECONDS)
    } catch (_: Exception) {
      // Nothing registered, or Play services unavailable. Either way there's nothing to remove.
    }
    WorkManager.getInstance(context).cancelUniqueWork(CHECK_AGAIN)
  }

  /** Android drops the circles when location is switched off, so put them back now and then. */
  private fun scheduleChecks(context: Context) {
    val work = PeriodicWorkRequestBuilder<CheckFencesWorker>(6, TimeUnit.HOURS).build()
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(CHECK_AGAIN, ExistingPeriodicWorkPolicy.KEEP, work)
  }

  private fun describe(e: Exception): String {
    val message = (e.cause ?: e).message ?: ""
    return when {
      // GeofenceStatusCodes.GEOFENCE_NOT_AVAILABLE
      message.contains("1000") -> "Location is off, or Google location accuracy is off"
      message.contains("1004") || message.contains("1005") -> "Location isn’t allowed all the time"
      else -> "Couldn’t watch the office: $message"
    }
  }
}
