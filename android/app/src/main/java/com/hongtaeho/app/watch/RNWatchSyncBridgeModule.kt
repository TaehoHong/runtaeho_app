package com.hongtaeho.app.watch

import android.content.Intent
import android.net.Uri
import android.util.Base64
import androidx.wear.remote.interactions.RemoteActivityHelper
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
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
        active = WeakReference(context)
        PhoneWatchDataService.retry(context)
    }
    override fun invalidate() { active = null; super.invalidate() }

    @ReactMethod fun showPhoneRun(snapshot: ReadableMap, launch: Boolean, promise: Promise) {
        val value = JSONObject(snapshot.toHashMap())
        work(promise) {
            val owner = WatchStore(context).read("owner")?.optString("ownerUserId")
            if (!owner.isNullOrEmpty() && owner == value.optString("ownerUserId")) {
                WatchTransport.put(context, "/phone-run", value)
                if (launch) {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("${context.packageName}://phone-run"))
                        .addCategory(Intent.CATEGORY_BROWSABLE)
                    RemoteActivityHelper(context, WatchTransport.executor).startRemoteActivity(intent, null)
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
    companion object {
        private var active: WeakReference<ReactApplicationContext>? = null
        fun notifyPending() {
            active?.get()?.let { context ->
                if (context.hasActiveReactInstance()) context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("watchSyncPendingRecords", null)
            }
        }
        fun notifyStopped(jobRunId: String) {
            active?.get()?.let { context ->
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
