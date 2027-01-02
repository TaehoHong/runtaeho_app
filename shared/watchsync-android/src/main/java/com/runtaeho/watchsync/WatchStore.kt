package com.runtaeho.watchsync

import android.content.Context
import android.system.Os
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

/** Private, backup-excluded files. fsync before atomic replacement survives process loss. */
class WatchStore(private val directory: File, private val replace: (File, File) -> Unit) {
    constructor(context: Context) : this(File(context.noBackupFilesDir, "watch-sync-v1"),
        { from, to -> Os.rename(from.absolutePath, to.absolutePath) })
    init { check(directory.isDirectory || directory.mkdirs()) { "Cannot create watch storage" } }

    fun read(key: String): JSONObject? = synchronized(lock) {
        val file = file(key)
        if (!file.exists()) null else JSONObject(file.readText())
    }
    fun write(key: String, value: JSONObject) = synchronized(lock) {
        val target = file(key)
        val temporary = File(directory, "$key.new")
        FileOutputStream(temporary).use { stream ->
            stream.write(value.toString().toByteArray(Charsets.UTF_8))
            stream.fd.sync()
        }
        replace(temporary, target)
        Unit
    }
    fun remove(key: String) = synchronized(lock) {
        val target = file(key)
        check(!target.exists() || target.delete()) { "Cannot remove watch record" }
    }
    fun entries(prefix: String): List<JSONObject> = synchronized(lock) {
        directory.listFiles().orEmpty().filter { it.name.startsWith(prefix) && it.name.endsWith(".json") }
            .mapNotNull { read(it.name.removeSuffix(".json")) }
    }
    // One atomic snapshot prevents a new owner from inheriting a previous sheet.
    fun setOwner(userId: String?) = synchronized(lock) {
        require(userId == null || userId.toLongOrNull()?.let { it > 0 } == true) { "Invalid owner" }
        val current = read("owner")
        val previous = current?.takeUnless { it.isNull("ownerUserId") }?.getString("ownerUserId")
        if (current == null || previous != userId) {
            write("owner", JSONObject().put("ownerUserId", userId ?: JSONObject.NULL))
        }
    }
    fun setAvatar(userId: String, pngBase64: String?): Boolean = synchronized(lock) {
        val owner = requireNotNull(read("owner"))
        require(!owner.isNull("ownerUserId") && owner.getString("ownerUserId") == userId) { "Avatar owner changed" }
        if (owner.optString("avatar", "") == pngBase64.orEmpty()) return@synchronized false
        write("owner", owner.put("avatar", pngBase64))
        true
    }
    fun retainIncoming(record: JSONObject): Boolean = synchronized(lock) {
        val id = record.getString("sessionId")
        if (read("ack-$id")?.let { WatchRecords.sameRecord(record, it) } == true || read("inbox-$id") != null) false
        else { write("inbox-$id", record); true }
    }
    fun acknowledgeIncoming(ack: JSONObject) = synchronized(lock) {
        val id = ack.getString("sessionId")
        val record = read("inbox-$id") ?: return@synchronized
        require(WatchRecords.sameRecord(record, ack)) { "Acknowledgement mismatch" }
        write("ack-$id", ack)
        remove("inbox-$id")
    }
    // Inspect and remove a superseded checkpoint under the same lock as finalization and ACKs.
    fun recoverActive(): JSONObject? = synchronized(lock) {
        val active = read("active") ?: return@synchronized null
        val id = active.getString("sessionId")
        if (read("pending-$id")?.let { WatchRecords.sameIdentity(active, it) } == true ||
            read("receipt-$id")?.let { WatchRecords.sameRecord(active, it) } == true) {
            remove("active")
            return@synchronized null
        }
        active
    }
    // Publish the complete payload before releasing the active slot. An ACK cannot race the summary write.
    fun finalizePending(payload: JSONObject, status: JSONObject) = synchronized(lock) {
        val id = payload.getString("sessionId")
        val active = requireNotNull(read("active"))
        require(WatchRecords.sameIdentity(active, payload) && status.getString("completedSessionId") == id &&
            status.optString("ownerUserId") == payload.optString("ownerUserId")) { "Completion mismatch" }
        val receipt = read("receipt-$id")
        if (receipt == null) {
            val pending = read("pending-$id")
            if (pending == null) write("pending-$id", payload)
            else require(WatchRecords.sameIdentity(pending, payload)) { "Pending record mismatch" }
            write("status", status)
        } else require(WatchRecords.sameRecord(payload, receipt)) { "Receipt mismatch" }
        remove("active")
    }
    fun acknowledgePending(ack: JSONObject): Boolean = synchronized(lock) {
        val id = ack.getString("sessionId")
        val record = read("pending-$id") ?: return@synchronized false
        if (!WatchRecords.sameRecord(record, ack)) return@synchronized false
        write("receipt-$id", ack)
        val status = read("status")
        if (status?.optString("completedSessionId") == id &&
            status.optString("ownerUserId") == ack.optString("ownerUserId")) remove("status")
        // A restart between the pending write and active cleanup can leave both copies.
        if (read("active")?.let { WatchRecords.sameRecord(it, ack) } == true) remove("active")
        remove("pending-$id")
        true
    }
    fun archiveUnmeasured(record: JSONObject) = synchronized(lock) {
        write("unmeasured-" + record.getString("sessionId"), record)
        remove("active")
    }
    fun archiveClockError(record: JSONObject) = synchronized(lock) {
        write("clock-error-" + record.getString("sessionId"), record.put("archiveReason", "CLOCK_ANOMALY"))
        remove("active")
    }
    private fun file(key: String): File {
        require(key.matches(Regex("[A-Za-z0-9-]+"))) { "Invalid watch storage key" }
        return File(directory, "$key.json")
    }
    companion object { private val lock = Any() }
}
