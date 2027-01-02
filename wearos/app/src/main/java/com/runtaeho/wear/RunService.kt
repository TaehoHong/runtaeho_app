package com.runtaeho.wear

import android.Manifest
import android.annotation.SuppressLint
import android.app.*
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.*
import android.util.Log
import androidx.health.services.client.HealthServices
import androidx.health.services.client.ExerciseUpdateCallback
import androidx.health.services.client.data.*
import com.google.common.util.concurrent.ListenableFuture
import com.runtaeho.watchsync.WatchRecords
import com.runtaeho.watchsync.WatchStore
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

internal object ExerciseGps {
    fun enabled(fineLocation: Boolean, locationForeground: Boolean, providerEnabled: () -> Boolean): Boolean {
        if (!fineLocation || !locationForeground) return false
        return try { providerEnabled() }
        catch (_: SecurityException) { false }
        catch (_: IllegalArgumentException) { false }
    }
}

/** Health Services owns workout state/time; private atomic snapshots own recovery/outbox. */
class RunService : Service(), ExerciseUpdateCallback, LocationListener {
    companion object {
        internal val local = LocalRunStart()
        internal var onReady: ((String) -> Unit)? = null
        internal var recentResult: JSONObject? = null
        internal var recovering = false
            private set
        private var onLeave: (() -> Unit)? = null

        internal fun leaveHome() {
            onReady = null
            local.leave()
            onLeave?.invoke()
        }
    }
    private val client by lazy { HealthServices.getClient(this).exerciseClient }
    private val store by lazy { WatchStore(this) }
    private val locationManager by lazy { getSystemService(LocationManager::class.java) }
    private var run: JSONObject? = null
    private var commandPending = false
    private var pendingStart: ExerciseConfig.Builder? = null
    private var capabilities: ListenableFuture<ExerciseCapabilities>? = null
    private var locationForeground = false
    private var listeningForRoute = false
    private var routeSinceNanos = 0L
    private var lastSavedElapsedMs = 0L
    private val healthForegroundType get() = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH else 0
    override fun onBind(intent: Intent?) = null

    private var remoteStart: String? = null
    private var preparing = false
    private var preflight: ListenableFuture<*>? = null
    private var warmOwner: String? = null
    private val handler = android.os.Handler(android.os.Looper.getMainLooper())
    private val heartbeat = object : Runnable {
        override fun run() {
            if (preparing) {
                if (preparationOwner() == null) stopPreparation()
                else if (warmOwner != null && !gpsAvailable()) releaseWarmUp()
            }
            publish()
            handler.postDelayed(this, 1000)
        }
    }
    private fun stopPreparation() {
        preparing = false
        preflight = null
        releaseWarmUp()
        local.reset()
        onReady = null
        remoteStart = null
        locationForeground = false
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun releaseWarmUp() {
        if (warmOwner == null) return
        warmOwner = null
        // Submit cleanup before accepting another start. Never end a run from a late callback.
        try { client.endExerciseAsync() }
        catch (_: Exception) { Log.w("WatchSync", "Exercise warm-up cleanup failed") }
    }

    private fun preparationOwner(): String? {
        val now = SystemClock.elapsedRealtime()
        val remote = WatchDataService.remote.current(now)
        val owner = remote?.owner ?: local.current(now) ?: return null
        if (owner != store.read("owner")?.optString("ownerUserId") || !has(Manifest.permission.ACTIVITY_RECOGNITION) ||
            WatchDataService.phoneActive(owner)) {
            if (remote != null && WatchDataService.remote.cancel(remote)) WatchDataService.reply(this, remote, "unavailable")
            return null
        }
        return owner
    }

    private fun prepare() {
        if (preflight != null) return
        val owner = preparationOwner() ?: return stopPreparation()
        if (warmOwner != owner) releaseWarmUp()
        if (capabilities == null) capabilities = client.getCapabilitiesAsync()
        val query = client.getCurrentExerciseInfoAsync()
        preflight = query
        query.addListener({
            if (preflight !== query) return@addListener
            preflight = null
            if (preparationOwner() != owner) return@addListener prepare()
            val info = runCatching { query.get() }.getOrNull()
            if (info == null || !canStart(info, owner)) {
                WatchDataService.remote.current(SystemClock.elapsedRealtime())?.let {
                    WatchDataService.remote.cancel(it)
                    WatchDataService.reply(this, it, "unavailable")
                }
                if (local.requested) error(if (info == null) "운동 상태를 확인하지 못했습니다. 다시 시작해 주세요"
                    else "이미 진행 중인 운동이 있습니다. 기존 운동을 먼저 확인해 주세요")
                else stopPreparation()
            } else if (warmOwner == null && gpsAvailable()) warmUp(owner)
            else ready(owner)
        }, mainExecutor)
    }

    private fun canStart(info: ExerciseInfo, owner: String) =
        ExerciseOwnership.isFree(info) || (warmOwner == owner && ExerciseOwnership.isOurs(info))

    private fun warmUp(owner: String) {
        // A sensor warm-up is optional. Do not wait for GPS availability, start a route or write a record.
        val request = try {
            client.prepareExerciseAsync(WarmUpConfig(ExerciseType.RUNNING, setOf(DataType.LOCATION)))
        } catch (_: Exception) { return ready(owner) }
        warmOwner = owner
        preflight = request
        request.addListener({
            if (preflight !== request) return@addListener
            preflight = null
            try { request.get() } catch (_: Exception) { warmOwner = null }
            ready(owner)
        }, mainExecutor)
    }

    private fun ready(owner: String) {
        if (preparationOwner() != owner) return prepare()
        val request = WatchDataService.remote.markReady(owner, SystemClock.elapsedRealtime())
        if (request != null) WatchDataService.reply(this, request, "ready")
        else if (local.ready(owner)) onReady?.invoke(owner)
    }
    private fun publish() {
        val record = run ?: return
        if (recovering || record.optString("state") !in setOf("ACTIVE", "PAUSED", "INTERRUPTED")) return
        if (record.optString("ownerUserId") != store.read("owner")?.optString("ownerUserId")) return
        WatchDataService.send(this, RunMetricDisplay.snapshot(record, System.currentTimeMillis()))
    }

    override fun onCreate() {
        super.onCreate()
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel("running", "러닝 기록", NotificationManager.IMPORTANCE_LOW))
        run = store.recoverActive()
        recovering = run != null
        WatchDataService.onOwnerChanged = {
            val record = run
            if (record != null && !recovering && RunRecovery.interruptIfOwnerChanged(record, currentOwner())) {
                stopRouteTracking()
                pendingStart = null
                commandPending = false
                save()
                // Stop the old native exercise. Never merge a different account's samples on return.
                client.getCurrentExerciseInfoAsync().also { query ->
                    query.addListener({
                        if (run === record && record.optString("state") == "INTERRUPTED" &&
                            runCatching { ExerciseOwnership.isOurs(query.get()) }.getOrDefault(false)) {
                            client.endExerciseAsync()
                        }
                    }, mainExecutor)
                }
            }
        }
        onLeave = {
            if (preparing && !local.committing && WatchDataService.remote.current(SystemClock.elapsedRealtime()) == null)
                stopPreparation()
        }
        WatchDataService.onControl = { message ->
            val record = run
            if (preparing && message.optString("action") == "cancel") {
                stopPreparation()
            } else if (record == null && preparing && message.optString("action") == "start") {
                preparing = false
                preflight = null
                local.reset()
                onReady = null
                remoteStart = message.getString("sessionId")
                try {
                    startRun(message.getString("ownerUserId"))
                } catch (_: Exception) {
                    error("권한 또는 기록 서비스를 확인해 주세요")
                }
            } else if (record != null && record.optString("ownerUserId") == message.optString("ownerUserId") &&
                record.optString("sessionId") == message.optString("sessionId")) {
                val action = message.optString("action")
                try {
                    if (action == "stop" && (recovering || record.optString("state") == "RECOVERING")) {
                        if (RunRecovery.requestStop(record, currentOwner(), message.getString("sessionId"))) save()
                    } else control(action)
                } catch (_: Exception) {
                    commandPending = false
                    error("운동 요청 실패. 권한과 기록 상태를 확인해 주세요")
                }
            }
        }
        handler.post(heartbeat)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            if (!locationForeground) startForeground(7, notification(), healthForegroundType)
            enableLocationForeground()
            if (recovering) {
                if (!commandPending) recover()
                return START_STICKY
            }
            when (val action = intent?.action) {
                "PREPARE", "LOCAL_PREPARE" -> if (run == null && !commandPending && !local.committing) {
                    preparing = true
                    if (WatchDataService.remote.current(SystemClock.elapsedRealtime()) != null) {
                        local.leave()
                        onReady = null
                    }
                    prepare()
                }
                "START" -> if (run == null && !commandPending) {
                    val owner = local.current(SystemClock.elapsedRealtime())
                    if (owner == null || !local.committing) {
                        if (!preparing) stopSelf(startId)
                        return START_STICKY
                    }
                    preparing = false
                    preflight = null
                    WatchDataService.remote.current(SystemClock.elapsedRealtime())?.let {
                        WatchDataService.remote.cancel(it)
                        WatchDataService.reply(this, it, "cancelled")
                    }
                    startRun(owner)
                }
                "PAUSE", "RESUME", "END" -> if (intent.getStringExtra("sessionId") == run?.optString("sessionId")) {
                    control(if (action == "END") "stop" else action.lowercase())
                }
                else -> if (run == null || run?.optString("state") in setOf("RECOVERING", "ENDED")) recover()
            }
        } catch (_: Exception) {
            error("권한 또는 기록 서비스를 확인해 주세요")
            stopSelf()
        }
        return START_STICKY
    }

    private fun startRun(requestedOwner: String) {
        val owner = store.read("owner")?.optString("ownerUserId")?.toLongOrNull()
        if (owner == null || requestedOwner != owner.toString()) { stopPreparation(); return }
        if (owner <= 0) { error("휴대폰에서 로그인하고 워치를 연결해 주세요"); return }
        if (!has(Manifest.permission.ACTIVITY_RECOGNITION)) { error("활동 권한이 필요합니다"); return }
        commandPending = true
        future(client.getCurrentExerciseInfoAsync()) { info ->
            if (!canStart(info, requestedOwner)) {
                commandPending = false
                error("이미 진행 중인 운동이 있습니다. 기존 운동을 먼저 확인해 주세요")
                return@future
            }
            future(capabilities ?: client.getCapabilitiesAsync()) { capabilities ->
                if (ExerciseType.RUNNING !in capabilities.supportedExerciseTypes) {
                    commandPending = false; error("이 기기는 러닝 기록을 지원하지 않습니다"); return@future
                }
                val supported = capabilities.getExerciseTypeCapabilities(ExerciseType.RUNNING).supportedDataTypes
                if (DataType.DISTANCE_TOTAL !in supported) {
                    commandPending = false; error("이 기기는 거리 측정을 지원하지 않습니다"); return@future
                }
                val types = mutableSetOf<DataType<*, *>>(DataType.DISTANCE_TOTAL)
                val hrPermission = if (Build.VERSION.SDK_INT >= 36) "android.permission.health.READ_HEART_RATE" else Manifest.permission.BODY_SENSORS
                if (has(hrPermission) && DataType.HEART_RATE_BPM in supported) types.add(DataType.HEART_RATE_BPM)
                if (DataType.CALORIES_TOTAL in supported) types.add(DataType.CALORIES_TOTAL)
                if (DataType.STEPS_PER_MINUTE in supported) types.add(DataType.STEPS_PER_MINUTE)
                if (DataType.SPEED in supported) types.add(DataType.SPEED)
                val now = System.currentTimeMillis()
                if (store.read("owner")?.optLong("ownerUserId") != owner) { stopPreparation(); return@future }
                val previous = run
                recentResult = null
                if (previous != null) {
                    if (previous.optString("state") != "INTERRUPTED" || !RunRecovery.canControl(previous, requestedOwner)) {
                        commandPending = false
                        return@future
                    }
                    RunRecovery.beginContinuation(previous, now, SystemClock.elapsedRealtime())
                } else run = JSONObject().put("schemaVersion", 1).put("sessionId", remoteStart ?: UUID.randomUUID().toString())
                    .put("ownerUserId", owner).put("source", "WEAR_OS").put("startTimestamp", now / 1000)
                    .put("durationMs", 0).put("bootEpochMs", now - SystemClock.elapsedRealtime()).put("checkpointTime", now).put("state", "STARTING")
                    .put("gpsPoints", JSONArray()).put("items", JSONArray()).put("gpsEnabled", false).put("nativeRoute", true)
                    .put("heartRateSum", 0.0).put("heartRateCount", 0).put("lastHeartTime", -1L)
                    .put("cadenceSum", 0.0).put("cadenceCount", 0).put("lastCadenceTime", -1L)
                save()
                pendingStart = ExerciseConfig.builder(ExerciseType.RUNNING).setDataTypes(types)
                    .setIsAutoPauseAndResumeEnabled(false)
                client.setUpdateCallback(mainExecutor, this)
            }
        }
    }

    private fun recover() {
        val record = run ?: return stopSelf()
        stopRouteTracking()
        if (record.has("endTimestamp")) {
            recovering = false
            finalizeRun()
            return
        }
        commandPending = true
        future(client.getCurrentExerciseInfoAsync()) { info ->
            commandPending = false
            recovering = false
            val owner = currentOwner()
            if (ExerciseOwnership.isOurs(info) && RunRecovery.canControl(record, owner) &&
                record.optString("state") != "INTERRUPTED") {
                // The existing Health Services exercise still owns its cumulative counters.
                record.put("state", "RECOVERING").put("requestPending", false)
                client.setUpdateCallback(mainExecutor, this)
            } else {
                RunRecovery.interrupt(record, owner)
                save()
                if (ExerciseOwnership.isOurs(info)) client.endExerciseAsync()
                if (record.optBoolean("finishRequested")) finishInterrupted(record) else publish()
            }
        }
    }

    private fun currentOwner() = store.read("owner")?.optString("ownerUserId")

    private fun control(action: String) {
        val record = run ?: return
        val owner = currentOwner() ?: return
        if (recovering || commandPending || !RunRecovery.canControl(record, owner)) return
        val state = record.optString("state")
        when (action) {
            "pause" -> if (state == "ACTIVE") command { client.pauseExerciseAsync() }
            "resume" -> when (state) {
                "PAUSED" -> command { client.resumeExerciseAsync() }
                "INTERRUPTED" -> if (!WatchDataService.phoneActive(owner)) startRun(owner)
            }
            "stop" -> when (state) {
                "INTERRUPTED" -> finishInterrupted(record)
                "ACTIVE", "PAUSED" -> {
                    record.put("finishRequested", true)
                    command { client.endExerciseAsync() }
                }
            }
        }
    }

    private fun finishInterrupted(record: JSONObject) {
        RunRecovery.finishInterrupted(record, System.currentTimeMillis())
        save()
        finalizeRun()
    }

    private fun command(action: () -> ListenableFuture<Void>) {
        val record = run ?: return
        if (commandPending) return
        commandPending = true
        record.put("requestPending", true)
        fun rejected() {
            if (run !== record || record.has("endTimestamp")) return
            commandPending = false
            RunRecovery.rejectControl(record)
            save()
            error("운동 요청 실패. 권한과 기록 상태를 확인해 주세요")
        }
        try {
            save()
            val request = action()
            request.addListener({
                try { request.get() } // Successful commands still wait for the measured state.
                catch (_: Exception) { rejected() }
            }, mainExecutor)
        } catch (_: Exception) { rejected() }
    }

    private fun <T> future(value: ListenableFuture<out T>, complete: (T) -> Unit) {
        value.addListener({
            try { complete(value.get()) }
            catch (_: Exception) {
                commandPending = false
                run?.put("requestPending", false)
                save()
                if (run?.optString("state") == "STARTING") archiveUnmeasured("시작하지 못한 기록을 워치에 보관했습니다. 다시 시작해 주세요")
                else error("운동 요청 실패. 권한과 기록 상태를 확인해 주세요")
            }
        }, mainExecutor)
    }

    override fun onExerciseUpdateReceived(update: ExerciseUpdate) {
        val record = run ?: return
        try {
            val state = update.exerciseStateInfo.state
            val previousState = record.optString("state")
            if (previousState == "INTERRUPTED" || previousState == "ENDED" ||
                !RunRecovery.canControl(record, currentOwner())) return
            if (previousState == "STARTING" && state.isEnded && record.has("baseDurationMs")) {
                archiveUnmeasured("이어 달리기를 시작하지 못했습니다. 다시 시도해 주세요")
                return
            }
            if (state == ExerciseState.PREPARING ||
                (previousState == "STARTING" && state != ExerciseState.ACTIVE && !state.isEnded)) return
            if (state == ExerciseState.ACTIVE && previousState != "ACTIVE") {
                record.put("speedAvailable", false).put("cadenceAvailable", false).put("heartRateAvailable", false)
                    .put("liveSinceEpochMs", System.currentTimeMillis())
            }
            if (state.isPaused && previousState != "PAUSED") record.put("pausedAtMs", System.currentTimeMillis())
            val checkpoint = update.activeDurationCheckpoint?.takeIf { state == ExerciseState.ACTIVE || state.isPaused || state.isEnded }
            val bootEpochMs = record.getLong("bootEpochMs")
            val measured = try { bootEpochMs + update.getUpdateDurationFromBoot().toMillis() }
                catch (_: IllegalStateException) { System.currentTimeMillis() }
            RunRecovery.updateTotals(record, update.startTime?.toEpochMilli(), checkpoint?.activeDuration?.toMillis(),
                checkpoint?.time?.toEpochMilli(), measured, state == ExerciseState.ACTIVE,
                update.latestMetrics.getData(DataType.DISTANCE_TOTAL)?.total,
                update.latestMetrics.getData(DataType.CALORIES_TOTAL)?.total)
            val stopAfterRecovery = RunRecovery.applyExerciseState(record, when {
                state.isEnded -> "ENDED"
                state.isPaused -> "PAUSED"
                state == ExerciseState.ACTIVE -> "ACTIVE"
                else -> "TRANSITION"
            })
            if (record.optBoolean("nativeRoute")) {
                if (state == ExerciseState.ACTIVE) startRouteTracking(record) else stopRouteTracking()
            }
            if (state.isPaused || state == ExerciseState.ACTIVE || state.isEnded) {
                commandPending = false
                record.put("requestPending", false)
            }
            update.latestMetrics.getData(DataType.SPEED).forEach { point ->
                val epochMs = bootEpochMs + point.timeDurationFromBoot.toMillis()
                LiveMetricSamples.capture(record, "speed", point.value, epochMs, System.currentTimeMillis())
            }
            update.latestMetrics.getData(DataType.HEART_RATE_BPM).forEach { point ->
                val time = point.timeDurationFromBoot.toMillis()
                LiveMetricSamples.capture(record, "heartRate", point.value, bootEpochMs + time, System.currentTimeMillis())
                if (time > record.getLong("lastHeartTime") && point.value.isFinite() && point.value > 0) {
                    record.put("heartRateSum", record.getDouble("heartRateSum") + point.value)
                        .put("heartRateCount", record.getInt("heartRateCount") + 1).put("lastHeartTime", time)
                }
            }
            update.latestMetrics.getData(DataType.STEPS_PER_MINUTE).forEach { point ->
                val time = point.timeDurationFromBoot.toMillis()
                LiveMetricSamples.capture(record, "cadence", point.value.toDouble(), bootEpochMs + time, System.currentTimeMillis())
                if (time > record.getLong("lastCadenceTime") && point.value > 0) {
                    record.put("cadenceSum", record.getDouble("cadenceSum") + point.value)
                        .put("cadenceCount", record.getInt("cadenceCount") + 1).put("lastCadenceTime", time)
                }
            }
            if (!record.optBoolean("nativeRoute")) {
                // An exercise resumed from an earlier build can still have Health Services GPS enabled.
                val boot = Instant.ofEpochMilli(bootEpochMs)
                update.latestMetrics.getData(DataType.LOCATION).forEach { point ->
                    val location = point.value
                    appendRoutePoint(record, location.latitude, location.longitude, point.getTimeInstant(boot).toEpochMilli(),
                        location.altitude, (point.accuracy as? LocationAccuracy)?.horizontalPositionErrorMeters)
                }
            }
            if (state.isEnded) {
                record.put("endTimestamp", System.currentTimeMillis() / 1000)
                save()
                finalizeRun(update.exerciseStateInfo)
            } else {
                WatchRecords.captureInterval(record, state.isPaused)
                save()
                if (stopAfterRecovery) {
                    control("stop")
                    return
                }
                if (record.optString("state") != previousState) publish()
                if (state == ExerciseState.ACTIVE && previousState != "ACTIVE") {
                    remoteStart = null
                    warmOwner = null
                    if (local.active(record.optString("ownerUserId"))) confirmStart()
                    if (Build.VERSION.SDK_INT < 33 || has(Manifest.permission.POST_NOTIFICATIONS)) {
                        getSystemService(NotificationManager::class.java).notify(7, notification())
                    }
                }
            }
        } catch (_: Exception) { error("기록 저장 실패. 앱을 종료하지 말고 저장 공간을 확인해 주세요") }
    }

    private fun gpsAvailable() = ExerciseGps.enabled(has(Manifest.permission.ACCESS_FINE_LOCATION), locationForeground) {
        locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)
    }

    @Suppress("DEPRECATION")
    private fun confirmStart() {
        try {
            getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK))
        } catch (_: SecurityException) { Log.w("WatchSync", "Start feedback unavailable") }
    }

    private fun enableLocationForeground() {
        if (locationForeground || !has(Manifest.permission.ACCESS_FINE_LOCATION)) return
        try {
            if (LocationManager.GPS_PROVIDER !in locationManager.allProviders) return
            startForeground(7, notification(), healthForegroundType or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
            locationForeground = true
        } catch (_: SecurityException) {
            Log.w("WatchSync", "Location foreground access deferred")
        } catch (_: IllegalStateException) {
            Log.w("WatchSync", "Location foreground start deferred")
        }
    }

    @SuppressLint("MissingPermission")
    private fun startRouteTracking(record: JSONObject) {
        if (listeningForRoute) return
        record.put("gpsEnabled", false)
        if (!has(Manifest.permission.ACCESS_FINE_LOCATION)) return
        try {
            if (LocationManager.GPS_PROVIDER !in locationManager.allProviders) return
            enableLocationForeground()
            routeSinceNanos = SystemClock.elapsedRealtimeNanos()
            // A disabled provider can still be observed and resumes delivery when enabled.
            locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, mainLooper)
            listeningForRoute = true
            record.put("gpsEnabled", gpsAvailable())
        } catch (_: SecurityException) {
            Log.w("WatchSync", "Location access deferred")
        } catch (_: IllegalArgumentException) {
            Log.w("WatchSync", "GPS provider unavailable")
        }
    }

    private fun stopRouteTracking() {
        if (!listeningForRoute) return
        listeningForRoute = false
        locationManager.removeUpdates(this)
    }

    override fun onProviderEnabled(provider: String) {
        val record = run ?: return
        if (!listeningForRoute) return
        // Refresh the request so GNSS resumes on devices that leave it inactive after re-enabling.
        stopRouteTracking()
        startRouteTracking(record)
        saveRouteCheckpoint()
    }

    override fun onProviderDisabled(provider: String) {
        if (!listeningForRoute) return
        run?.put("gpsEnabled", false)
        saveRouteCheckpoint()
    }

    override fun onLocationChanged(location: Location) {
        val record = run ?: return
        if (!listeningForRoute || !record.optBoolean("gpsEnabled") || location.elapsedRealtimeNanos < routeSinceNanos) return
        if (!RunRecovery.canControl(record, currentOwner())) return
        val saved = appendRoutePoint(record, location.latitude, location.longitude, location.time,
            location.altitude, location.accuracy.toDouble().takeIf { location.hasAccuracy() })
        if (saved && SystemClock.elapsedRealtime() - lastSavedElapsedMs >= 5000L) saveRouteCheckpoint()
    }

    private fun appendRoutePoint(record: JSONObject, latitude: Double, longitude: Double, timestamp: Long,
                                 altitude: Double, accuracy: Double?): Boolean {
        val route = record.getJSONArray("gpsPoints")
        val previous = route.optJSONObject(route.length() - 1)?.optLong("timestampMs") ?: 0L
        if (timestamp < record.getLong("startTimestamp") * 1000 || timestamp > System.currentTimeMillis() ||
            timestamp <= previous || route.length() >= 100000 || latitude !in -90.0..90.0 || longitude !in -180.0..180.0) return false
        route.put(JSONObject().put("latitude", latitude).put("longitude", longitude)
            .put("timestampMs", timestamp).put("speed", 0).put("altitude", altitude.takeIf { it.isFinite() } ?: 0.0)
            .put("accuracy", accuracy?.takeIf { it.isFinite() && it >= 0 } ?: JSONObject.NULL))
        return true
    }

    private fun saveRouteCheckpoint() {
        try { save() }
        catch (_: Exception) { Log.w("WatchSync", "Route checkpoint deferred") }
    }

    private fun finalizeRun(state: ExerciseStateInfo? = null) {
        local.reset()
        val record = run ?: return
        if (!record.has("distance")) {
            archiveUnmeasured("거리 측정값이 없어 전송할 수 없습니다. 기록은 워치에 보관됩니다")
            return
        }
        WatchRecords.captureInterval(record, true)
        val payload = JSONObject().put("schemaVersion", 1).put("sessionId", record.getString("sessionId"))
            .put("ownerUserId", record.getLong("ownerUserId")).put("source", "WEAR_OS")
            .put("startTimestamp", record.getLong("startTimestamp")).put("endTimestamp", record.getLong("endTimestamp"))
            .put("distance", record.getDouble("distance").toInt()).put("durationSec", record.getLong("durationMs") / 1000)
            .put("cadence", average(record, "cadence")).put("heartRate", average(record, "heartRate"))
            .put("calorie", record.optInt("calorie")).put("gpsPoints", record.getJSONArray("gpsPoints"))
            .put("items", record.optJSONArray("items"))
        RunRecovery.copyTiming(record, payload)
        if (!WatchRecords.validTimeline(payload)) {
            notifyCancelled(record)
            store.archiveClockError(record)
            run = null
            pendingStart = null
            commandPending = false
            error("기기 시간 변경으로 전송할 수 없습니다. 기록은 워치에 보관됩니다")
            return
        }
        val status = JSONObject().put("ownerUserId", payload.getLong("ownerUserId"))
            .put("completionTitle", ExerciseCompletion.title(state))
            .put("distance", payload.getInt("distance")).put("durationMs", payload.getLong("durationSec") * 1000)
            .put("completedSessionId", record.getString("sessionId"))
        store.finalizePending(payload, status)
        recentResult = status
        if (record.optString("ownerUserId") == store.read("owner")?.optString("ownerUserId")) {
            WatchDataService.send(this, RunMetricDisplay.finishedSnapshot(record, payload, System.currentTimeMillis()))
        }
        run = null
        WatchDataService.retry(this)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }
    private fun notifyCancelled(record: JSONObject) {
        if (record.optString("ownerUserId") == store.read("owner")?.optString("ownerUserId")) {
            WatchDataService.send(this, JSONObject().put("state", "cancelled")
                .put("sessionId", record.getString("sessionId")).put("ownerUserId", record.optString("ownerUserId")))
        }
        remoteStart = null
    }
    private fun archiveUnmeasured(message: String) {
        val record = run
        if (record?.optString("state") == "STARTING" && record.has("baseDurationMs")) {
            pendingStart = null
            commandPending = false
            RunRecovery.interrupt(record, currentOwner())
            save()
            error("이어 달리기를 시작하지 못했습니다. 다시 시도해 주세요")
            return
        }
        run?.let { notifyCancelled(it); store.archiveUnmeasured(it) }
        run = null
        pendingStart = null
        commandPending = false
        error(message)
    }
    private fun average(record: JSONObject, metric: String): Int {
        val count = record.optInt(metric + "Count")
        return if (count == 0) 0 else (record.getDouble(metric + "Sum") / count).toInt().coerceIn(0, 255)
    }
    private fun has(permission: String) = checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED
    private fun save() { run?.let { store.write("active", it); lastSavedElapsedMs = SystemClock.elapsedRealtime() } }
    private fun error(message: String) {
        if (run == null && remoteStart != null) WatchDataService.send(this, JSONObject().put("state", "cancelled")
            .put("sessionId", remoteStart).put("ownerUserId", store.read("owner")?.optString("ownerUserId")))
        try { store.write("status", JSONObject().put("message", message)) }
        catch (_: Exception) { Log.w("WatchSync", "Unable to persist workout error") }
        if (run == null) stopPreparation()
    }
    private fun notification(): Notification {
        val pending = PendingIntent.getActivity(this, 0, Intent(this, RunActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, "running").setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(if (run == null || run?.optString("state") == "STARTING") "러닝 준비 중" else "러닝 기록 중")
            .setContentText("눌러서 기록 확인").setContentIntent(pending).setOngoing(true).build()
    }
    override fun onRegistered() {
        val builder = pendingStart ?: return
        pendingStart = null
        if (run?.optString("ownerUserId") != store.read("owner")?.optString("ownerUserId") ||
            !has(Manifest.permission.ACTIVITY_RECOGNITION)) {
            archiveUnmeasured("계정 또는 운동 권한을 확인하고 다시 시작해 주세요")
            return
        }
        // Check again after registration. Only the independent route can reconnect mid-exercise.
        val config = builder.setIsGpsEnabled(gpsAvailable()).build()
        try {
            future<Void?>(client.startExerciseAsync(config)) {
                warmOwner = null
                commandPending = false
            }
        } catch (_: SecurityException) {
            archiveUnmeasured("운동 권한을 확인하고 다시 시작해 주세요")
        }
    }
    override fun onRegistrationFailed(throwable: Throwable) {
        commandPending = false
        if (pendingStart != null) archiveUnmeasured("운동 센서 연결 실패. 다시 시작해 주세요")
        else {
            recovering = run != null
            error("운동 센서 연결 실패. 앱을 다시 열어 복구해 주세요")
        }
    }
    override fun onLapSummaryReceived(lapSummary: ExerciseLapSummary) { }
    override fun onAvailabilityChanged(dataType: DataType<*, *>, availability: Availability) {
        val key = when (dataType) {
            DataType.HEART_RATE_BPM -> "heartRateAvailable"
            DataType.SPEED -> "speedAvailable"
            DataType.STEPS_PER_MINUTE -> "cadenceAvailable"
            else -> return
        }
        if (run?.optString("state") != "ACTIVE") return
        run?.put(key, availability == DataTypeAvailability.AVAILABLE)
        save()
    }
    override fun onDestroy() {
        recovering = false
        if (preparing) releaseWarmUp()
        preparing = false
        preflight = null
        onLeave = null
        onReady = null
        local.reset()
        stopRouteTracking()
        handler.removeCallbacks(heartbeat)
        WatchDataService.onControl = null
        WatchDataService.onOwnerChanged = null
        client.clearUpdateCallbackAsync(this)
        super.onDestroy()
    }
}
