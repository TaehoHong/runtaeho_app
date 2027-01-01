package com.hongtaeho.app.watch

import android.content.Intent
import android.net.Uri
import android.util.Base64
import androidx.core.content.ContextCompat
import androidx.wear.remote.interactions.RemoteActivityHelper
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.AvailabilityException
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.Wearable
import com.hongtaeho.app.R
import com.runtaeho.watchsync.AvatarSheet
import com.runtaeho.watchsync.WatchRecords
import com.runtaeho.watchsync.WatchStore
import com.runtaeho.watchsync.WatchTransport
import org.json.JSONObject
import java.lang.ref.WeakReference

class RNWatchSyncBridgeModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "RNWatchSyncBridge"
    override fun initialize() {
        super.initialize()
        active = WeakReference(this)
        PhoneWatchDataService.retry(context)
    }
    override fun invalidate() {
        if (active?.get() === this) active = null
        main.execute { startTarget = null }
        super.invalidate()
    }

    // RemoteActivityHelper dispatches via this executor. The upload queue can be
    // blocked on a DataItem for 30 seconds, well beyond the start deadline.
    private val main = ContextCompat.getMainExecutor(context)
    private var startTarget: WatchRunTarget? = null

    private fun launchWatch(node: String?, failed: () -> Unit = {}) {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("${context.packageName}://phone-run"))
            .addCategory(Intent.CATEGORY_BROWSABLE)
        val launch = try { RemoteActivityHelper(context, main).startRemoteActivity(intent, node) }
            catch (_: Exception) { failed(); return }
        launch.addListener({ if (runCatching { launch.get() }.isFailure) failed() }, main)
    }

    @ReactMethod fun hasWatch(promise: Promise) {
        val client = Wearable.getNodeClient(context)
        GoogleApiAvailability.getInstance().checkApiAvailability(client).addOnCompleteListener { check ->
            if (!check.isSuccessful) {
                val code = (check.exception as? AvailabilityException)?.getConnectionResult(client)?.errorCode
                // Devices without the Wear API or Play services can record on the phone.
                when (code) {
                    ConnectionResult.API_UNAVAILABLE, ConnectionResult.SERVICE_MISSING,
                    ConnectionResult.SERVICE_INVALID -> promise.resolve(false)
                    else -> promise.resolve(null)
                }
                return@addOnCompleteListener
            }
            client.connectedNodes.addOnCompleteListener { nodes ->
                when {
                    !nodes.isSuccessful -> promise.resolve(null)
                    nodes.result.isNotEmpty() -> promise.resolve(true)
                    // FILTER_ALL includes our watch app's offline nodes and excludes this phone.
                    else -> Wearable.getCapabilityClient(context)
                        .getAllCapabilities(CapabilityClient.FILTER_ALL)
                        .addOnCompleteListener { capabilities ->
                            promise.resolve(if (capabilities.isSuccessful)
                                capabilities.result.values.any { it.nodes.isNotEmpty() } else null)
                        }
                }
            }
        }
    }

    @ReactMethod fun sendRunCommand(command: ReadableMap, promise: Promise) {
        val value = JSONObject(command.toHashMap())
        val owner = WatchStore(context).read("owner")?.optString("ownerUserId")
        if (owner.isNullOrEmpty() || value.optString("ownerUserId") != owner) { promise.resolve(false); return }
        val id = value.getString("sessionId")
        main.execute {
            val action = value.getString("action")
            if (action == "prepare") {
                val target = startTarget?.forSession(id) ?: WatchRunTarget(id).also { startTarget = it }
                prepareWatch(target, value, promise)
                return@execute
            }
            val target = startTarget?.forSession(id)
            // A late ready from a cancelled attempt must not recreate a start target.
            val node = target?.nodeId ?: livePeer?.takeIf { it.first == id && action != "start" }?.second
            // A watch process can restart between ready and start. Only a new
            // prepare after needsPrepare should open it again.
            if (action == "start") target?.rearmLaunch()
            if (action == "cancel" && target != null) startTarget = null
            if (node == null) promise.resolve(false)
            else WatchTransport.sendLive(context, value, node) { promise.resolve(it) }
        }
    }

    private fun prepareWatch(target: WatchRunTarget, value: JSONObject, promise: Promise) {
        fun send(node: String?) {
            if (node == null || startTarget !== target) { promise.resolve(false); return }
            if (target.claimLaunch()) launchWatch(node, target::rearmLaunch)
            WatchTransport.sendLive(context, value, node) { promise.resolve(it) }
        }
        target.nodeId?.let { send(it); return }
        Wearable.getNodeClient(context).connectedNodes.addOnCompleteListener { nodes ->
            if (!nodes.isSuccessful) { promise.resolve(false); return@addOnCompleteListener }
            val connected = nodes.result.associate { it.id to it.isNearby }
            if (connected.size <= 1) send(target.select(connected, emptySet()))
            else {
                val capability = context.resources.getStringArray(R.array.android_wear_capabilities).first()
                Wearable.getCapabilityClient(context).getCapability(capability, CapabilityClient.FILTER_REACHABLE)
                    .addOnCompleteListener { result ->
                        val peers = if (result.isSuccessful) result.result.nodes.map { it.id }.toSet() else emptySet()
                        send(target.select(connected, peers))
                    }
            }
        }
    }

    @ReactMethod fun showPhoneRun(snapshot: ReadableMap, launch: Boolean, promise: Promise) {
        val value = JSONObject(snapshot.toHashMap())
        val owner = WatchStore(context).read("owner")?.optString("ownerUserId")
        if (owner.isNullOrEmpty() || owner != value.optString("ownerUserId")) { promise.resolve(null); return }
        WatchTransport.sendLive(context, JSONObject().put("phoneRun", value))
        if (launch) launchWatch(null)
        work(promise) {
            if (owner == WatchStore(context).read("owner")?.optString("ownerUserId")) {
                if (launch || value.optString("state") != lastPhoneState || value.optLong("updatedAtMs") - lastPublished >= 10000) {
                    WatchTransport.put(context, "/phone-run", value)
                    lastPhoneState = value.optString("state")
                    lastPublished = value.optLong("updatedAtMs")
                }
            }
            null
        }
    }

    @ReactMethod fun setOwnerUserId(userId: String?, promise: Promise) = work(promise) {
        WatchStore(context).setOwner(userId)
        WatchUploadScheduler.signalOnWorker(context)
        // Publish is retryable; the private owner is retained even with no paired watch.
        PhoneWatchDataService.retry(context)
        null
    }
    @ReactMethod fun setAvatarSheet(ownerUserId: String, pngBase64: String, promise: Promise) = work(promise) {
        require(pngBase64.isNotEmpty() && pngBase64.length <= AvatarSheet.MAX_BYTES * 4 / 3 + 4)
        val store = WatchStore(context)
        val current = store.read("owner")
        require(current != null && current.optString("ownerUserId") == ownerUserId && !current.isNull("ownerUserId"))
        if (current.optString("avatar") != pngBase64) {
            AvatarSheet.decode(Base64.decode(pngBase64, Base64.DEFAULT)).recycle()
            store.setAvatar(ownerUserId, pngBase64)
        }
        // An earlier publish may have failed after saving the private snapshot.
        PhoneWatchDataService.publishOwner(context)
        null
    }
    @ReactMethod fun getPendingRecords(promise: Promise) = work(promise) {
        val result = Arguments.createArray()
        WatchStore(context).entries("inbox-").forEach { result.pushMap(Arguments.makeNativeMap(jsonMap(it))) }
        result
    }
    @ReactMethod fun acknowledgeRecord(sessionId: String, source: String, ownerUserId: String,
                                       runningRecordId: String, promise: Promise) = work(promise) {
        val store = WatchStore(context)
        require(sessionId.matches(Regex("[0-9a-f-]{36}"))) { "Invalid session" }
        val record = store.read("inbox-$sessionId")
        val ack = JSONObject().put("sessionId", sessionId).put("source", source)
            .put("ownerUserId", ownerUserId).put("runningRecordId", runningRecordId)
        require(record == null || WatchRecords.sameRecord(record, ack)) { "Acknowledgement mismatch" }
        require(source == "WEAR_OS" && ownerUserId.toLongOrNull()?.let { it > 0 } == true &&
            runningRecordId.toLongOrNull()?.let { it > 0 } == true) { "Invalid acknowledgement" }
        if (record != null) {
            store.acknowledgeIncoming(ack)
        }
        PhoneWatchDataService.publishPending(context)
        null
    }
    @ReactMethod fun isWatchSyncJobActive(jobRunId: String, promise: Promise) {
        promise.resolve(WatchSyncTaskService.isActive(jobRunId))
    }
    @ReactMethod fun finishWatchSyncJob(jobRunId: String, outcome: String, promise: Promise) {
        if (outcome !in setOf("success", "blocked-auth", "retry")) {
            promise.reject("WATCH_SYNC_JOB", "Invalid job result"); return
        }
        WatchSyncTaskService.finishRun(jobRunId, outcome) { promise.resolve(it) }
    }
    @ReactMethod fun addListener(eventName: String) { }
    @ReactMethod fun removeListeners(count: Int) { }

    private fun work(promise: Promise, block: () -> Any?) {
        WatchTransport.executor.execute {
            try { promise.resolve(block()) }
            catch (_: Exception) { promise.reject("WATCH_SYNC_STORAGE", "Watch sync operation failed") }
        }
    }
    private var lastPhoneState = ""
    private var lastPublished = 0L

    companion object {
        @Volatile private var active: WeakReference<RNWatchSyncBridgeModule>? = null
        @Volatile private var livePeer: Pair<String, String>? = null
        fun notifyReachability(nodes: Set<String>) {
            val bridge = active?.get() ?: return
            bridge.main.execute {
                if (bridge !== active?.get() || bridge.startTarget?.reconnected(nodes) != true) return@execute
                val context = bridge.context
                // JS checks the pending phase, owner and deadline before retrying the same request.
                if (context.hasActiveReactInstance()) context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("watchRunReachable", null)
            }
        }
        fun notifyLive(message: JSONObject, node: String) {
            val context = active?.get()?.context ?: return
            if (!context.hasActiveReactInstance()) return
            livePeer = message.optString("sessionId") to node
            context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("watchRunLive", Arguments.makeNativeMap(jsonMap(message)))
        }
        fun notifyPending() {
            active?.get()?.context?.let { context ->
                if (context.hasActiveReactInstance()) context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("watchSyncPendingRecords", null)
            }
        }
        fun notifyStopped(jobRunId: String) {
            active?.get()?.context?.let { context ->
                if (context.hasActiveReactInstance()) context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("watchSyncJobStopped", Arguments.createMap().apply { putString("jobRunId", jobRunId) })
            }
        }
        private fun jsonMap(value: JSONObject): Map<String, Any?> = value.keys().asSequence().associateWith { key ->
            when (val item = value.get(key)) {
                JSONObject.NULL -> null
                is JSONObject -> jsonMap(item)
                is org.json.JSONArray -> (0 until item.length()).map { index ->
                    val nested = item.get(index)
                    if (nested is JSONObject) jsonMap(nested) else nested
                }
                else -> item
            }
        }
    }
}
