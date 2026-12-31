package com.runtaeho.wear

import android.content.Context
import android.graphics.Bitmap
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
        if ((snapshot ?: message).optString("ownerUserId") != owner) return
        android.os.Handler(mainLooper).post {
            if (snapshot != null) {
                updatePhone(snapshot)
                return@post
            }
            val id = message.optString("sessionId")
            val sent = message.optLong("updatedAtMs")
            if (!id.matches(Regex("[0-9a-f-]{36}")) || sent <= lastCommand ||
                sent !in (System.currentTimeMillis() - 10000)..(System.currentTimeMillis() + 5000)) return@post
            lastCommand = sent
            phoneNode = event.sourceNodeId
            val action = message.optString("action")
            if (action == "prepare" || action == "start") {
                if (WatchStore(this).read("active") == null) onStartRequest?.invoke(message)
            } else onControl?.invoke(message)
        }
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
    override fun onPeerConnected(peer: Node) { retry(applicationContext) }
    override fun onCapabilityChanged(info: CapabilityInfo) { retry(applicationContext) }
    companion object {
        var onStartRequest: ((JSONObject) -> Unit)? = null
        var onControl: ((JSONObject) -> Unit)? = null
        private var lastCommand = 0L
        private var phoneNode: String? = null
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
                WatchStore(context).entries("pending-").forEach {
                    WatchTransport.put(context, "/record/" + it.getString("sessionId"), it, true)
                }
            } catch (_: Exception) { Log.w("WatchSync", "Watch outbox retained for retry") }
        }
    }
}
