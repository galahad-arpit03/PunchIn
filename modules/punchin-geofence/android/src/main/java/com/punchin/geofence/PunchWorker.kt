package com.punchin.geofence

import android.content.Context
import android.os.SystemClock
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.text.DateFormat
import java.util.Date

/** Sends one automatic punch to the server. Waits for a connection, and retries if the server can't be reached. */
class PunchWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
  override suspend fun doWork(): Result {
    val settings = Settings(applicationContext)
    val config = settings.config ?: return Result.success() // logged out since: drop it
    val type = inputData.getString("type") ?: return Result.success()

    val sameBoot = inputData.getInt("boot", -2) == settings.bootCount()
    val secondsAgo = if (sameBoot) {
      (SystemClock.elapsedRealtimeNanos() - inputData.getLong("uptimeNanos", 0)) / 1_000_000_000
    } else {
      (System.currentTimeMillis() - inputData.getLong("wallMillis", 0)) / 1000
    }.coerceAtLeast(0)

    val body = JSONObject()
      .put("device_key", config.deviceKey)
      .put("punch_type", type)
      .put("lat", inputData.getDouble("lat", 0.0))
      .put("lng", inputData.getDouble("lng", 0.0))
      .put("accuracy", inputData.getDouble("accuracy", 9999.0))
      .put("mocked", inputData.getBoolean("mocked", false))
      .put("seconds_ago", secondsAgo)

    val (status, reply) = try {
      post("${config.supabaseUrl.trimEnd('/')}/rest/v1/rpc/auto_punch", config.apiKey, body.toString())
    } catch (e: IOException) {
      return retryOrGiveUp(settings, type, time(secondsAgo), "Waiting for internet to send")
    }

    val time = time(secondsAgo)
    return when {
      status in 200..299 -> {
        val outcome = reply.trim('"', ' ', '\n')
        if (outcome == "saved") {
          val text = if (type == "in") "Punched in automatically at $time" else "Punched out automatically at $time"
          settings.note("event", text)
          Notifier.show(applicationContext, text, if (type == "in") "You’ve reached ${config.office.name}." else "You’ve left ${config.office.name}.")
        } else if (outcome == "confirm") {
          settings.note("event", "Punched in automatically at $time. Confirm it on the Today screen")
          Notifier.show(applicationContext, "Confirm you’re at ${config.office.name}", "Punched in at $time. Open PunchIn within 30 minutes to confirm.")
        }
        Result.success()
      }
      // Refusals that can never succeed, whatever status the server used.
      status >= 500 && message(reply) in FINAL -> refused(settings, type, time, message(reply))
      status >= 500 || status == 429 -> retryOrGiveUp(settings, type, time, "Server busy, will retry")
      // The server refused it for good (wrong place, old event, unknown phone). Don't try again.
      else -> refused(settings, type, time, message(reply))
    }
  }

  private fun refused(settings: Settings, type: String, time: String, why: String): Result {
    if (why == "unknown device") settings.deviceRejected = true
    settings.note("event", "Automatic punch-$type at $time wasn’t accepted: $why")
    return Result.failure()
  }

  private companion object {
    val FINAL = setOf("unknown device", "not active")
  }

  private fun time(secondsAgo: Long) =
    DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(System.currentTimeMillis() - secondsAgo * 1000))

  private fun retryOrGiveUp(settings: Settings, type: String, time: String, waiting: String): Result {
    if (runAttemptCount < 40) {
      settings.note("event", "$waiting: punch-$type at $time")
      return Result.retry()
    }
    settings.note("event", "Automatic punch-$type at $time couldn’t be sent")
    return Result.failure()
  }

  private fun message(reply: String) =
    try { JSONObject(reply).optString("message", reply) } catch (_: Exception) { reply.take(120) }

  private fun post(url: String, apiKey: String, json: String): Pair<Int, String> {
    val connection = URL(url).openConnection() as HttpURLConnection
    try {
      connection.requestMethod = "POST"
      connection.connectTimeout = 20_000
      connection.readTimeout = 20_000
      connection.doOutput = true
      connection.setRequestProperty("apikey", apiKey)
      connection.setRequestProperty("Content-Type", "application/json")
      connection.outputStream.use { it.write(json.toByteArray()) }
      val code = connection.responseCode
      val stream = if (code in 200..299) connection.inputStream else connection.errorStream
      return code to (stream?.bufferedReader()?.use { it.readText() } ?: "")
    } finally {
      connection.disconnect()
    }
  }
}
