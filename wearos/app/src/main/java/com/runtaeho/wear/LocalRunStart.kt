package com.runtaeho.wear

/** Main thread only. A passive warm-up never grants permission to start a run. */
internal class LocalRunStart {
    private enum class Phase { IDLE, REQUESTED, COUNTDOWN, STARTING }
    private var phase = Phase.IDLE
    private var owner: String? = null
    private var expiresAt = 0L
    val committing get() = phase == Phase.STARTING
    val requested get() = phase == Phase.REQUESTED

    fun enter(user: String, now: Long) {
        if (current(now) != null) return
        owner = user
        expiresAt = now + 10_000L
    }

    fun current(now: Long): String? {
        if (now >= expiresAt) reset()
        return owner
    }

    fun request(user: String, now: Long): Boolean {
        current(now)
        if (phase != Phase.IDLE) return false
        owner = user
        phase = Phase.REQUESTED
        expiresAt = now + 5_000L
        return true
    }

    fun ready(user: String): Boolean {
        if (!requested || owner != user) return false
        phase = Phase.COUNTDOWN
        expiresAt = Long.MAX_VALUE
        return true
    }

    fun commit(user: String): Boolean {
        if (phase != Phase.COUNTDOWN || owner != user) return false
        phase = Phase.STARTING
        return true
    }

    fun active(user: String): Boolean {
        if (!committing || owner != user) return false
        reset()
        return true
    }

    fun leave() {
        if (!committing) reset()
    }

    fun reset() {
        phase = Phase.IDLE
        owner = null
        expiresAt = 0L
    }
}
