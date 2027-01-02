package com.runtaeho.wear

import com.runtaeho.watchsync.WatchRecords
import org.json.JSONArray
import org.json.JSONObject

/** One app session may span several Health Services exercises after a reboot. */
internal object RunRecovery {
    fun canControl(record: JSONObject, owner: String?) =
        (owner?.toLongOrNull() ?: 0) > 0 && record.optString("ownerUserId") == owner

    fun requestStop(record: JSONObject, owner: String?, id: String): Boolean {
        if (!canControl(record, owner) || record.optString("sessionId") != id || record.has("endTimestamp")) return false
        record.put("finishRequested", true)
        return true
    }

    fun rejectControl(record: JSONObject) {
        record.remove("finishRequested")
        record.put("requestPending", false)
    }

    /** Return true when a deferred stop can be dispatched to the recovered exercise. */
    fun applyExerciseState(record: JSONObject, state: String): Boolean {
        val recovering = record.optString("state") == "RECOVERING"
        if (recovering && state == "TRANSITION") return false
        record.put("state", state)
        return recovering && record.optBoolean("finishRequested") && (state == "ACTIVE" || state == "PAUSED")
    }

    fun interruptIfOwnerChanged(record: JSONObject, owner: String?): Boolean {
        if (canControl(record, owner) || record.optString("state") == "ENDED") return false
        if (record.optString("state") == "INTERRUPTED") return record.remove("interruptedAtMs") != null
        interrupt(record, owner)
        return true
    }

    fun lastMeasured(record: JSONObject): Long {
        val route = record.getJSONArray("gpsPoints")
        val lastPoint = route.optJSONObject(route.length() - 1)?.optLong("timestampMs") ?: 0L
        return maxOf(lastPoint, record.optLong("lastMeasuredTime", record.getLong("checkpointTime")))
    }

    fun interrupt(record: JSONObject, owner: String?) {
        // Older checkpoints store the last state transition, not the time of the final update.
        val measured = lastMeasured(record)
        if (!canControl(record, owner)) {
            record.remove("interruptedAtMs")
        } else if (record.optString("state") == "ACTIVE" && !record.optBoolean("finishRequested")) {
            record.put("interruptedAtMs", measured)
        }
        val elapsed = ActiveTime.milliseconds(record.getLong("durationMs"), record.getLong("checkpointTime"),
            measured, record.optString("state") == "ACTIVE")
        record.put("durationMs", elapsed).put("checkpointTime", measured).put("lastMeasuredTime", measured)
            .put("state", "INTERRUPTED").put("pausedAtMs", measured).put("requestPending", false)
            .put("speedAvailable", false).put("cadenceAvailable", false).put("heartRateAvailable", false)
        WatchRecords.captureInterval(record, true)
    }

    fun finishInterrupted(record: JSONObject, now: Long) {
        record.put("state", "ENDED").put("endTimestamp", lastMeasured(record) / 1000)
        if (record.has("interruptedAtMs") && now >= record.getLong("interruptedAtMs")) {
            record.put("interruptedFinishMs", now)
        }
    }

    fun copyTiming(record: JSONObject, target: JSONObject) {
        record.optJSONArray("recoveryGaps")?.let { target.put("recoveryGaps", it) }
        if (record.optString("state") in setOf("INTERRUPTED", "ENDED") && record.has("interruptedAtMs")) {
            target.put("interruptedAtMs", record.getLong("interruptedAtMs"))
            if (record.has("interruptedFinishMs")) target.put("interruptedFinishMs", record.getLong("interruptedFinishMs"))
        }
    }

    fun beginContinuation(record: JSONObject, now: Long, uptime: Long) {
        record.put("baseDurationMs", record.getLong("durationMs")).put("baseDistance", record.optDouble("distance", 0.0))
            .put("baseCalorie", record.optInt("calorie")).put("bootEpochMs", now - uptime)
            .put("lastHeartTime", -1L).put("lastCadenceTime", -1L)
            .put("state", "STARTING").put("requestPending", true).put("nativeRoute", true)
    }

    fun updateTotals(record: JSONObject, startMs: Long?, durationMs: Long?, checkpointMs: Long?, measured: Long,
                     active: Boolean, distance: Double?, calories: Double?) {
        if (measured < record.optLong("lastMeasuredTime")) return
        if (startMs != null && !record.has("baseDurationMs")) record.put("startTimestamp", startMs / 1000)
        if (active && record.has("interruptedAtMs") && record.has("baseDurationMs")) {
            // Only a confirmed new exercise closes the gap. A failed start must leave it open.
            val from = record.getLong("interruptedAtMs")
            val until = startMs ?: if (checkpointMs != null && durationMs != null) checkpointMs - durationMs else measured
            if (until > from && until <= measured) {
                val gaps = record.optJSONArray("recoveryGaps") ?: JSONArray()
                gaps.put(JSONObject().put("startMs", from).put("endMs", until))
                record.put("recoveryGaps", gaps)
            }
            record.remove("interruptedAtMs")
        }
        if (checkpointMs != null && durationMs != null) {
            val duration = ActiveTime.milliseconds(durationMs, checkpointMs, measured, active)
            record.put("durationMs", maxOf(record.optLong("durationMs"), record.optLong("baseDurationMs") + duration))
                .put("checkpointTime", if (active) maxOf(checkpointMs, measured) else checkpointMs)
        } else if (active && record.optString("state") in setOf("STARTING", "PAUSED")) {
            // Some devices confirm ACTIVE before supplying a new duration anchor.
            record.put("checkpointTime", measured)
        }
        record.put("lastMeasuredTime", measured)
        if (distance != null && distance.isFinite() && distance >= 0)
            record.put("distance", maxOf(record.optDouble("distance", 0.0), record.optDouble("baseDistance", 0.0) + distance))
        if (calories != null && calories.isFinite() && calories >= 0)
            record.put("calorie", maxOf(record.optInt("calorie"), record.optInt("baseCalorie") + calories.toInt()))
    }
}
