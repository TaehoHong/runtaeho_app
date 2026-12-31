package com.runtaeho.watchsync

import android.content.Context
import android.util.Base64
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.*
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

object WatchTransport {
    const val ROOT = "/runtaeho/watch/v1"
    val executor = Executors.newSingleThreadExecutor()

    const val LIVE = "$ROOT/live"

    // Live traffic must not queue behind a durable record or avatar transfer.
    fun sendLive(context: Context, message: JSONObject, target: String? = null, done: (Boolean) -> Unit = {}) {
        val bytes = message.toString().toByteArray()
        Wearable.getNodeClient(context).connectedNodes.addOnSuccessListener { nodes ->
            val node = nodes.filter { target == null || it.id == target }
                .sortedWith(compareByDescending<Node> { it.isNearby }.thenBy { it.id }).firstOrNull()
            if (node == null) done(false)
            else Wearable.getMessageClient(context).sendMessage(node.id, LIVE, bytes)
                .addOnCompleteListener { done(it.isSuccessful) }
        }.addOnFailureListener { done(false) }
    }

    fun put(context: Context, path: String, value: JSONObject, asset: Boolean = false) {
        val request = PutDataMapRequest.create(ROOT + path)
        if (asset) request.dataMap.putAsset("record", Asset.createFromBytes(value.toString().toByteArray()))
        else request.dataMap.putString("json", value.toString())
        Tasks.await(Wearable.getDataClient(context).putDataItem(request.asPutDataRequest().setUrgent()), 30, TimeUnit.SECONDS)
    }

    fun putOwner(context: Context, owner: JSONObject) {
        val request = PutDataMapRequest.create("$ROOT/owner")
        val metadata = JSONObject().put("ownerUserId", owner.get("ownerUserId"))
        request.dataMap.putString("json", metadata.toString())
        if (!owner.isNull("avatar")) {
            request.dataMap.putAsset("avatar", Asset.createFromBytes(Base64.decode(owner.getString("avatar"), Base64.DEFAULT)))
        }
        Tasks.await(Wearable.getDataClient(context).putDataItem(request.asPutDataRequest().setUrgent()), 30, TimeUnit.SECONDS)
    }

    fun readAsset(context: Context, asset: Asset, limit: Int): ByteArray {
        val response = Tasks.await(Wearable.getDataClient(context).getFdForAsset(asset), 30, TimeUnit.SECONDS)
        return response.inputStream.use { it.readBytesBounded(limit) }
    }

    fun read(context: Context, item: DataItem): JSONObject? {
        val map = DataMapItem.fromDataItem(item).dataMap
        val asset = map.getAsset("record")
        return if (asset != null) JSONObject(String(readAsset(context, asset, 32 * 1024 * 1024), Charsets.UTF_8))
        else map.getString("json")?.let(::JSONObject)
    }

    private fun java.io.InputStream.readBytesBounded(limit: Int): ByteArray {
        val output = java.io.ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        while (true) {
            val count = read(buffer)
            if (count == -1) break
            require(output.size() + count <= limit) { "Watch asset exceeds size limit" }
            output.write(buffer, 0, count)
        }
        return output.toByteArray()
    }

    fun scan(context: Context, consume: (DataItem) -> Unit) {
        Tasks.await(Wearable.getDataClient(context).dataItems, 30, TimeUnit.SECONDS).use { items ->
            items.forEach(consume)
        }
    }
}
