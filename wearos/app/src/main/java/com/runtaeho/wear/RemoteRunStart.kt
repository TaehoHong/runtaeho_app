package com.runtaeho.wear

/** Main-thread handshake. Losing the process requires a fresh prepare, never a deferred start. */
internal class RemoteRunStart {
    data class Request(val owner: String, val id: String, val node: String)

    private var pending: Request? = null
    private var expiresAt = 0L
    var ready = false
        private set
    private var retiredId: String? = null

    fun current(now: Long): Request? {
        if (now >= expiresAt) {
            pending = null
            ready = false
        }
        return pending
    }

    fun retired(request: Request) = retiredId == request.id

    fun prepare(request: Request, now: Long): Boolean {
        if (retired(request)) return false
        if (current(now)?.id == request.id) return pending == request
        pending = request
        ready = false
        expiresAt = now + PREPARE_MS
        return true
    }

    fun markReady(owner: String?, now: Long): Request? {
        val request = current(now) ?: return null
        if (owner != request.owner) {
            cancel(request)
            return null
        }
        if (!ready) expiresAt = now + COUNTDOWN_MS + START_RETRY_MS
        ready = true
        return request
    }

    fun consume(request: Request, now: Long): Boolean {
        if (!ready || current(now) != request) return false
        cancel(request)
        return true
    }

    fun cancel(request: Request): Boolean {
        if (pending != request) return false
        pending = null
        ready = false
        retiredId = request.id
        return true
    }

    companion object {
        private const val PREPARE_MS = 5000L
        private const val COUNTDOWN_MS = 3000L
        private const val START_RETRY_MS = 8000L
    }
}
