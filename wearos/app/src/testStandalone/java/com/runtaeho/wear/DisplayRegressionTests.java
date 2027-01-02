package com.runtaeho.wear;

import com.runtaeho.watchsync.WatchStore;
import org.json.JSONObject;
import org.json.JSONArray;
import java.nio.file.Files;
import java.io.File;
import java.util.Locale;

public final class DisplayRegressionTests {
    private static final long NOW = 1700000000000L;
    private static int passed;
    public static void main(String[] args) throws Exception {
        Locale previousLocale = Locale.getDefault();
        Locale.setDefault(Locale.US);
        File root = Files.createTempDirectory("watch-display-").toFile();
        try {
            RunCountdown countdown = RunCountdown.INSTANCE;
            check(countdown.digit(0) == 3 && countdown.digit(999) == 3, "first second shows three");
            check(countdown.digit(1000) == 2 && countdown.digit(1999) == 2, "second boundary switches to two");
            check(countdown.digit(2000) == 1 && countdown.digit(2999) == 1, "one stays until the last millisecond");
            check(countdown.digit(3000) == 0 && countdown.digit(4100) == 0, "completion includes delayed frames");
            FinishHold hold = new FinishHold();
            hold.begin("first", 2000);
            check(hold.advance("first", 4999) == 1, "a short press still has time left");
            hold.cancel();
            check(hold.advance("first", 5100) == null, "release or loss of focus cancels the hold");
            hold.begin("first", 6000);
            check(hold.advance("second", 9000) == null, "a different run cannot inherit an end gesture");
            hold.begin("second", 10000);
            check(hold.advance("second", 10000) == 3 && hold.advance("second", 11000) == 2 &&
                hold.advance("second", 12999) == 1, "each press needs its own three complete seconds");
            check(hold.advance("second", 13000) == 0 && hold.advance("second", 13100) == null,
                "one completion after exactly three consecutive seconds");
            check(countdown.scale(0, true) == 1.12f && countdown.scale(1000, true) == 1.12f,
                "each new digit begins enlarged");
            check(countdown.scale(230, true) == 1f && countdown.scale(1860, true) == 1f &&
                Math.abs(countdown.scale(2930, true) - .975f) < .0001f, "digit settles then shrinks at the end");
            check(countdown.scale(0, false) == 1f && countdown.scale(2999, false) == 1f,
                "disabled animations keep every digit stationary");
            RunDisplayPreferences preferences = new RunDisplayPreferences(null);
            LocalRunStart local = new LocalRunStart();
            local.enter("42", NOW);
            check("42".equals(local.current(NOW + 9999)) && local.current(NOW + 10000) == null,
                "opening an idle watch only prewarms for ten seconds");
            local.enter("42", NOW);
            check(local.request("42", NOW + 9999) && !local.request("42", NOW + 9999),
                "one physical press owns the start even on the last millisecond of idle preparation");
            check(!local.commit("42") && local.ready("42") && !local.ready("42"),
                "the countdown requires successful preflight and duplicate preparation cannot repeat it");
            check("42".equals(local.current(NOW + 13000)) && local.commit("42") && !local.commit("42"),
                "expiry cannot interrupt an accepted countdown or replay the same start");
            local.leave();
            check(local.getCommitting() && local.active("42") && !local.active("42"),
                "screen exit after commit preserves exactly one confirmation, never on resume or remote ACTIVE");
            local.request("42", NOW);
            local.leave();
            check(!local.ready("42") && !local.active("42"), "late callbacks cannot start after leaving during preflight");
            local.request("42", NOW);
            local.ready("42");
            local.leave();
            check(!local.commit("42"), "a cancelled countdown cannot create a checkpoint");
            local.request("42", NOW);
            check(!local.ready("77") && local.ready("42") && !local.commit("77"),
                "a changed account cannot inherit the previous countdown");
            local.reset();
            local.request("42", NOW);
            check(local.current(NOW + 5000) == null && !local.ready("42"),
                "an unresponsive ownership check cannot launch a delayed countdown");
            JSONObject starting = record().put("state", "STARTING");
            check(number("duration", starting, "KPH").equals("--") && number("distance", starting, "KPH").equals("--"),
                "a committed countdown has no recorded metrics until Health Services confirms ACTIVE");
            check(preferences.getUnit().equals("KPH"), "default distance system KPH");
            check(preferences.active(0).equals("currentPace") && preferences.active(1).equals("duration") &&
                preferences.active(2).equals("heartRate") && preferences.active(3).equals("cadence"), "explicit active slot defaults");
            check(preferences.cycle(0).equals("averagePace"), "top cycles current to average");
            check(preferences.cycle(0).equals("speed") && preferences.cycle(0).equals("currentPace"), "top cycle wraps");
            check(preferences.active(1).equals("duration") && preferences.active(2).equals("heartRate"), "cycling one slot leaves others unchanged");
            check(!preferences.toggle(0, "distance"), "fourth selection rejected");
            check(preferences.toggle(1, "distance") && !preferences.toggle(1, "duration"), "last selection cannot be removed");
            check(preferences.toggle(1, "speed") && preferences.active(1).equals("duration"), "adding choice retains active metric");
            check(preferences.toggle(1, "duration") && preferences.active(1).equals("speed"), "removing active chooses first remaining");
            preferences.setUnit("MPH");
            WatchStore store = WatchRegressionTests.newStore(root);
            store.write("display-settings", preferences.toJson());
            RunDisplayPreferences relaunched = new RunDisplayPreferences(WatchRegressionTests.newStore(root).read("display-settings"));
            check(relaunched.getUnit().equals("MPH") && relaunched.active(1).equals("speed") && relaunched.selected(0).size() == 3,
                "unit choices and active metric survive persisted relaunch");
            JSONObject malformed = new JSONObject().put("schemaVersion", 1).put("unit", "bad").put("slots", new JSONArray()
                .put(new JSONObject().put("metrics", new JSONArray().put("speed").put("bad").put("speed").put("distance")).put("active", "missing"))
                .put(new JSONObject().put("metrics", new JSONArray())));
            RunDisplayPreferences recovered = new RunDisplayPreferences(malformed);
            check(recovered.getUnit().equals("KPH") && recovered.selected(0).toString().equals("[distance, speed]") && recovered.active(0).equals("distance"),
                "malformed favorites normalize and invalid current falls back in canonical order");
            check(recovered.active(1).equals("duration"), "empty saved slot recovers explicit default");
            check(new RunDisplayPreferences(new JSONObject().put("unit", "MPH")).getUnit().equals("KPH"), "legacy settings recover defaults");
            JSONObject run = record();
            check(number("distance", run, "KPH").equals("1.00") && number("distance", run, "MPH").equals("0.62"), "distance converts meters to km or miles");
            check(number("speed", run, "KPH").equals("14.4") && number("speed", run, "MPH").equals("8.9"), "live speed converts mps to kph or mph");
            check(number("currentPace", run, "KPH").equals("4:10") && number("averagePace", run, "KPH").equals("5:00"), "current pace uses live speed independently of average");
            check(number("currentPace", run, "MPH").equals("6:42") && number("averagePace", run, "MPH").equals("8:03"), "pace unit conversion rounds to nearest second");
            check(run.getDouble("distance") == 1000 && run.getLong("durationMs") == 300000 && run.getDouble("speed") == 4,
                "display conversions never alter canonical recorded units");
            check(number("speed", record().put("speed", 0), "KPH").equals("0.0") && number("currentPace", record().put("speed", 0), "KPH").equals("--"),
                "measured stationary speed differs from unavailable pace");
            check(number("distance", record().put("distance", 0), "KPH").equals("0.00") && number("calories", record(), "KPH").equals("0"), "measured zero distance and calories retained");
            check(number("heartRate", record().put("heartRateLatest", 0), "KPH").equals("--") && number("cadence", record().put("cadenceLatest", 0), "KPH").equals("0"),
                "zero heart rate unavailable and measured zero cadence retained");
            JSONObject phone = new JSONObject().put("state", "running").put("sessionId", "s").put("ownerUserId", "7")
                .put("distanceMeters", 1000).put("elapsedSec", 300).put("updatedAtMs", NOW);
            check(RunMetricDisplay.INSTANCE.phoneSummary(phone, "8", NOW) == null, "other account cannot see a phone run");
            check(RunMetricDisplay.INSTANCE.phoneSummary(phone, "7", NOW + 61000) == null, "old phone state expires");
            check(number("duration", RunMetricDisplay.INSTANCE.phoneSummary(phone, "7", NOW + 5000), "KPH").equals("5:05"),
                "running phone time advances between updates");
            phone.put("speed", 4.0).put("heartRate", 148).put("cadence", 172).put("calories", 45);
            JSONObject stopped = RunMetricDisplay.INSTANCE.phoneSummary(phone.put("state", "paused"), "7", NOW + 5000);
            check(number("duration", stopped, "KPH").equals("5:00") && number("averagePace", stopped, "KPH").equals("5:00")
                && number("distance", stopped, "KPH").equals("1.00"), "phone pause freezes elapsed and maintains SI conversion");
            check(number("currentPace", stopped, "KPH").equals("4:10") && number("heartRate", stopped, "KPH").equals("148")
                && number("cadence", stopped, "KPH").equals("172") && number("calories", stopped, "KPH").equals("45"),
                "all phone metrics available in paused tiles");
            JSONObject paused = record().put("state", "PAUSED").put("pausedAtMs", NOW);
            JSONObject live = RunMetricDisplay.INSTANCE.snapshot(new JSONObject(paused.toString())
                .put("ownerUserId", 7L).put("sessionId", "watch").put("startTimestamp", NOW / 1000 - 300), NOW + 90000);
            check(live.getString("ownerUserId").equals("7") && live.getString("state").equals("paused")
                && live.getInt("heartRate") == 148 && live.getInt("cadence") == 172 && !live.has("gpsPoints"),
                "watch messages use the owner string and frozen metrics without route history");
            JSONObject interrupted = record().put("state", "ENDED").put("ownerUserId", 7L).put("sessionId", "watch")
                .put("startTimestamp", NOW / 1000 - 300).put("distance", 999.8).put("gpsPoints", new JSONArray());
            JSONObject finished = RunMetricDisplay.INSTANCE.finishedSnapshot(interrupted,
                new JSONObject().put("distance", 999).put("heartRate", 145).put("cadence", 167), NOW + 8000);
            check(finished.getString("state").equals("finished") && finished.getString("sessionId").equals("watch")
                && finished.getString("ownerUserId").equals("7") && !finished.has("gpsPoints"),
                "an interrupted measured workout finishes on the phone under the original identity without a live route");
            check(finished.getInt("distanceMeters") == 999 && finished.getLong("elapsedSec") == 300
                && finished.getInt("heartRate") == 145 && finished.getInt("cadence") == 167,
                "the finished snapshot keeps measured totals and excludes time after interruption");
            check(RunMetricDisplay.INSTANCE.value("currentPace", paused, "KPH", NOW + 90000).getNumber().equals("4:10") &&
                number("speed", paused, "KPH").equals("14.4") && number("heartRate", paused, "KPH").equals("148") &&
                number("cadence", paused, "KPH").equals("172"), "pause freezes sensor readings even after 90 seconds");
            check(number("speed", paused.put("speedSampleEpochMs", NOW - 31000), "KPH").equals("--"),
                "pause cannot revive already stale samples");
            check(number("averagePace", record().put("state", "PAUSED").put("checkpointTime", NOW - 90000), "KPH").equals("5:00"), "paused average excludes paused time");
            JSONObject sample = record().put("ownerUserId", 7L).put("sessionId", "watch")
                .put("startTimestamp", NOW / 1000 - 300).put("speedSampleEpochMs", NOW - 4999);
            check(number("currentPace", sample, "KPH").equals("4:10") &&
                RunMetricDisplay.INSTANCE.snapshot(sample, NOW).getDouble("speed") == 4, "speed is valid just before five seconds");
            sample.put("speedSampleEpochMs", NOW - 5000);
            check(number("currentPace", sample, "KPH").equals("--") && number("speed", sample, "KPH").equals("--") &&
                !RunMetricDisplay.INSTANCE.snapshot(sample, NOW).has("speed"), "five-second speed expires on the watch and phone");
            sample.put("state", "PAUSED").put("pausedAtMs", NOW);
            check(!RunMetricDisplay.INSTANCE.snapshot(sample, NOW + 90000).has("speed"), "a stale speed stays expired during pause");
            sample.put("speedSampleEpochMs", NOW - 4999).put("speed", 0);
            check(RunMetricDisplay.INSTANCE.snapshot(sample, NOW + 90000).getDouble("speed") == 0 &&
                number("currentPace", sample, "KPH").equals("--"), "a fresh zero is frozen at pause without creating a pace");
            sample.put("speed", 10);
            check(number("speed", sample, "KPH").equals("36.0") && RunMetricDisplay.INSTANCE.snapshot(sample, NOW).getDouble("speed") == 10,
                "ten meters per second is included");
            sample.put("speed", 10.01);
            JSONObject fast = RunMetricDisplay.INSTANCE.snapshot(sample, NOW);
            check(!fast.has("speed") && number("speed", sample, "KPH").equals("--") && number("currentPace", sample, "KPH").equals("--")
                && fast.getDouble("distanceMeters") == 1000 && number("averagePace", sample, "KPH").equals("5:00"),
                "excessive speed is withheld without changing distance or average pace");
            JSONObject sensors = record().put("heartRateSampleEpochMs", NOW - 30000).put("cadenceSampleEpochMs", NOW - 30000);
            check(number("heartRate", sensors, "KPH").equals("148") && number("cadence", sensors, "KPH").equals("172"),
                "heart rate and cadence retain their thirty-second boundary");
            sensors.put("heartRateSampleEpochMs", NOW - 30001).put("cadenceSampleEpochMs", NOW - 30001);
            check(number("heartRate", sensors, "KPH").equals("--") && number("cadence", sensors, "KPH").equals("--"),
                "heart rate and cadence expire after thirty seconds");
            check(number("speed", record().put("liveSinceEpochMs", NOW).put("speedSampleEpochMs", NOW - 1).put("speedAvailable", true), "KPH").equals("--"),
                "availability recovery cannot expose pre-resume cached sample");
            check(number("speed", record().put("speedAvailable", false), "KPH").equals("--"), "sensor unavailability hides cached speed");
            check(number("speed", new JSONObject(), "KPH").equals("--") && number("calories", new JSONObject(), "KPH").equals("--"), "missing old checkpoint values remain unavailable");
            check(number("speed", record().put("speed", -1), "KPH").equals("--") && number("speed", record().put("speed", "NaN"), "KPH").equals("--"), "invalid live readings never become numeric display");
            check(number("currentPace", record().put("speed", Double.MIN_VALUE), "KPH").equals("--") &&
                number("speed", record().put("speed", Double.MAX_VALUE), "KPH").equals("--"), "conversion overflow is unavailable");
            check(number("duration", record().put("durationMs", 3661000), "KPH").equals("1:01:01"), "long duration uses hour format");
            JSONObject source = record().put("liveSinceEpochMs", NOW - 500).put("speedSampleEpochMs", NOW - 1000)
                .put("heartRateSum", 300.0).put("heartRateCount", 2).put("cadenceSum", 340.0).put("cadenceCount", 2);
            check(LiveMetricSamples.INSTANCE.capture(source, "speed", 5, NOW - 1, NOW) && source.getDouble("speed") == 5,
                "new active speed source stored in canonical mps");
            check(source.getDouble("heartRateSum") == 300 && source.getInt("heartRateCount") == 2 &&
                source.getDouble("cadenceSum") == 340 && source.getDouble("distance") == 1000,
                "live cache leaves aggregates and canonical distance unchanged");
            check(!LiveMetricSamples.INSTANCE.capture(source, "speed", 9, NOW - 1, NOW) && source.getDouble("speed") == 5,
                "duplicate source timestamp cannot replace live value");
            check(!LiveMetricSamples.INSTANCE.capture(source, "speed", 9, NOW + 1, NOW), "future source sample rejected");
            check(!LiveMetricSamples.INSTANCE.capture(source, "speed", Double.NaN, NOW, NOW), "nonfinite source rejected before JSON persistence");
            check(!LiveMetricSamples.INSTANCE.capture(record().put("state", "PAUSED"), "speed", 5, NOW, NOW), "paused source never repopulates live cache");
            check(!LiveMetricSamples.INSTANCE.capture(record().put("liveSinceEpochMs", NOW).put("speedSampleEpochMs", NOW - 1000),
                "speed", 9, NOW - 1, NOW), "pre-resume or pre-recovery sample rejected");
            check(LiveMetricSamples.INSTANCE.capture(record().put("cadenceSampleEpochMs", NOW - 1), "cadence", 0, NOW, NOW),
                "measured zero cadence accepted at source boundary");
            float smallFit = MetricLineFit.INSTANCE.scale(52, 31, 75);
            check(smallFit < 1 && (52 + 31) * smallFit <= 75.001f, "small bottom pace fits number and full unit together");
            float longFit = MetricLineFit.INSTANCE.scale(118, 0, 90);
            check(longFit < 1 && 118 * longFit <= 90.001f, "long duration fits bottom slot without wrapping");
            check(MetricLineFit.INSTANCE.scale(40, 30, 90) == 1, "short metric preserves reference typography");
            System.out.println("PASS: " + passed + " Wear display/settings assertions");
        } finally { Locale.setDefault(previousLocale); WatchRegressionTests.delete(root); }
    }
    private static JSONObject record() throws Exception {
        return new JSONObject().put("state", "ACTIVE").put("distance", 1000).put("durationMs", 300000).put("checkpointTime", NOW)
            .put("speed", 4).put("speedAvailable", true).put("speedSampleEpochMs", NOW)
            .put("heartRateLatest", 148).put("heartRateAvailable", true).put("heartRateSampleEpochMs", NOW)
            .put("cadenceLatest", 172).put("cadenceAvailable", true).put("cadenceSampleEpochMs", NOW).put("calorie", 0);
    }
    private static String number(String metric, JSONObject record, String unit) {
        return RunMetricDisplay.INSTANCE.value(metric, record, unit, NOW).getNumber();
    }
    private static void check(boolean value, String behavior) {
        if (!value) throw new AssertionError(behavior);
        passed++;
    }
}
