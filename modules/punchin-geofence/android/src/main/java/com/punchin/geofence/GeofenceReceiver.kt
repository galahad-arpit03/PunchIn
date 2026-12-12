package com.punchin.geofence

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofenceStatusCodes
import com.google.android.gms.location.GeofencingEvent
import java.util.concurrent.TimeUnit

/** Android calls this when the phone crosses an office circle, even if the app is closed. */
class GeofenceReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val event = GeofencingEvent.fromIntent(intent) ?: return
    val settings = Settings(context)
    if (event.hasError()) {
      if (event.errorCode == GeofenceStatusCodes.GEOFENCE_NOT_AVAILABLE) {
        settings.note("problem", "Location was turned off, so the office isn’t being watched")
      }
      return
    }
    val ids = event.triggeringGeofences?.map { it.requestId } ?: return
    val type = when {
      event.geofenceTransition == Geofence.GEOFENCE_TRANSITION_DWELL && Fences.ARRIVE in ids -> "in"
      event.geofenceTransition == Geofence.GEOFENCE_TRANSITION_EXIT && Fences.LEAVE in ids -> "out"
      else -> return
    }
    val where = event.triggeringLocation ?: return
    // Android reports an arrival only after the 3-minute stay, so the person got there that much earlier.
    val early = if (type == "in") Fences.DWELL_MS.toLong() else 0L
    val mocked = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) where.isMock else @Suppress("DEPRECATION") where.isFromMockProvider

    val work = OneTimeWorkRequestBuilder<PunchWorker>()
      .setInputData(
        workDataOf(
          "type" to type,
          "lat" to where.latitude,
          "lng" to where.longitude,
          "accuracy" to (if (where.hasAccuracy()) where.accuracy.toDouble() else 9999.0),
          "mocked" to mocked,
          // When it happened, by the uptime clock (can't be changed by the user) and by the wall clock.
          "uptimeNanos" to where.elapsedRealtimeNanos - early * 1_000_000,
          "wallMillis" to where.time - early,
          "boot" to settings.bootCount(),
        ),
      )
      .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
      .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
      .build()
    // One queue, in order, so an arrival is never sent after the departure that followed it.
    WorkManager.getInstance(context).enqueueUniqueWork("punchin-punches", ExistingWorkPolicy.APPEND_OR_REPLACE, work)
  }
}
