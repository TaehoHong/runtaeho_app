package com.runtaeho.wear

import org.json.JSONObject
import java.util.Locale

object RunMetricDisplay {
    data class Value(val number: String, val unit: String, val label: String)
    // Screen-off Health Services samples may be batched; never label stale data as live.
    private const val LIVE_MAX_AGE_MS = 30000L
    private const val SPEED_EXPIRES_MS = 5000L
    private const val MAX_SPEED_MPS = 10.0
    fun phoneSummary(data: JSONObject, owner: String?, now: Long): JSONObject? {
        if (owner.isNullOrEmpty() || owner.toLongOrNull()?.let { it > 0 } != true ||
            data.optString("ownerUserId") != owner || data.optString("sessionId").isEmpty()) return null
        val age = now - data.optLong("updatedAtMs")
        if (age !in -5000L..60000L) return null
        val state = data.optString("state")
        if (state !in setOf("running", "paused", "finished")) return null
        val elapsed = nonnegative(data, "elapsedSec") ?: return null
        val distance = nonnegative(data, "distanceMeters") ?: return null
        val at = data.getLong("updatedAtMs")
        val record = JSONObject().put("state", when (state) {
            "running" -> "ACTIVE"
            "paused" -> "PAUSED"
            else -> "finished"
        }).put("ownerUserId", owner).put("sessionId", data.getString("sessionId"))
            .put("distance", distance).put("durationMs", elapsed.toLong() * 1000 + if (state == "running") age.coerceAtLeast(0) else 0)
            .put("checkpointTime", now).put("pausedAtMs", at).put("gpsEnabled", true)
        for (key in listOf("speed", "heartRate", "cadence")) {
            val metric = nonnegative(data, key) ?: continue
            record.put(if (key == "speed") key else key + "Latest", metric)
                .put(key + "SampleEpochMs", at).put(key + "Available", true)
        }
        nonnegative(data, "calories")?.let { record.put("calorie", it) }
        return record
    }

    fun value(metric: String, source: JSONObject?, unit: String, now: Long): Value {
        val record = source?.takeUnless { it.optString("state") == "STARTING" }
        val metersPerUnit = if (unit == "MPH") 1609.344 else 1000.0
        val distanceUnit = if (unit == "MPH") "mi" else "km"
        val paceUnit = "min/$distanceUnit"
        val distance = nonnegative(record, "distance")
        val duration = record?.takeIf { nonnegative(it, "durationMs") != null }?.let {
            ActiveTime.milliseconds(it.getLong("durationMs"), it.optLong("checkpointTime"), now,
                it.optString("state") == "ACTIVE") / 1000
        }
        val speed = live(record, "speed", "speedSampleEpochMs", "speedAvailable", now)
        val label = RunDisplayPreferences.labels[metric] ?: ""
        return when (metric) {
            "distance" -> Value(distance?.let { decimal(it / metersPerUnit, 2) } ?: "--", distanceUnit, label)
            "duration" -> Value(duration?.let(::time) ?: "--", "", label)
            "currentPace" -> Value(speed?.takeIf { it > 0 }?.let { pace(metersPerUnit / it) } ?: "--", paceUnit, label)
            "averagePace" -> Value(if (distance != null && distance > 0 && duration != null && duration > 0)
                pace(duration * metersPerUnit / distance) else "--", paceUnit, label)
            "speed" -> Value(speed?.let { (it * 3600 / metersPerUnit).takeIf { converted -> converted.isFinite() } }?.let { decimal(it, 1) } ?: "--", if (unit == "MPH") "mph" else "km/h", label)
            "heartRate" -> Value(live(record, "heartRateLatest", "heartRateSampleEpochMs", "heartRateAvailable", now)
                ?.takeIf { it > 0 }?.toInt()?.toString() ?: "--", "bpm", label)
            "cadence" -> Value(live(record, "cadenceLatest", "cadenceSampleEpochMs", "cadenceAvailable", now)
                ?.toInt()?.toString() ?: "--", "spm", label)
            "calories" -> Value(nonnegative(record, "calorie")?.toInt()?.toString() ?: "--", "kcal", label)
            else -> Value("--", "", label)
        }
    }
    private fun nonnegative(record: JSONObject?, key: String): Double? {
        if (record == null || !record.has(key) || record.isNull(key)) return null
        return (record.opt(key) as? Number)?.toDouble()?.takeIf { it.isFinite() && it >= 0 }
    }
    fun snapshot(record: JSONObject, now: Long): JSONObject {
        val active = record.optString("state") == "ACTIVE"
        val elapsed = ActiveTime.milliseconds(record.optLong("durationMs"), record.optLong("checkpointTime", now), now, active)
        val message = JSONObject().put("ownerUserId", record.optString("ownerUserId")).put("source", "WEAR_OS")
            .put("sessionId", record.getString("sessionId")).put("startTimestamp", record.getLong("startTimestamp"))
            .put("state", if (active) "running" else "paused").put("distanceMeters", record.optDouble("distance", 0.0))
            .put("elapsedSec", elapsed / 1000)
        if (nonnegative(record, "distance") == null) message.put("distanceMeasured", false)
        RunRecovery.copyTiming(record, message)
        for (key in listOf("speed", "heartRate", "cadence")) {
            val field = if (key == "speed") key else key + "Latest"
            live(record, field, key + "SampleEpochMs", key + "Available", now)?.let { message.put(key, it) }
        }
        nonnegative(record, "calorie")?.let { message.put("calories", it) }
        return message
    }

    fun finishedSnapshot(record: JSONObject, payload: JSONObject, now: Long): JSONObject {
        val result = snapshot(record, now).put("state", "finished")
            .put("distanceMeters", payload.getInt("distance"))
        for (key in listOf("cadence", "heartRate")) if (payload.optInt(key) > 0) result.put(key, payload.getInt(key))
        return result
    }

    private fun live(record: JSONObject?, value: String, timestamp: String, available: String, now: Long): Double? {
        if (record == null || !record.optBoolean(available)) return null
        val reference = when (record.optString("state")) {
            "ACTIVE" -> now
            "PAUSED" -> record.optLong("pausedAtMs")
            else -> return null
        }
        val sampleTime = record.optLong(timestamp, Long.MIN_VALUE / 2)
        if (sampleTime < record.optLong("liveSinceEpochMs", record.optLong("startTimestamp") * 1000)) return null
        val age = reference - sampleTime
        if (age !in 0..LIVE_MAX_AGE_MS) return null
        val reading = nonnegative(record, value) ?: return null
        if (value == "speed" && (age >= SPEED_EXPIRES_MS || reading > MAX_SPEED_MPS)) return null
        return reading
    }
    private fun pace(seconds: Double): String = if (seconds.isFinite() && seconds >= 0 && seconds <= Int.MAX_VALUE)
        time(Math.round(seconds)) else "--"
    private fun decimal(value: Double, places: Int) = String.format(Locale.getDefault(), "%.${places}f", value)
    private fun time(seconds: Long): String = if (seconds >= 3600)
        String.format(Locale.getDefault(), "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
        else String.format(Locale.getDefault(), "%d:%02d", seconds / 60, seconds % 60)
}
