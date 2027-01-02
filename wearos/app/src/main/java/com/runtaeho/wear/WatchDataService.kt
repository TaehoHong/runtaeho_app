package com.runtaeho.wear

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.os.SystemClock
import android.util.Base64
import android.util.Log
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.*
import com.runtaeho.watchsync.AvatarSheet
import com.runtaeho.watchsync.WatchRecords
import com.runtaeho.watchsync.WatchStore
import com.runtaeho.watchsync.WatchTransport
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class WatchDataService : WearableListenerService() {
    override fun onMessageReceived(event: MessageEvent) {
        if (event.path != WatchTransport.LIVE) return
        val message = runCatching { JSONObject(String(event.data)) }.getOrNull() ?: return
        val snapshot = message.optJSONObject("phoneRun")
        val owner = WatchStore(this).read("owner")?.optString("ownerUserId") ?: return
        if ((owner.toLongOrNull() ?: 0) <= 0 || (snapshot ?: message).optString("ownerUserId") != owner) return
        android.os.Handler(mainLooper).post {
            if (snapshot != null) {
                updatePhone(snapshot)
                return@post
            }
            val id = message.optString("sessionId")
            val sent = message.optLong("updatedAtMs")
            if (!id.matches(Regex("[0-9a-f-]{36}")) || sent <= lastCommand ||
                sent !in (System.currentTimeMillis() - 10000)..(System.currentTimeMillis() + 5000)) return@post
            val store = WatchStore(this)
            if (store.read("owner")?.optString("ownerUserId") != owner) return@post
            lastCommand = sent
            val action = message.optString("action")
            val request = RemoteRunStart.Request(owner, id, event.sourceNodeId)
            if (action == "cancel") {
                cancelPreparation(request)
                return@post
            }
            if (action == "stop" && onControl == null) {
                val active = store.recoverActive() ?: return@post
                if (!RunRecovery.requestStop(active, owner, id)) return@post
                store.write("active", active)
                phoneNode = event.sourceNodeId
                wakeRecovery()
                return@post
            }
            if (action == "prepare" || action == "start") {
                val active = store.read("active")
                if (active != null) {
                    if (!RunRecovery.canControl(active, owner)) {
                        reply(this, request, "unavailable")
                        return@post
                    }
                    // Only the service's next measured snapshot can acknowledge an existing run.
                    phoneNode = event.sourceNodeId
                    if (onControl == null) wakeRecovery()
                    return@post
                }
                if (remote.retired(request)) return@post
                val now = SystemClock.elapsedRealtime()
                if (action == "prepare") {
                    if (!remote.prepare(request, now)) return@post
                    if (remote.ready && onControl != null) reply(this, request, "ready")
                    else retryPreparation(this)
                    return@post
                }
                if (phoneActive(request.owner)) {
                    cancelPreparation(request)
                    reply(this, request, "cancelled")
                    return@post
                }
                if (onControl == null || !remote.consume(request, now)) {
                    reply(this, request, "needsPrepare")
                    return@post
                }
            }
            phoneNode = event.sourceNodeId
            onControl?.invoke(message)
        }
    }

    private fun wakeRecovery() {
        try { startForegroundService(Intent(this, RunService::class.java).setAction("RECOVER")) }
        catch (_: IllegalStateException) { Log.w("WatchSync", "Watch recovery waits for foreground") }
        catch (_: SecurityException) { Log.w("WatchSync", "Watch recovery waits for permission") }
    }

    override fun onDataChanged(events: DataEventBuffer) {
        val items = events.filter { it.type == DataEvent.TYPE_CHANGED }.map { it.dataItem.freeze() }
        WatchTransport.executor.execute {
            items.forEach { item ->
                if (item.uri.path == WatchTransport.ROOT + "/owner" || item.uri.path == WatchTransport.ROOT + "/phone-run") {
                    // An older callback may be queued behind a scan or a newer account change.
                    try {
                        Tasks.await(Wearable.getDataClient(this).getDataItem(item.uri), 30, TimeUnit.SECONDS)
                            ?.let { receive(applicationContext, it) }
                    } catch (_: Exception) { Log.w("WatchSync", "Owner refresh deferred") }
                } else receive(applicationContext, item)
            }
            if (items.any { it.uri.path != WatchTransport.ROOT + "/phone-run" }) publish(applicationContext)
        }
    }
    override fun onPeerConnected(peer: Node) { reconnect() }
    override fun onCapabilityChanged(info: CapabilityInfo) {
        if (info.nodes.isEmpty()) retry(applicationContext) else reconnect()
    }

    private fun reconnect() {
        retry(applicationContext)
        android.os.Handler(mainLooper).post {
            if (onControl != null || checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED)
                return@post
            val store = WatchStore(this)
            val active = store.recoverActive() ?: return@post
            if (RunRecovery.canControl(active, store.read("owner")?.optString("ownerUserId"))) wakeRecovery()
        }
    }

    companion object {
        internal val remote = RemoteRunStart()
        var onControl: ((JSONObject) -> Unit)? = null
        var onOwnerChanged: (() -> Unit)? = null
        private var lastCommand = 0L
        private var phoneNode: String? = null
        private fun cancelPreparation(request: RemoteRunStart.Request) {
            if (remote.cancel(request)) onControl?.invoke(JSONObject().put("action", "cancel"))
        }

        internal fun reply(context: Context, request: RemoteRunStart.Request, state: String) {
            val message = JSONObject().put("ownerUserId", request.owner).put("sessionId", request.id)
                .put("state", state).put("updatedAtMs", System.currentTimeMillis())
            WatchTransport.sendLive(context, message, request.node)
        }

        internal fun phoneActive(owner: String): Boolean {
            val phone = phoneRun?.let { RunMetricDisplay.phoneSummary(it, owner, System.currentTimeMillis()) }
            return phone != null && phone.optString("state") != "finished"
        }

        // The phone's remote launch and prepare can arrive in either order. Android may
        // refuse the service launch until the activity is visible. Never queue a start.
        fun retryPreparation(context: Context) {
            val request = remote.current(SystemClock.elapsedRealtime()) ?: return
            val store = WatchStore(context)
            if (request.owner != store.read("owner")?.optString("ownerUserId")) {
                cancelPreparation(request)
                return
            }
            if (context.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED ||
                phoneActive(request.owner) ||
                listOf("pending-", "receipt-", "unmeasured-", "clock-error-").any { store.read(it + request.id) != null }) {
                cancelPreparation(request)
                reply(context, request, "unavailable")
                return
            }
            try {
                context.startForegroundService(Intent(context, RunService::class.java).setAction("PREPARE"))
            } catch (_: IllegalStateException) {
                Log.w("WatchSync", "Foreground service launch deferred")
            } catch (_: SecurityException) {
                Log.w("WatchSync", "Foreground permissions deferred")
            }
        }
        fun send(context: Context, message: JSONObject, done: (Boolean) -> Unit = {}) {
            WatchTransport.sendLive(context, message.put("updatedAtMs", System.currentTimeMillis()), phoneNode, done)
        }
        @Synchronized private fun updatePhone(value: JSONObject) {
            if (value.optLong("updatedAtMs") >= (phoneRun?.optLong("updatedAtMs") ?: 0)) phoneRun = value
        }
        @Volatile var phoneRun: JSONObject? = null
            private set
        data class Avatar(val owner: String, val bitmap: Bitmap, val digest: String? = null)
        @Volatile var avatar: Avatar? = null
            private set

        fun retry(context: Context) {
            WatchTransport.executor.execute {
                if (avatar == null) restoreAvatar(context)
                try { WatchTransport.scan(context) { receive(context, it) } }
                catch (_: Exception) { Log.w("WatchSync", "Watch Data Layer scan deferred") }
                publish(context)
            }
        }
        private fun restoreAvatar(context: Context) {
            // Restore before contacting Play Services so offline starts show the cached outfit.
            try {
                val owner = WatchStore(context).read("owner") ?: return
                if (owner.isNull("ownerUserId") || owner.isNull("avatar")) return
                val png = Base64.decode(owner.getString("avatar"), Base64.DEFAULT)
                avatar = Avatar(owner.getString("ownerUserId"), AvatarSheet.decode(png))
            } catch (_: Exception) { Log.w("WatchSync", "Cached avatar unavailable") }
        }

        private fun receiveOwner(context: Context, store: WatchStore, item: DataItem) {
            val owner = WatchTransport.read(context, item) ?: return
            val userId = if (owner.isNull("ownerUserId")) null else owner.getString("ownerUserId")
            store.setOwner(userId)
            android.os.Handler(context.mainLooper).post {
                onOwnerChanged?.invoke()
                val pending = remote.current(SystemClock.elapsedRealtime())
                if (pending != null && pending.owner != store.read("owner")?.optString("ownerUserId")) {
                    cancelPreparation(pending)
                }
            }
            if (avatar?.owner != userId) avatar = null
            if (userId == null) return
            val asset = DataMapItem.fromDataItem(item).dataMap.getAsset("avatar")
            if (asset == null) {
                store.setAvatar(userId, null)
                avatar = null
                return
            }
            if (asset.digest != null && avatar?.digest == asset.digest) return
            val png = WatchTransport.readAsset(context, asset, AvatarSheet.MAX_BYTES)
            val encoded = Base64.encodeToString(png, Base64.NO_WRAP)
            val bitmap = AvatarSheet.decode(png)
            store.setAvatar(userId, encoded)
            avatar = Avatar(userId, bitmap, asset.digest)
        }

        private fun receive(context: Context, item: DataItem) {
            try {
                val path = item.uri.path.orEmpty()
                val store = WatchStore(context)
                if (path == WatchTransport.ROOT + "/owner") {
                    receiveOwner(context, store, item)
                } else if (path == WatchTransport.ROOT + "/phone-run") {
                    val latest = WatchTransport.read(context, item) ?: return
                    updatePhone(latest)
                } else if (path.startsWith(WatchTransport.ROOT + "/ack/")) {
                    val ack = WatchTransport.read(context, item) ?: return
                    val id = ack.optString("sessionId")
                    if (!id.matches(Regex("[0-9a-f-]{36}")) || item.uri.lastPathSegment != id) return
                    val record = store.read("pending-$id") ?: store.read("receipt-$id") ?: return
                    if (WatchRecords.sameRecord(record, ack)) {
                        store.acknowledgePending(ack)
                        Wearable.getDataClient(context).deleteDataItems(android.net.Uri.parse("wear://*/" +
                            (WatchTransport.ROOT + "/record/$id").trimStart('/')), DataClient.FILTER_LITERAL)
                            .addOnFailureListener { Log.w("WatchSync", "Acknowledged DataItem cleanup deferred") }
                    }
                }
            } catch (_: Exception) { Log.w("WatchSync", "Watch receive deferred") }
        }
        private fun publish(context: Context) {
            try {
                val store = WatchStore(context)
                val owner = store.read("owner")?.optString("ownerUserId")
                store.entries("pending-").filter { RunRecovery.canControl(it, owner) }.forEach {
                    WatchTransport.put(context, "/record/" + it.getString("sessionId"), it, true)
                }
            } catch (_: Exception) { Log.w("WatchSync", "Watch outbox retained for retry") }
        }
    }
}
