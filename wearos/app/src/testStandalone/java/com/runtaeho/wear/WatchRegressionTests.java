package com.runtaeho.wear;

import com.runtaeho.watchsync.WatchStore;
import com.runtaeho.watchsync.WatchRecords;
import org.json.JSONObject;
import org.json.JSONArray;
import java.nio.file.Files;
import java.io.File;

/** Host regression harness: real filesystem, production store/rules, no SDK mocks. */
public final class WatchRegressionTests {
    private static final String ID = "95eb5600-38e0-489b-bf44-8bdf27187bee";
    private static int passed;
    public static void main(String[] args) throws Exception {
        checkRemoteStart();
        ExerciseGps gps = ExerciseGps.INSTANCE;
        check(!gps.enabled(false, true, () -> { throw new AssertionError("queried GPS without fine location"); }),
            "denied, approximate or revoked location keeps sensor recording available");
        check(!gps.enabled(true, false, () -> { throw new AssertionError("queried GPS without a location service"); }),
            "failed location foreground promotion leaves the health service usable");
        check(!gps.enabled(true, true, () -> false), "disabled GPS uses sensor distance");
        check(!gps.enabled(true, true, () -> { throw new SecurityException(); }),
            "permission loss during the provider check falls back to sensors");
        check(!gps.enabled(true, true, () -> { throw new IllegalArgumentException(); }),
            "missing provider does not abort exercise startup");
        check(gps.enabled(true, true, () -> true), "a new outdoor run enables Health Services GPS");
        JSONObject intervals = new JSONObject().put("startTimestamp", 1000).put("items", new JSONArray())
            .put("durationMs", 150000).put("distance", 500).put("lastMeasuredTime", 1150000)
            .put("heartRateSum", 260.0).put("heartRateCount", 2).put("cadenceSum", 320.0).put("cadenceCount", 2);
        WatchRecords.INSTANCE.captureInterval(intervals, false);
        intervals.put("durationMs", 300000).put("distance", 1000).put("lastMeasuredTime", 1300000)
            .put("heartRateSum", 560.0).put("heartRateCount", 4).put("cadenceSum", 680.0).put("cadenceCount", 4);
        WatchRecords.INSTANCE.captureInterval(intervals, true);
        check(intervals.getJSONArray("items").getJSONObject(0).getInt("heartRate") == 130, "first interval keeps measured heart rate");
        check(intervals.getJSONArray("items").getJSONObject(1).getInt("heartRate") == 150, "second interval excludes earlier heart samples");
        check(intervals.getJSONArray("items").getJSONObject(1).getInt("cadence") == 180, "second interval excludes earlier cadence samples");
        JSONObject fractional = new JSONObject().put("startTimestamp", 1000).put("items", new JSONArray())
            .put("durationMs", 10900).put("distance", 30).put("lastMeasuredTime", 1011100);
        WatchRecords.INSTANCE.captureInterval(fractional, false);
        fractional.put("durationMs", 18100).put("distance", 50).put("lastMeasuredTime", 1018300)
            .put("endTimestamp", 1018).put("durationSec", 18).put("gpsPoints", new JSONArray());
        WatchRecords.INSTANCE.captureInterval(fractional, true);
        JSONArray segments = fractional.getJSONArray("items");
        check(segments.getJSONObject(0).getLong("endTimestamp") == 1010 &&
            segments.getJSONObject(1).getLong("startTimestamp") == 1010 &&
            segments.getJSONObject(1).getLong("endTimestamp") == 1018 &&
            segments.getJSONObject(0).getLong("durationSec") == 10 &&
            segments.getJSONObject(1).getLong("durationSec") == 8 &&
            WatchRecords.INSTANCE.validTimeline(fractional), "fractional seconds preserve all active time across adjacent intervals");
        segments.getJSONObject(0).put("endTimestamp", 1012);
        segments.getJSONObject(1).put("startTimestamp", 1012);
        WatchRecords.INSTANCE.captureInterval(fractional, true);
        check(!WatchRecords.INSTANCE.validTimeline(fractional) && segments.getJSONObject(0).getLong("endTimestamp") == 1012,
            "clock errors larger than a rounding second remain quarantined");
        check(ActiveTime.milliseconds(12000, 100000, 105000, true) == 17000, "active extrapolates checkpoint");
        check(ActiveTime.milliseconds(12000, 100000, 900000, false) == 12000, "pause/recovery excludes gap");
        check(ActiveTime.milliseconds(12000, 100000, 95000, true) == 12000, "clock rollback cannot subtract recorded time");
        File root = Files.createTempDirectory("watch-regression-").toFile();
        try {
            WatchStore store = newStore(root);
            store.setOwner("11");
            check(store.setAvatar("11", "sheet-a"), "first sheet is saved");
            store.setOwner("11");
            check(!newStore(root).setAvatar("11", "sheet-a"), "same owner and repeated sheet survive restart without a rewrite");
            store.setOwner("22");
            check(!store.read("owner").has("avatar"), "switch clears previous sheet");
            boolean staleSheetRejected = false;
            try { store.setAvatar("11", "late-sheet"); } catch (IllegalArgumentException expected) { staleSheetRejected = true; }
            check(staleSheetRejected && !store.read("owner").has("avatar"), "late sheet cannot replace new account");
            store.setAvatar("22", "sheet-b");
            store.setOwner(null);
            check(newStore(root).read("owner").isNull("ownerUserId") && !store.read("owner").has("avatar"), "logout clears persisted sheet");
            JSONObject original = record();
            check(store.retainIncoming(original), "new inbox record retained");
            store.write("owner", new JSONObject().put("ownerUserId", 22));
            WatchStore restarted = newStore(root);
            check(restarted.read("inbox-" + ID).getLong("ownerUserId") == 11, "account switch and restart never reassign record");
            JSONObject duplicate = record().put("ownerUserId", 22).put("distance", 9999);
            check(!restarted.retainIncoming(duplicate), "duplicate does not overwrite first receipt");
            check(restarted.read("inbox-" + ID).getInt("distance") == 1500, "first immutable payload remains");
            JSONObject wrongOwner = ack().put("ownerUserId", "22");
            boolean rejected = false;
            try { restarted.acknowledgeIncoming(wrongOwner); } catch (IllegalArgumentException expected) { rejected = true; }
            check(rejected && restarted.read("inbox-" + ID) != null, "wrong owner ack rejected without deletion");
            JSONObject status = new JSONObject().put("completedSessionId", ID).put("ownerUserId", 11).put("distance", 1500);
            restarted.write("active", original);
            restarted.finalizePending(original, status);
            check(restarted.read("active") == null && restarted.read("pending-" + ID).getInt("distance") == 1500,
                "completion preserves a durable payload before releasing the active slot");
            check(!restarted.acknowledgePending(wrongOwner), "watch ignores stale owner acknowledgement");
            check(!restarted.acknowledgePending(ack().put("source", "APPLE_WATCH")), "watch ignores wrong source acknowledgement");
            File failedAck = new File(root, "ack-" + ID + ".new");
            failedAck.mkdir();
            boolean ackFailed = false;
            try { restarted.acknowledgeIncoming(ack()); } catch (Exception expected) { ackFailed = true; }
            check(ackFailed && restarted.read("inbox-" + ID) != null, "ack storage failure never deletes incoming record");
            failedAck.delete();
            restarted.acknowledgeIncoming(ack());
            WatchStore afterAck = newStore(root);
            check(afterAck.read("inbox-" + ID) == null && afterAck.read("ack-" + ID).getString("runningRecordId").equals("789"), "server ack persists across restart before inbox clear");
            check(!afterAck.retainIncoming(original), "lost ack redelivery never recreates inbox");
            afterAck.write("active", original);
            afterAck.write("status", status);
            check(afterAck.acknowledgePending(ack()), "matching server ack clears watch outbox");
            check(afterAck.read("status") == null, "server ack erases the matching durable completion summary");
            check(afterAck.read("active") == null, "server ack clears an interrupted finalization for the same run");
            check(!afterAck.acknowledgePending(ack()), "unknown or repeated ack ignored");
            check(newStore(root).read("receipt-" + ID) != null, "watch receipt durable after restart");
            store.write("active", original);
            store.archiveUnmeasured(original);
            check(newStore(root).read("active") == null && store.read("unmeasured-" + ID) != null, "failed unmeasured run preserved and active slot released");
            store.write("checkpoint", new JSONObject().put("durationMs", 12000).put("state", "PAUSED"));
            Files.writeString(new File(root, "checkpoint.new").toPath(), "{interrupted");
            check(newStore(root).read("checkpoint").getLong("durationMs") == 12000, "interrupted replacement preserves committed checkpoint");
            check(newStore(root).entries("checkpoint").size() == 1, "incomplete temporary file never enumerated as record");
            new File(root, "checkpoint.new").delete();
            new File(root, "checkpoint.new").mkdir();
            boolean failed = false;
            try { store.write("checkpoint", new JSONObject().put("durationMs", 99999)); } catch (Exception expected) { failed = true; }
            check(failed && store.read("checkpoint").getLong("durationMs") == 12000, "write failure propagates while preserving prior checkpoint");
            check(WatchRecords.INSTANCE.validRecord(record()), "canonical record accepted");
            check(!WatchRecords.INSTANCE.validRecord(record().put("ownerUserId", 11.5)), "fractional owner rejected");
            check(!WatchRecords.INSTANCE.validRecord(record().put("heartRate", 256)), "out of schema metric rejected");
            check(WatchRecords.INSTANCE.validRecord(record().put("durationSec", 0).put("distance", 0)), "measured zero run accepted");
            check(WatchRecords.INSTANCE.validTimeline(record()), "normal timeline accepted");
            check(!WatchRecords.INSTANCE.validTimeline(record().put("endTimestamp", 1699999999)), "clock rollback ending before start rejected");
            check(!WatchRecords.INSTANCE.validTimeline(record().put("endTimestamp", 1700000100)), "clock rollback active time beyond interval rejected");
            check(!WatchRecords.INSTANCE.validTimeline(record().put("gpsPoints", new JSONArray().put(new JSONObject().put("timestampMs", 1699999999999L)))), "route before start rejected");
            check(!WatchRecords.INSTANCE.validTimeline(record().put("gpsPoints", new JSONArray().put(new JSONObject().put("timestampMs", 1700000601000L)))), "route after end second rejected");
            check(!WatchRecords.INSTANCE.validTimeline(record().put("gpsPoints", new JSONArray()
                .put(new JSONObject().put("timestampMs", 1700000020000L))
                .put(new JSONObject().put("timestampMs", 1700000010000L)))), "out of order route rejected");
            check(WatchRecords.INSTANCE.validTimeline(record().put("gpsPoints", new JSONArray().put(new JSONObject().put("timestampMs", 1700000600999L)))), "end second millisecond boundary accepted");
            JSONObject clockError = record().put("endTimestamp", 1699999999);
            store.write("active", clockError);
            store.archiveClockError(clockError);
            WatchStore afterClockError = newStore(root);
            check(afterClockError.read("active") == null && afterClockError.read("pending-" + ID) == null, "clock error releases active slot without enqueue");
            check(afterClockError.read("clock-error-" + ID).getLong("endTimestamp") == 1699999999 &&
                afterClockError.read("clock-error-" + ID).getString("archiveReason").equals("CLOCK_ANOMALY"), "clock error preserves original timestamp and distinct reason");
            checkRecovery(new File(root, "recovery"));
            System.out.println("PASS: " + passed + " watch timing, ownership and durable storage assertions");
        } finally { delete(root); }
    }
    private static void checkRecovery(File root) throws Exception {
        WatchStore store = newStore(root);
        store.setOwner("11");
        JSONObject first = record().put("state", "ACTIVE").put("checkpointTime", 1700000000000L).put("durationMs", 0)
            .put("lastMeasuredTime", 1700000300000L).put("distance", 1500.25).put("calorie", 80)
            .put("lastHeartTime", 86400000L).put("lastCadenceTime", 86400000L)
            .put("requestPending", true).put("items", new JSONArray()).put("gpsPoints",
                new JSONArray().put(new JSONObject().put("timestampMs", 1700000299000L)));
        first.remove("endTimestamp");
        store.write("active", first);
        RunRecovery recovery = RunRecovery.INSTANCE;
        JSONObject run = newStore(root).recoverActive();
        JSONObject live = RunMetricDisplay.INSTANCE.snapshot(run, 1700000305000L);
        check(!live.has("interruptedAtMs") && !live.has("recoveryGaps") && live.optBoolean("distanceMeasured", true),
            "a surviving exercise with a measured distance has no missing interval on reconnection");
        JSONObject noDistance = new JSONObject(run.toString());
        noDistance.remove("distance");
        check(!RunMetricDisplay.INSTANCE.snapshot(noDistance, 1700000305000L).getBoolean("distanceMeasured") &&
            RunMetricDisplay.INSTANCE.snapshot(noDistance.put("distance", 0), 1700000305000L).optBoolean("distanceMeasured", true),
            "no Health Services distance sample and a real zero are distinguishable");
        recovery.interrupt(run, "11");
        JSONObject paused = RunMetricDisplay.INSTANCE.snapshot(run, 1700003900000L);
        check(paused.getString("state").equals("paused") && paused.getLong("elapsedSec") == 300,
            "power loss freezes at the last known active time, without counting an hour offline");
        check(paused.optLong("interruptedAtMs") == 1700000300000L && !paused.has("recoveryGaps"),
            "an interrupted active run advertises the precise start of the missing interval");
        JSONObject signedOut = new JSONObject(run.toString());
        check(recovery.interruptIfOwnerChanged(signedOut, null) && !signedOut.has("interruptedAtMs"),
            "changing accounts during recovery closes eligibility for a phone supplement");
        JSONObject mismatched = new JSONObject(first.toString());
        recovery.interrupt(mismatched, "22");
        check(!mismatched.has("interruptedAtMs"), "a reboot under a different account cannot request missing GPS");
        check(!run.getBoolean("requestPending") && !recovery.canControl(run, "22") && recovery.canControl(run, "11"),
            "stale in-flight controls cannot block recovery and only the original owner can act");
        check(recovery.lastMeasured(run) == 1700000300000L, "finishing without resuming uses the last measurement");
        JSONObject stopped = new JSONObject(first.toString()).put("finishRequested", true);
        recovery.interrupt(stopped, "11");
        check(!stopped.has("interruptedAtMs"), "an accepted stop cannot open a gap on reboot");
        JSONObject cold = new JSONObject(run.toString());
        check(!recovery.requestStop(cold, "22", ID) && !recovery.requestStop(cold, "11", "different") &&
            !cold.optBoolean("finishRequested"), "another owner or session cannot finalize a recovering exercise");
        check(recovery.requestStop(cold, "11", ID), "the original phone can finish before recovery completes");
        store.write("active", cold);
        check(newStore(root).recoverActive().getBoolean("finishRequested"),
            "a phone stop received during recovery survives a deferred foreground service launch");
        JSONObject reconnecting = newStore(root).recoverActive().put("state", "RECOVERING");
        check(!recovery.applyExerciseState(reconnecting, "TRANSITION"),
            "a stop waits while the recovered exercise is changing state");
        JSONObject pausing = new JSONObject(reconnecting.toString());
        check(recovery.applyExerciseState(reconnecting, "ACTIVE") && !recovery.applyExerciseState(reconnecting, "ACTIVE"),
            "an interrupted recovery dispatches the saved stop once when running");
        check(recovery.applyExerciseState(pausing, "PAUSED") && !recovery.applyExerciseState(pausing, "PAUSED"),
            "an interrupted recovery dispatches the saved stop once when paused");
        JSONObject failedResume = new JSONObject(run.toString());
        recovery.beginContinuation(failedResume, 1700003900000L, 7000);
        recovery.interrupt(failedResume, "11");
        check(failedResume.getLong("durationMs") == 300000 && failedResume.getDouble("distance") == 1500.25 &&
            !failedResume.getBoolean("requestPending") && recovery.lastMeasured(failedResume) == 1700000300000L,
            "a failed continuation remains finishable without any false activity or distance");
        recovery.interrupt(failedResume, "11");
        recovery.finishInterrupted(failedResume, 1700003900123L);
        JSONObject ended = record().put("endTimestamp", failedResume.getLong("endTimestamp"));
        recovery.copyTiming(failedResume, ended);
        JSONObject finished = RunMetricDisplay.INSTANCE.finishedSnapshot(failedResume, ended, 1700003900999L);
        check(ended.getLong("endTimestamp") == 1700000300L && ended.getLong("interruptedAtMs") == 1700000300000L &&
            ended.getLong("interruptedFinishMs") == 1700003900123L && !ended.has("recoveryGaps") &&
            finished.getLong("interruptedAtMs") == ended.getLong("interruptedAtMs") &&
            finished.getLong("interruptedFinishMs") == ended.getLong("interruptedFinishMs"),
            "failed resume and repeated reboots keep the last sample and actual finish time distinct in both messages");
        WatchStore outbound = newStore(new File(root, "outbound"));
        outbound.write("active", failedResume);
        outbound.finalizePending(ended, new JSONObject().put("ownerUserId", 11).put("completedSessionId", ID));
        check(outbound.read("pending-" + ID).getLong("interruptedFinishMs") == 1700003900123L &&
            outbound.recoverActive() == null && outbound.read("pending-" + ID) != null,
            "an offline finish survives as the original pending record until the correct acknowledgement");
        outbound.acknowledgePending(ack());
        check(outbound.read("pending-" + ID) == null, "acknowledging the interrupted finish releases the record");
        JSONObject tail = new JSONObject(first.toString());
        tail.getJSONArray("gpsPoints").put(new JSONObject().put("timestampMs", 1700000305000L));
        recovery.interrupt(tail, "11");
        check(tail.getLong("durationMs") == 305000 && recovery.lastMeasured(tail) == 1700000305000L &&
            tail.getLong("interruptedAtMs") == 1700000305000L,
            "last persisted GPS point survives a batched Health Services update");
        JSONObject pausedTail = new JSONObject(first.toString()).put("state", "PAUSED")
            .put("durationMs", 50000).put("checkpointTime", 1700000050000L);
        recovery.interrupt(pausedTail, "11");
        check(pausedTail.getLong("durationMs") == 50000 && !pausedTail.has("interruptedAtMs"),
            "reboot while manually paused preserves measured duration without opening a gap");
        recovery.beginContinuation(pausedTail, 1700003900000L, 7000);
        recovery.updateTotals(pausedTail, 1700003900000L, null, null, 1700003902000L, true, null, null);
        check(!pausedTail.has("recoveryGaps"), "resuming a manual pause does not request a phone supplement");
        recovery.beginContinuation(run, 1700003900000L, 7000);
        check(run.getLong("lastHeartTime") < 7000 && run.getLong("lastCadenceTime") < 7000,
            "a reboot resets sensor timestamps relative to boot");
        JSONObject delayed = new JSONObject(run.toString());
        recovery.updateTotals(delayed, 1700003900123L, null, null, 1700003902000L, true, null, null);
        delayed.put("state", "ACTIVE");
        check(RunMetricDisplay.INSTANCE.snapshot(delayed, 1700003903000L).getLong("elapsedSec") == 301 &&
            delayed.getJSONArray("recoveryGaps").getJSONObject(0).getLong("endMs") == 1700003900123L,
            "a missing first checkpoint retains the precise native start without counting the offline gap");
        JSONObject noStart = new JSONObject(run.toString());
        recovery.updateTotals(noStart, null, 15000L, 1700003915000L, 1700003920000L, true, null, null);
        check(noStart.getJSONArray("recoveryGaps").getJSONObject(0).getLong("endMs") == 1700003900000L,
            "a delayed first callback without a start uses the active duration checkpoint");
        JSONObject backwards = new JSONObject(run.toString());
        recovery.updateTotals(backwards, 1700000299000L, null, null, 1700003920000L, true, null, null);
        check(!backwards.has("recoveryGaps") && !backwards.has("interruptedAtMs"),
            "a reversed system clock cannot create an invalid gap");
        recovery.updateTotals(run, 1700003900000L, 15000L, 1700003915000L, 1700003920000L, true, 61.5, 8.0);
        recovery.updateTotals(run, 1700003900000L, 15000L, 1700003915000L, 1700003920000L, true, 61.5, 8.0);
        check(run.getLong("durationMs") == 320000 && run.getDouble("distance") == 1561.75 && run.getInt("calorie") == 88,
            "new exercise totals add to the frozen baseline exactly once across repeated updates");
        run.put("state", "ACTIVE");
        recovery.updateTotals(run, 1700003900000L, 2000L, 1700003902000L, 1700003904000L, true, 10.0, 1.0);
        check(run.getLong("durationMs") == 320000 && run.getDouble("distance") == 1561.75 &&
            run.getInt("calorie") == 88 && recovery.lastMeasured(run) == 1700003920000L &&
            RunMetricDisplay.INSTANCE.snapshot(run, 1700003921000L).getLong("elapsedSec") == 321,
            "an out-of-order exercise update cannot regress the measured totals or move the time anchor backwards");
        JSONObject rejected = new JSONObject(run.toString()).put("finishRequested", true).put("requestPending", true);
        recovery.rejectControl(rejected);
        store.write("active", rejected);
        JSONObject recovered = newStore(root).recoverActive();
        recovery.interrupt(recovered, "11");
        check(!recovered.optBoolean("finishRequested") && !recovered.optBoolean("requestPending"),
            "a rejected end command must not be replayed on a later reboot");
        JSONObject switched = new JSONObject(run.toString());
        check(!recovery.interruptIfOwnerChanged(switched, "11"), "the same owner keeps recording offline");
        check(recovery.interruptIfOwnerChanged(switched, "22") &&
            "INTERRUPTED".equals(switched.getString("state")) && !switched.has("interruptedAtMs") &&
            !recovery.canControl(switched, "22") &&
            recovery.canControl(switched, "11") && switched.getDouble("distance") == 1561.75,
            "a different account freezes the previous owner's reading without transferring ownership");
        check(recovery.interruptIfOwnerChanged(new JSONObject(run.toString()), null),
            "explicit sign out also freezes the prior workout");
        JSONObject smaller = new JSONObject(run.toString());
        recovery.updateTotals(smaller, 1700003900000L, 2000L, 1700003920000L, 1700003921000L, true, 0.0, 0.0);
        check(smaller.getLong("durationMs") == 320000 && smaller.getDouble("distance") == 1561.75 &&
            smaller.getInt("calorie") == 88, "reconnecting cannot replace established totals with smaller samples");
        store.write("active", run);
        JSONObject next = newStore(root).recoverActive();
        recovery.interrupt(next, "11");
        recovery.beginContinuation(next, 1700004000000L, 5000);
        recovery.updateTotals(next, 1700004000000L, 6000L, 1700004006000L, 1700004006000L, true, 12.5, 2.0);
        next.put("state", "ACTIVE");
        JSONObject resumed = RunMetricDisplay.INSTANCE.snapshot(next, 1700004006000L);
        JSONArray gaps = resumed.getJSONArray("recoveryGaps");
        check(gaps.length() == 2 && !resumed.has("interruptedAtMs") &&
            gaps.getJSONObject(0).getLong("startMs") == 1700000300000L &&
            gaps.getJSONObject(0).getLong("endMs") == 1700003900000L &&
            gaps.getJSONObject(1).getLong("startMs") == 1700003920000L &&
            gaps.getJSONObject(1).getLong("endMs") == 1700004000000L,
            "two reboots preserve distinct gaps without duplicates from repeated Health Services callbacks");
        check(next.getLong("durationMs") == 326000 && next.getDouble("distance") == 1574.25 && next.getInt("calorie") == 90 &&
            ID.equals(next.getString("sessionId")) && next.getLong("startTimestamp") == 1700000000L &&
            next.getJSONArray("gpsPoints").length() == 1, "second reboot keeps identity, track and accumulated measurements");
        next.put("state", "ENDED").put("endTimestamp", 1700004006).put("durationSec", 326);
        JSONObject complete = record().put("endTimestamp", 1700004006).put("durationSec", 326);
        recovery.copyTiming(next, complete);
        check(WatchRecords.INSTANCE.validRecord(complete) && gaps.toString().equals(complete.getJSONArray("recoveryGaps").toString()) &&
            gaps.toString().equals(RunMetricDisplay.INSTANCE.finishedSnapshot(next, complete, 1700004007000L)
                .getJSONArray("recoveryGaps").toString()) && !complete.has("interruptedFinishMs"),
            "completed payload and finished snapshot carry the same closed gaps as the live session");
        WatchRecords.INSTANCE.captureInterval(next, true);
        JSONArray items = next.getJSONArray("items");
        check(items.length() == 3 && items.getJSONObject(2).getInt("distance") == 13 &&
            items.getJSONObject(2).getInt("durationSec") == 6 && WatchRecords.INSTANCE.validTimeline(next),
            "recovered intervals preserve old segments and exclude downtime");
        store.write("pending-" + ID, record());
        check(store.recoverActive() == null && store.read("pending-" + ID) != null,
            "interrupted finalization never reopens a completed run");
        store.acknowledgePending(ack());
        store.write("active", first);
        check(store.recoverActive() == null && store.read("active") == null, "a matching receipt prevents resurrection");
        store.write("active", first.put("ownerUserId", 22));
        check(store.recoverActive().getLong("ownerUserId") == 22, "receipt from another account cannot erase an active run");
    }
    static WatchStore newStore(File directory) {
        // Platform boundary: production uses Android Os.rename (API21+).
        return new WatchStore(directory, (from, to) -> {
            try {
                Files.move(from.toPath(), to.toPath(), java.nio.file.StandardCopyOption.ATOMIC_MOVE,
                    java.nio.file.StandardCopyOption.REPLACE_EXISTING);
                return kotlin.Unit.INSTANCE;
            } catch (java.io.IOException error) { throw new java.io.UncheckedIOException(error); }
        });
    }
    private static JSONObject record() throws Exception {
        return new JSONObject().put("schemaVersion", 1).put("sessionId", ID).put("ownerUserId", 11).put("source", "WEAR_OS")
            .put("startTimestamp", 1700000000).put("endTimestamp", 1700000600).put("distance", 1500).put("durationSec", 300)
            .put("cadence", 0).put("heartRate", 0).put("calorie", 0).put("gpsPoints", new JSONArray());
    }
    private static JSONObject ack() throws Exception {
        return new JSONObject().put("sessionId", ID).put("ownerUserId", "11").put("source", "WEAR_OS").put("runningRecordId", "789");
    }
    private static void checkRemoteStart() {
        RemoteRunStart start = new RemoteRunStart();
        RemoteRunStart.Request run = new RemoteRunStart.Request("11", ID, "phone");
        RemoteRunStart.Request differentPhone = new RemoteRunStart.Request("11", ID, "other");
        RemoteRunStart.Request retry = new RemoteRunStart.Request("11", "new-run", "phone");
        check(start.prepare(run, 0), "phone prepare survives a cold start without a screen listener");
        check(!start.consume(run, 200), "no start until the foreground service is ready");
        check(run.equals(start.markReady("11", 500)), "service acquires the pending request on launch");
        check(start.prepare(run, 900), "a lost ready acknowledgement can be retried");
        check(!start.consume(differentPhone, 2000), "a second phone cannot claim the pending start");
        check(start.consume(run, 3000), "start commits after three seconds without a visible activity");
        check(!start.consume(run, 3900) && !start.prepare(run, 4000), "lost acknowledgement cannot restart a run");
        check(start.prepare(retry, 4100), "a new session can be prepared");
        check(!start.cancel(run), "a previous session cannot release the new service");
        check(retry.equals(start.markReady("11", 4300)), "a late cancel cannot clear a newer session");
        check(start.cancel(retry) && !start.cancel(retry), "cancellation releases the service exactly once");
        check(!start.consume(retry, 5000) && !start.prepare(retry, 5100), "cancel retires the request");
        RemoteRunStart.Request next = new RemoteRunStart.Request("11", "retry-run", "phone");
        check(start.prepare(next, 5100) && next.equals(start.markReady("11", 5200)),
            "a replacement prepare can be served immediately after cancellation");
        start = new RemoteRunStart();
        start.prepare(run, 0);
        check(start.markReady("11", 5000) == null, "a delayed activity launch cannot revive an expired request");
        start.prepare(run, 6000);
        check(start.markReady("12", 7000) == null && !start.consume(run, 7001), "owner changes invalidate preparation");
        start.prepare(retry, 8000);
        start.markReady("11", 8100);
        check(!start.consume(retry, 22000), "a delayed start after radio loss cannot create a workout");
        check(!new RemoteRunStart().consume(run, 3000), "process restart requires a fresh preparation");
    }
    private static void check(boolean value, String behavior) {
        if (!value) throw new AssertionError(behavior);
        passed++;
    }
    static void delete(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) delete(child);
        if (!file.delete()) throw new AssertionError("Unable to clean test storage");
    }
}
