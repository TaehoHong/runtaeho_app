package com.hongtaeho.app.watch;

import java.util.Map;
import java.util.Set;

public final class WatchRunTargetTests {
    public static void main(String[] args) {
        WatchRunTarget run = new WatchRunTarget("first");
        check(run.select(Map.of(), Set.of()) == null, "offline watch waits for reconnect");
        check(!run.reconnected(Set.of()), "no retry while all watches are offline");
        check(run.reconnected(Set.of("watch")), "first online watch immediately resumes pending discovery");
        check("watch".equals(run.select(Map.of("watch", true), Set.of())), "single connected watch before capability sync");
        check(!run.reconnected(Set.of("watch", "other")), "adding another watch cannot retrigger an active start");
        check(!run.reconnected(Set.of("other")), "disconnecting the selected watch never switches targets");
        check(run.reconnected(Set.of("watch", "other")), "selected watch recovered before the next timer tick");
        check(!run.reconnected(Set.of("watch")), "a duplicate capabilities update does not retrigger recovery");
        check(run.claimLaunch(), "first prepare wakes the selected watch");
        check(!run.claimLaunch(), "command retries do not reopen a launching or active watch");
        run.rearmLaunch();
        check(run.claimLaunch(), "OS launch error allows the next prepare to wake the watch");
        run.rearmLaunch();
        check(run.select(Map.of("other", true), Set.of("other")) == null, "late discovery cannot relaunch a committed watch");
        check("watch".equals(run.forSession("first").getNodeId()), "matching start and control stay on target");
        check(run.forSession("second") == null, "next session cannot reuse this watch implicitly");

        WatchRunTarget multiple = new WatchRunTarget("second");
        Map<String, Boolean> peers = Map.of("a", true, "b", true, "c", false);
        check(multiple.select(peers, Set.of()) == null, "no broadcast when the app is unknown on multiple watches");
        check("b".equals(multiple.select(peers, Set.of("b", "c"))), "prefer nearby watch advertising the app");
        check("a".equals(new WatchRunTarget("third").select(peers, Set.of("b", "a"))), "deterministic tie between nearby watches");
        System.out.println("WatchRunTargetTests passed");
    }

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }
}
