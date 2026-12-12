package com.hongtaeho.app.health

import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.changes.DeletionChange
import androidx.health.connect.client.changes.UpsertionChange
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.permission.HealthPermission.Companion.PERMISSION_READ_HEALTH_DATA_HISTORY
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseRouteResult
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.StepsCadenceRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.AggregateGroupByDurationRequest
import androidx.health.connect.client.request.ChangesTokenRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableArray
import com.hongtaeho.app.BuildConfig
import com.hongtaeho.app.HealthConnectPermissionRequester
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.Duration
import kotlin.math.roundToInt

class RNHealthImportBridgeModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun getName(): String = MODULE_NAME

    @ReactMethod
    fun isAvailable(promise: Promise) {
        val available = isHealthConnectAvailable()
        logHealthImport("availability response", mapOf("available" to available))
        promise.resolve(available)
    }

    @ReactMethod
    fun getPermissionStatus(promise: Promise) {
        val client = healthConnectClientOrNull()
        if (client == null) {
            promise.resolve("unavailable")
            return
        }

        scope.launch {
            try {
                val granted = client.permissionController.getGrantedPermissions()
                val required = requiredPermissions()
                val optional = optionalPermissions(includeHistory = true, includeRoute = true)
                logHealthImport(
                    "getGrantedPermissions response",
                    mapOf(
                        "grantedCount" to granted.size,
                        "requiredCount" to required.size,
                        "optionalCount" to optional.size,
                        "optionalGrantedCount" to granted.intersect(optional).size,
                        "status" to toPermissionStatus(granted, required)
                    )
                )
                promise.resolve(
                    toPermissionStatus(
                        granted,
                        required
                    )
                )
            } catch (error: Exception) {
                logHealthImport("getGrantedPermissions failed", errorLog(error))
                promise.reject("health_permission_lookup_failed", "Unable to read Health Connect permissions.", error)
            }
        }
    }

    @ReactMethod
    fun requestPermissions(options: ReadableMap, promise: Promise) {
        if (!isHealthConnectAvailable()) {
            promise.resolve("unavailable")
            return
        }

        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.reject("health_activity_unavailable", "Current activity is unavailable.")
            return
        }

        if (activity !is HealthConnectPermissionRequester) {
            promise.reject("health_activity_unsupported", "Current activity cannot request Health Connect permissions.")
            return
        }

        val permissions = permissionsFor(
            includeHistory = options.booleanOrFalse("includeHistory"),
            includeRoute = options.booleanOrFalse("includeRoute")
        )
        val required = requiredPermissions()
        val optional = optionalPermissions(
            includeHistory = options.booleanOrFalse("includeHistory"),
            includeRoute = options.booleanOrFalse("includeRoute")
        )

        logHealthImport(
            "requestPermissions request",
            mapOf(
                "includeHistory" to options.booleanOrFalse("includeHistory"),
                "includeRoute" to options.booleanOrFalse("includeRoute"),
                "permissionCount" to permissions.size,
                "requiredCount" to required.size,
                "optionalCount" to optional.size
            )
        )

        activity.requestHealthConnectPermissions(
            permissions = permissions,
            onSuccess = { granted ->
                logHealthImport(
                    "requestPermissions response",
                    mapOf(
                        "grantedCount" to granted.size,
                        "requiredCount" to required.size,
                        "optionalCount" to optional.size,
                        "optionalGrantedCount" to granted.intersect(optional).size,
                        "status" to toPermissionStatus(granted, required)
                    )
                )
                promise.resolve(toPermissionStatus(granted, required))
            },
            onError = { error ->
                logHealthImport("requestPermissions failed", errorLog(error))
                promise.reject("health_permission_failed", error.message, error)
            }
        )
    }

    @ReactMethod
    fun readRunningWorkouts(params: ReadableMap, promise: Promise) {
        val client = healthConnectClientOrNull()
        if (client == null) {
            promise.resolve(Arguments.createArray())
            return
        }

        val start = Instant.ofEpochSecond(params.doubleOrDefault("startTimestamp", 0.0).toLong().coerceAtLeast(0))
        val endSeconds = params.doubleOrDefault("endTimestamp", Instant.now().epochSecond.toDouble()).toLong()
        val pageSize = params.intOrDefault("limit", 1000).coerceIn(1, 5000)

        scope.launch {
            try {
                val granted = client.permissionController.getGrantedPermissions()
                val effectiveStart = effectiveReadStart(start, granted)
                val end = Instant.ofEpochSecond(maxOf(endSeconds, effectiveStart.epochSecond))
                val records = readRunningWorkoutRecords(client, effectiveStart, end, pageSize)

                logHealthImport("readRunningWorkouts response", mapOf("recordCount" to records.size()))
                promise.resolve(records)
            } catch (error: Exception) {
                logHealthImport("ReadRecordsRequest failed", errorLog(error))
                promise.reject("health_read_failed", error.message, error)
            }
        }
    }

    @ReactMethod
    fun readRunningWorkoutChanges(params: ReadableMap, promise: Promise) {
        if (!isHealthConnectAvailable()) {
            promise.reject("health_unavailable", "Health Connect is unavailable.")
            return
        }

        scope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(reactContext)
                val pageSize = params.intOrDefault("limit", 1000)
                require(pageSize in 1..5000) { "Health change page limit must be between 1 and 5000." }
                val cursor = if (params.hasKey("cursor") && !params.isNull("cursor")) params.getString("cursor") else null
                if (cursor != null && cursor.isBlank()) {
                    promise.resolve(changePage(Arguments.createArray(), Arguments.createArray(), null, false, true))
                    return@launch
                }

                if (cursor == null) {
                    // Reserve a token before reading so changes during the snapshot are replayed.
                    val nextCursor = client.getChangesToken(
                        ChangesTokenRequest(recordTypes = setOf(ExerciseSessionRecord::class))
                    )
                    check(nextCursor.isNotBlank()) { "Health Connect did not return a changes token." }
                    val granted = client.permissionController.getGrantedPermissions()
                    val start = effectiveReadStart(Instant.EPOCH, granted)
                    val records = readRunningWorkoutRecords(
                        client, start, Instant.now(), pageSize,
                        excludeOwnApp = true, requireRouteReadSuccess = true
                    )
                    promise.resolve(changePage(records, Arguments.createArray(), nextCursor, true, false))
                    return@launch
                }

                val response = client.getChanges(cursor)
                if (response.changesTokenExpired) {
                    promise.resolve(changePage(Arguments.createArray(), Arguments.createArray(), null, false, true))
                    return@launch
                }
                check(response.nextChangesToken.isNotBlank()) { "Health Connect did not return a changes token." }
                val records = Arguments.createArray()
                val deletedRecordIds = Arguments.createArray()
                for ((index, change) in response.changes.withIndex()) {
                    when (change) {
                        is UpsertionChange -> {
                            val session = change.record as? ExerciseSessionRecord ?: continue
                            if (session.exerciseType == ExerciseSessionRecord.EXERCISE_TYPE_RUNNING &&
                                session.metadata.dataOrigin.packageName != reactContext.packageName) {
                                records.pushMap(mapSession(client, session, 0, index, requireRouteReadSuccess = true))
                            }
                        }
                        // Health Connect exposes no source package for deletions. Keep its raw ID.
                        is DeletionChange -> deletedRecordIds.pushString(change.recordId)
                    }
                }
                promise.resolve(changePage(records, deletedRecordIds, response.nextChangesToken, response.hasMore, false))
            } catch (error: Exception) {
                logHealthImport("readRunningWorkoutChanges failed", errorLog(error))
                promise.reject("health_read_failed", "Health workout changes could not be read.", error)
            }
        }
    }

    private fun changePage(
        workouts: WritableArray,
        deletedRecordIds: WritableArray,
        nextCursor: String?,
        hasMore: Boolean,
        resetRequired: Boolean
    ) = Arguments.createMap().apply {
        putArray("workouts", workouts)
        putArray("deletedRecordIds", deletedRecordIds)
        putString("nextCursor", nextCursor)
        putBoolean("hasMore", hasMore)
        putBoolean("resetRequired", resetRequired)
    }

    private suspend fun readRunningWorkoutRecords(
        client: HealthConnectClient,
        effectiveStart: Instant,
        end: Instant,
        pageSize: Int,
        excludeOwnApp: Boolean = false,
        requireRouteReadSuccess: Boolean = false
    ): WritableArray {
        val records = Arguments.createArray()
        var pageToken: String? = null
        var pageIndex = 0

        logHealthImport(
            "ReadRecordsRequest request",
            mapOf(
                "recordType" to "ExerciseSessionRecord",
                "ascendingOrder" to true,
                "pageSize" to pageSize
            )
        )

        do {
            val response = client.readRecords(
                ReadRecordsRequest(
                    recordType = ExerciseSessionRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(effectiveStart, end),
                    ascendingOrder = true,
                    pageSize = pageSize,
                    pageToken = pageToken
                )
            )
            val runningSessions = response.records.filter {
                it.exerciseType == ExerciseSessionRecord.EXERCISE_TYPE_RUNNING &&
                    (!excludeOwnApp || it.metadata.dataOrigin.packageName != reactContext.packageName)
            }
            logHealthImport(
                "ReadRecordsResponse response",
                mapOf(
                    "pageIndex" to pageIndex,
                    "recordCount" to response.records.size,
                    "runningRecordCount" to runningSessions.size,
                    "hasNextPage" to !response.pageToken.isNullOrBlank()
                )
            )

            for ((sessionIndex, session) in runningSessions.withIndex()) {
                records.pushMap(mapSession(client, session, pageIndex, sessionIndex, requireRouteReadSuccess))
            }
            pageToken = response.pageToken
            pageIndex += 1
        } while (!pageToken.isNullOrBlank())

        return records
    }

    @ReactMethod
    fun openHealthSettings(promise: Promise) {
        try {
            val intent = Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(null)
        } catch (error: Exception) {
            promise.reject("health_settings_failed", error.message, error)
        }
    }

    private suspend fun mapSession(
        client: HealthConnectClient,
        session: ExerciseSessionRecord,
        pageIndex: Int,
        sessionIndex: Int,
        requireRouteReadSuccess: Boolean = false
    ) = Arguments.createMap().apply {
        logHealthImport(
            "ExerciseSessionRecord response item",
            mapOf(
                "pageIndex" to pageIndex,
                "sessionIndex" to sessionIndex,
                "routeResultType" to routeResultType(session.exerciseRouteResult)
            )
        )
        val distance = readDistance(client, session.startTime, session.endTime)
        val calorie = readCalories(client, session.startTime, session.endTime)
        val heartRate = readHeartRate(client, session.startTime, session.endTime)
        val cadence = readCadence(client, session.startTime, session.endTime)
        val gpsPoints = readExerciseRoute(client, session, pageIndex, sessionIndex)
        check(!requireRouteReadSuccess || gpsPoints.status != "readFailed") { "Health workout route could not be read." }
        val sourcePackageName = session.metadata.dataOrigin.packageName

        putString("sourceRecordId", "health-connect:$sourcePackageName:${session.metadata.id}")
        putString("sourceBundleId", sourcePackageName)
        putString("sourceAppName", try {
            val packageManager = reactContext.packageManager
            val applicationInfo = packageManager.getApplicationInfo(sourcePackageName, 0)
            packageManager.getApplicationLabel(applicationInfo).toString()
        } catch (_: PackageManager.NameNotFoundException) {
            null
        })
        putString("recordingMethod", when (session.metadata.recordingMethod) {
            Metadata.RECORDING_METHOD_MANUAL_ENTRY -> "MANUAL"
            Metadata.RECORDING_METHOD_ACTIVELY_RECORDED,
            Metadata.RECORDING_METHOD_AUTOMATICALLY_RECORDED -> "RECORDED"
            else -> "UNKNOWN"
        })
        putDouble("startTimestamp", session.startTime.epochSecond.toDouble())
        putDouble("endTimestamp", session.endTime.epochSecond.toDouble())
        putDouble("distance", distance)
        putDouble("durationSec", (session.endTime.epochSecond - session.startTime.epochSecond).toDouble())
        putInt("calorie", calorie.roundToInt())
        putInt("cadence", cadence.roundToInt())
        putInt("heartRate", heartRate.roundToInt())
        putArray("gpsPoints", gpsPoints.points)
        val intervals = client.aggregateGroupByDuration(AggregateGroupByDurationRequest(
            metrics = setOf(DistanceRecord.DISTANCE_TOTAL, HeartRateRecord.BPM_AVG, StepsCadenceRecord.RATE_AVG),
            timeRangeFilter = TimeRangeFilter.between(session.startTime, session.endTime),
            dataOriginFilter = setOf(session.metadata.dataOrigin),
            timeRangeSlicer = Duration.ofMinutes(1)
        ))
        val items = Arguments.createArray()
        var totalMeters = 0.0
        var previousRoundedMeters = 0
        var routeIndex = 0
        val byIndex = intervals.associateBy { Duration.between(session.startTime, it.startTime).seconds / 60 }
        var windowStart = session.startTime
        while (windowStart < session.endTime) {
            val windowEnd = minOf(windowStart.plusSeconds(60), session.endTime)
            val interval = byIndex[Duration.between(session.startTime, windowStart).seconds / 60]
            val meters = interval?.result?.get(DistanceRecord.DISTANCE_TOTAL)?.inMeters ?: 0.0
            totalMeters += meters
            val roundedMeters = totalMeters.roundToInt()
            val seconds = windowEnd.epochSecond - windowStart.epochSecond
            if (seconds > 0) {
                items.pushMap(Arguments.createMap().apply {
                    putInt("distance", roundedMeters - previousRoundedMeters)
                    putDouble("durationSec", seconds.toDouble())
                    putInt("heartRate", interval?.result?.get(HeartRateRecord.BPM_AVG)?.toInt() ?: 0)
                    putInt("cadence", interval?.result?.get(StepsCadenceRecord.RATE_AVG)?.roundToInt() ?: 0)
                    putInt("minHeartRate", 0); putInt("maxHeartRate", 0)
                    putInt("orderIndex", items.size())
                    putDouble("startTimestamp", windowStart.epochSecond.toDouble())
                    putDouble("endTimestamp", windowEnd.epochSecond.toDouble())
                    putArray("gpsPoints", Arguments.createArray().apply {
                        while (routeIndex < gpsPoints.points.size()) {
                            val point = gpsPoints.points.getMap(routeIndex) ?: break
                            val timestamp = point.getDouble("timestampMs")
                            if (timestamp >= windowEnd.toEpochMilli() && windowEnd != session.endTime) break
                            pushMap(Arguments.makeNativeMap(point.toHashMap()))
                            routeIndex++
                        }
                    })
                })
                previousRoundedMeters = roundedMeters
            }
            windowStart = windowEnd
        }
        // With no interval distance, preserve the route without pretending the summary is a split.
        if (previousRoundedMeters > 0 && kotlin.math.abs(previousRoundedMeters - distance.roundToInt()) <= 1) putArray("items", items)
        putString("routeStatus", gpsPoints.status)
    }

    private fun mapExerciseRoute(
        routeResult: ExerciseRouteResult,
        pageIndex: Int,
        sessionIndex: Int,
        source: String
    ): RouteReadResult {
        return when (routeResult) {
            is ExerciseRouteResult.Data -> {
                val points = Arguments.createArray()
                val route = routeResult.exerciseRoute.route
                logHealthImport(
                    "ExerciseRouteResult response",
                    mapOf(
                        "pageIndex" to pageIndex,
                        "sessionIndex" to sessionIndex,
                        "source" to source,
                        "type" to "Data",
                        "locationCount" to route.size,
                    )
                )
                route.forEach { location ->
                    points.pushMap(Arguments.createMap().apply {
                        putDouble("latitude", location.latitude)
                        putDouble("longitude", location.longitude)
                        putDouble("timestampMs", location.time.toEpochMilli().toDouble())
                        putDouble("speed", 0.0)
                        putDouble("altitude", location.altitude?.inMeters ?: 0.0)
                        location.horizontalAccuracy?.inMeters?.let { accuracy ->
                            putDouble("accuracy", accuracy)
                        }
                    })
                }
                RouteReadResult(
                    points = points,
                    status = if (route.isEmpty()) "notAvailable" else "available"
                )
            }
            is ExerciseRouteResult.ConsentRequired -> {
                logHealthImport(
                    "ExerciseRouteResult response",
                    mapOf("pageIndex" to pageIndex, "sessionIndex" to sessionIndex, "source" to source, "type" to "ConsentRequired")
                )
                RouteReadResult(
                    points = Arguments.createArray(),
                    status = "permissionRequired"
                )
            }
            is ExerciseRouteResult.NoData -> {
                logHealthImport(
                    "ExerciseRouteResult response",
                    mapOf("pageIndex" to pageIndex, "sessionIndex" to sessionIndex, "source" to source, "type" to "NoData")
                )
                RouteReadResult(
                    points = Arguments.createArray(),
                    status = "notAvailable"
                )
            }
            else -> {
                logHealthImport(
                    "ExerciseRouteResult response",
                    mapOf("pageIndex" to pageIndex, "sessionIndex" to sessionIndex, "source" to source, "type" to routeResultType(routeResult))
                )
                RouteReadResult(
                    points = Arguments.createArray(),
                    status = "readFailed"
                )
            }
        }
    }

    private suspend fun readExerciseRoute(
        client: HealthConnectClient,
        session: ExerciseSessionRecord,
        pageIndex: Int,
        sessionIndex: Int
    ): RouteReadResult = try {
        logHealthImport(
            "ReadRecordRequest route request",
            mapOf(
                "pageIndex" to pageIndex,
                "sessionIndex" to sessionIndex,
                "recordType" to "ExerciseSessionRecord"
            )
        )
        val routeResult = client.readRecord(ExerciseSessionRecord::class, session.metadata.id)
            .record
            .exerciseRouteResult
        logHealthImport(
            "ReadRecordRequest route response",
            mapOf("pageIndex" to pageIndex, "sessionIndex" to sessionIndex, "routeResultType" to routeResultType(routeResult))
        )
        mapExerciseRoute(routeResult, pageIndex, sessionIndex, source = "readRecord")
    } catch (error: Exception) {
        logHealthImport("ReadRecordRequest route failed", errorLog(error) + mapOf("pageIndex" to pageIndex, "sessionIndex" to sessionIndex))
        mapExerciseRoute(session.exerciseRouteResult, pageIndex, sessionIndex, source = "sessionRecord")
    }

    private suspend fun readDistance(client: HealthConnectClient, start: Instant, end: Instant): Double {
        return try {
            logAggregateRequest("DistanceRecord.DISTANCE_TOTAL")
            val result = client.aggregate(
                AggregateRequest(
                    metrics = setOf(DistanceRecord.DISTANCE_TOTAL),
                    timeRangeFilter = TimeRangeFilter.between(start, end)
                )
            )
            val value = result[DistanceRecord.DISTANCE_TOTAL]?.inMeters ?: 0.0
            logAggregateResponse("DistanceRecord.DISTANCE_TOTAL")
            value
        } catch (error: Exception) {
            logHealthImport("AggregateRequest failed", errorLog(error) + mapOf("metric" to "DistanceRecord.DISTANCE_TOTAL"))
            throw error
        }
    }

    private suspend fun readCalories(client: HealthConnectClient, start: Instant, end: Instant): Double {
        return try {
            logAggregateRequest("ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL")
            val result = client.aggregate(
                AggregateRequest(
                    metrics = setOf(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL),
                    timeRangeFilter = TimeRangeFilter.between(start, end)
                )
            )
            val value = result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories ?: 0.0
            logAggregateResponse("ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL")
            value
        } catch (error: Exception) {
            logHealthImport("AggregateRequest failed", errorLog(error) + mapOf("metric" to "ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL"))
            throw error
        }
    }

    private suspend fun readHeartRate(client: HealthConnectClient, start: Instant, end: Instant): Double {
        return try {
            logAggregateRequest("HeartRateRecord.BPM_AVG")
            val result = client.aggregate(
                AggregateRequest(
                    metrics = setOf(HeartRateRecord.BPM_AVG),
                    timeRangeFilter = TimeRangeFilter.between(start, end)
                )
            )
            val value = result[HeartRateRecord.BPM_AVG]?.toDouble() ?: 0.0
            logAggregateResponse("HeartRateRecord.BPM_AVG")
            value
        } catch (error: Exception) {
            logHealthImport("AggregateRequest failed", errorLog(error) + mapOf("metric" to "HeartRateRecord.BPM_AVG"))
            throw error
        }
    }

    private suspend fun readCadence(client: HealthConnectClient, start: Instant, end: Instant): Double {
        return try {
            logAggregateRequest("StepsCadenceRecord.RATE_AVG")
            val result = client.aggregate(
                AggregateRequest(
                    metrics = setOf(StepsCadenceRecord.RATE_AVG),
                    timeRangeFilter = TimeRangeFilter.between(start, end)
                )
            )
            val value = result[StepsCadenceRecord.RATE_AVG] ?: 0.0
            logAggregateResponse("StepsCadenceRecord.RATE_AVG")
            value
        } catch (error: Exception) {
            logHealthImport("AggregateRequest failed", errorLog(error) + mapOf("metric" to "StepsCadenceRecord.RATE_AVG"))
            throw error
        }
    }

    private fun logAggregateRequest(metric: String) {
        logHealthImport(
            "AggregateRequest request",
            mapOf(
                "metric" to metric,
            )
        )
    }

    private fun logAggregateResponse(metric: String) {
        logHealthImport("AggregateRequest response", mapOf("metric" to metric))
    }

    private fun logHealthImport(message: String, values: Map<String, Any?> = emptyMap()) {
        if (!BuildConfig.DEBUG) return
        Log.i(MODULE_NAME, "[HealthImport][Android] $message $values")
    }

    private fun errorLog(error: Exception): Map<String, Any?> = mapOf(
        "errorClass" to error::class.java.simpleName
    )

    private fun routeResultType(routeResult: ExerciseRouteResult): String = when (routeResult) {
        is ExerciseRouteResult.Data -> "Data"
        is ExerciseRouteResult.ConsentRequired -> "ConsentRequired"
        is ExerciseRouteResult.NoData -> "NoData"
        else -> routeResult::class.java.simpleName
    }

    private fun isHealthConnectAvailable(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        return HealthConnectClient.getSdkStatus(reactContext) == HealthConnectClient.SDK_AVAILABLE
    }

    private fun healthConnectClientOrNull(): HealthConnectClient? {
        if (!isHealthConnectAvailable()) return null
        return try {
            HealthConnectClient.getOrCreate(reactContext)
        } catch (_: Exception) {
            null
        }
    }

    private fun permissionsFor(includeHistory: Boolean, includeRoute: Boolean): Set<String> {
        return buildSet {
            addAll(requiredPermissions())
            addAll(optionalPermissions(includeHistory, includeRoute))
        }
    }

    private fun requiredPermissions(): Set<String> = setOf(
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
        HealthPermission.getReadPermission(DistanceRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(StepsCadenceRecord::class)
    )

    private fun optionalPermissions(includeHistory: Boolean, includeRoute: Boolean): Set<String> {
        return buildSet {
            if (includeHistory) add(PERMISSION_READ_HEALTH_DATA_HISTORY)
            if (includeRoute) add(PERMISSION_READ_EXERCISE_ROUTES)
        }
    }

    private fun effectiveReadStart(requestedStart: Instant, granted: Set<String>): Instant {
        if (granted.contains(PERMISSION_READ_HEALTH_DATA_HISTORY)) return requestedStart

        val earliestDefaultStart = Instant.now().minusSeconds(HEALTH_CONNECT_DEFAULT_READ_WINDOW_SECONDS)
        return if (requestedStart.isBefore(earliestDefaultStart)) earliestDefaultStart else requestedStart
    }

    private fun toPermissionStatus(granted: Set<String>, required: Set<String>): String {
        if (granted.containsAll(required)) return "granted"
        if (granted.intersect(required).isNotEmpty()) return "partial"
        return "denied"
    }

    private fun ReadableMap.booleanOrFalse(key: String): Boolean {
        return hasKey(key) && !isNull(key) && getBoolean(key)
    }

    private fun ReadableMap.doubleOrDefault(key: String, defaultValue: Double): Double {
        return if (hasKey(key) && !isNull(key)) getDouble(key) else defaultValue
    }

    private fun ReadableMap.intOrDefault(key: String, defaultValue: Int): Int {
        return if (hasKey(key) && !isNull(key)) getInt(key) else defaultValue
    }

    companion object {
        private const val MODULE_NAME = "RNHealthImportBridge"
        private const val PERMISSION_READ_EXERCISE_ROUTES = "android.permission.health.READ_EXERCISE_ROUTES"
        private const val HEALTH_CONNECT_DEFAULT_READ_WINDOW_SECONDS = 2_592_000L
    }

    private data class RouteReadResult(
        val points: WritableArray,
        val status: String,
    )
}
