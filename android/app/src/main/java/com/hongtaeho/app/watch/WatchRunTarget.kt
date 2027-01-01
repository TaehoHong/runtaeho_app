package com.hongtaeho.app.watch

/** One phone start must wake and control the same watch, even across reconnects. */
internal class WatchRunTarget(val sessionId: String) {
    var nodeId: String? = null
        private set
    private var launched = false
    private var reachable = false

    fun forSession(id: String) = takeIf { id == sessionId }

    fun reconnected(nodes: Set<String>): Boolean {
        val online = nodeId?.let { it in nodes } ?: nodes.isNotEmpty()
        val restored = online && !reachable
        reachable = online
        return restored
    }

    fun select(connected: Map<String, Boolean>, advertised: Set<String>): String? {
        // Discovery callbacks can race a retry. Only the first successful lookup may send.
        if (nodeId != null) return null
        nodeId = connected.keys.singleOrNull() ?: connected.keys.filter { it in advertised }
            .minWithOrNull(compareByDescending<String> { connected[it] == true }.thenBy { it })
        reachable = nodeId != null
        return nodeId
    }

    fun claimLaunch(): Boolean {
        if (launched || nodeId == null) return false
        launched = true
        return true
    }

    fun rearmLaunch() { launched = false }
}
