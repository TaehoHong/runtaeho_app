import Foundation

@main
struct WatchDisplaySettingsTests {
  static func main() throws {
    workoutPermissions()
    gpsSpeedAndRecovery()
    startCountdown()
    finishRequiresOneContinuousHold()
    pendingMetrics()
    defaultsAndIndependentCycling()
    selectionBoundsAndActivePreservation()
    try persistenceAndMalformedSettings()
    conversionsAndUnavailableMetrics()
    phoneRunDisplay()
    try displayPreferencesDoNotChangeRecordedWire()
    print("WatchDisplaySettingsTests: permissions, countdown, GPS speed, freshness, settings and SI wire invariants passed")
  }
  static func workoutPermissions() {
    assert(WatchRunPermission.missing(health: false, location: false) == .health)
    assert(WatchRunPermission.missing(health: false, location: true) == .health)
    assert(WatchRunPermission.missing(health: true, location: false) == .location)
    assert(WatchRunPermission.missing(health: true, location: true) == nil)
  }
  static func gpsSpeedAndRecovery() {
    let now = Date(timeIntervalSince1970: 1000)
    var values = WatchMetricValues(elapsed: 300, distanceMeters: 1000, active: true)
    assert(values.display(.currentPace, unit: .kph, now: now).value == "--")
    assert(values.display(.averagePace, unit: .kph, now: now).value == "5'00\"")
    for invalid in [-1.0, .nan, .infinity, -.infinity] {
      assert(WatchLiveSample.gpsSpeed(invalid, accuracy: 0, timestamp: now) == nil)
      assert(WatchLiveSample.gpsSpeed(3, accuracy: invalid, timestamp: now) == nil)
    }
    values.speed = .gpsSpeed(4, accuracy: 0.8, timestamp: now)
    assert(values.currentSpeed(at: now) == 4)
    assert(values.currentSpeed(at: now.addingTimeInterval(5)) == nil)
    values.active = false
    values.pausedAt = now.addingTimeInterval(4)
    let resumed = now.addingTimeInterval(45)
    assert(values.currentSpeed(at: resumed) == 4)
    values.active = true
    assert(values.currentSpeed(at: resumed) == nil)
    values.speed = .gpsSpeed(0, accuracy: 0, timestamp: resumed)
    assert(values.currentSpeed(at: resumed) == 0)
    assert(values.display(.currentPace, unit: .kph, now: resumed).value == "--")
    values.speed = .gpsSpeed(12, accuracy: 0.2, timestamp: resumed)
    assert(values.currentSpeed(at: resumed) == nil)
    assert(values.speed?.value == 12)
    values.speed = .gpsSpeed(2.5, accuracy: 0.1, timestamp: resumed)
    assert(values.currentSpeed(at: resumed) == 2.5)
    assert(values.display(.currentPace, unit: .kph, now: resumed).value == "6'40\"")
    assert(values.display(.averagePace, unit: .kph, now: resumed).value == "5'00\"")
  }
  static func pendingMetrics() {
    let now = Date(timeIntervalSince1970: 1000)
    let waiting = WatchMetricValues.awaitingStart
    assert(waiting.display(.duration, unit: .kph, now: now.addingTimeInterval(5)).value == "--")
    assert(waiting.display(.distance, unit: .mph, now: now).value == "--")
    assert(waiting.display(.currentPace, unit: .kph, now: now).value == "--")
    let started = WatchMetricValues(elapsed: 0, distanceMeters: 0, active: true)
    assert(started.display(.duration, unit: .kph, now: now).value == "00:00")
    assert(started.display(.distance, unit: .mph, now: now).value == "0.00")
  }
  static func startCountdown() {
    let start = ContinuousClock.now
    let countdown = WatchStartCountdown(start: start)
    for (ms, expected) in [(0, 3), (999, 3), (1000, 2), (1999, 2), (2000, 1), (2999, 1)] {
      let at = start + .milliseconds(ms)
      assert(countdown.frame(at: at, reduceMotion: false)?.digit == expected)
      assert(countdown.frame(at: at, reduceMotion: true)?.scale == 1)
    }
    assert(countdown.frame(at: start + .seconds(3), reduceMotion: false) == nil)
    assert(countdown.frame(at: start + .seconds(5), reduceMotion: true) == nil)
    for (ms, expected) in [(0, 1.12), (115, 1.015), (230, 1), (860, 1), (930, 0.975), (1000, 1.12)] {
      let frame = countdown.frame(at: start + .milliseconds(ms), reduceMotion: false)!
      assert(abs(frame.scale - expected) < 0.0001)
    }
  }
  static func finishRequiresOneContinuousHold() {
    let start = ContinuousClock.now
    var hold = WatchFinishHold.idle
    hold.update(inside: true, at: start)
    hold.update(inside: true, at: start + .seconds(1))
    assert(hold.remaining(at: start + .milliseconds(2999)) == 1)
    assert(hold.remaining(at: start + .seconds(3)) == 0)
    hold.update(inside: false, at: start + .milliseconds(2999))
    hold.update(inside: true, at: start + .seconds(3))
    assert(hold.remaining(at: start + .seconds(6)) == nil)
    hold = .idle
    hold.update(inside: true, at: start + .seconds(7))
    assert(hold.remaining(at: start + .seconds(8)) == 2)
  }
  static func phoneRunDisplay() {
    let now = Date(timeIntervalSince1970: 1000)
    var data: [String: Any] = ["ownerUserId": "7", "sessionId": "s", "updatedAtMs": 1_000_000,
      "state": "running", "elapsedSec": 300, "distanceMeters": 1000]
    let later = now.addingTimeInterval(5)
    assert(PhoneRun(data, owner: 8, now: now) == nil)
    assert(PhoneRun(data, owner: 7, now: now.addingTimeInterval(61)) == nil)
    assert(PhoneRun(data, owner: 7, now: now)?.values(at: later).elapsed == 305)
    data["speed"] = 4.0
    data["heartRate"] = 148
    data["cadence"] = 172
    data["calories"] = 45
    data["state"] = "paused"
    let values = PhoneRun(data, owner: 7, now: now)!.values(at: later)
    assert(values.elapsed == 300)
    assert(values.display(.heartRate, unit: .kph, now: later).value == "148")
    assert(values.display(.cadence, unit: .kph, now: later).value == "172")
    assert(values.display(.speed, unit: .kph, now: later).value == "14.4")
    assert(values.display(.calories, unit: .kph, now: later).value == "45")
    assert(values.display(.averagePace, unit: .kph, now: later).value == "5'00\"")
    assert(values.display(.distance, unit: .kph, now: later).value == "1.00")
  }
  static func defaultsAndIndependentCycling() {
    var settings = WatchDisplaySettings()
    assert(settings.unit == .kph)
    assert(settings.active(for: .top) == .currentPace)
    assert(settings.active(for: .middle) == .duration)
    assert(settings.active(for: .bottomLeft) == .heartRate)
    assert(settings.active(for: .bottomRight) == .cadence)
    settings.cycle(.top)
    assert(settings.active(for: .top) == .averagePace)
    assert(settings.active(for: .middle) == .duration)
    settings.cycle(.top)
    assert(settings.active(for: .top) == .speed)
    settings.cycle(.top)
    assert(settings.active(for: .top) == .currentPace)
    settings.cycle(.bottomRight)
    assert(settings.active(for: .bottomRight) == .averagePace)
    settings.cycle(.bottomRight)
    assert(settings.active(for: .bottomRight) == .cadence)
  }
  static func selectionBoundsAndActivePreservation() {
    var settings = WatchDisplaySettings()
    assert(!settings.toggle(.distance, in: .top)) // already three favorites
    assert(settings.toggle(.speed, in: .top))
    assert(settings.active(for: .top) == .currentPace)
    assert(settings.toggle(.currentPace, in: .top))
    assert(settings.active(for: .top) == .averagePace)
    assert(!settings.toggle(.averagePace, in: .top)) // cannot clear last
    assert(settings.toggle(.distance, in: .top))
    assert(settings.toggle(.heartRate, in: .top))
    assert(settings.favorites(for: .top) == [.distance, .averagePace, .heartRate])
    assert(settings.active(for: .top) == .averagePace)
    settings.cycle(.top)
    assert(settings.active(for: .top) == .heartRate)
    settings.cycle(.top)
    assert(settings.active(for: .top) == .distance)
  }
  static func persistenceAndMalformedSettings() throws {
    let suite = "watch-display-tests-\(UUID().uuidString)"
    let defaults = UserDefaults(suiteName: suite)!
    defer { defaults.removePersistentDomain(forName: suite) }
    var settings = WatchDisplaySettings()
    settings.unit = .mph
    settings.cycle(.top)
    _ = settings.toggle(.distance, in: .middle)
    settings.save(to: defaults)
    let restored = WatchDisplaySettings.load(from: defaults)
    assert(restored.unit == .mph)
    assert(restored.active(for: .top) == .averagePace)
    assert(restored.favorites(for: .middle) == [.duration])
    defaults.set(Data("broken".utf8), forKey: "watchDisplaySettings.v1")
    assert(WatchDisplaySettings.load(from: defaults).active(for: .bottomRight) == .cadence)
    let malformed = """
    {"unit":"kph","slots":{}}
    """
    defaults.set(Data(malformed.utf8), forKey: "watchDisplaySettings.v1")
    assert(WatchDisplaySettings.load(from: defaults).unit == .kph)
    let invalidSelections = """
    {"unit":"MPH","slots":{"top":{"favorites":["distance","distance","duration","speed","heartRate"],"active":"calories"},"middle":{"favorites":[],"active":"speed"}}}
    """
    defaults.set(Data(invalidSelections.utf8), forKey: "watchDisplaySettings.v1")
    let normalized = WatchDisplaySettings.load(from: defaults)
    assert(normalized.favorites(for: .top) == [.distance, .duration, .heartRate])
    assert(normalized.active(for: .top) == .distance)
    assert(normalized.favorites(for: .middle) == [.distance, .duration])
    let unknown = """
    {"unit":"MPH","slots":{"top":{"favorites":["not-a-metric"],"active":"speed"}}}
    """
    defaults.set(Data(unknown.utf8), forKey: "watchDisplaySettings.v1")
    assert(WatchDisplaySettings.load(from: defaults).active(for: .top) == .currentPace)
  }
  static func conversionsAndUnavailableMetrics() {
    let now = Date(timeIntervalSince1970: 1000)
    var values = WatchMetricValues(elapsed: 600, distanceMeters: 1609.344, active: true,
      speed: WatchLiveSample(value: 4, timestamp: now), heartRate: WatchLiveSample(value: 148, timestamp: now),
      cadence: WatchLiveSample.cadence(stepsPerSecond: 2.5, timestamp: now), calories: 284)
    assert(values.display(.distance, unit: .mph, now: now).value == "1.00")
    assert(values.display(.distance, unit: .kph, now: now).value == "1.61")
    assert(values.display(.speed, unit: .kph, now: now).value == "14.4")
    assert(values.display(.speed, unit: .mph, now: now).value == "8.9")
    assert(values.display(.currentPace, unit: .kph, now: now).value == "4'10\"")
    assert(values.display(.currentPace, unit: .mph, now: now).value == "6'42\"")
    assert(values.display(.averagePace, unit: .mph, now: now).value == "10'00\"")
    assert(values.display(.duration, unit: .kph, now: now).value == "10:00")
    assert(values.display(.cadence, unit: .kph, now: now).value == "150")
    assert(values.display(.heartRate, unit: .mph, now: now).value == "148")
    assert(values.display(.speed, unit: .kph, now: now.addingTimeInterval(4.999)).value == "14.4")
    let expired = now.addingTimeInterval(5)
    assert(values.display(.currentPace, unit: .kph, now: expired).value == "--")
    assert(values.display(.speed, unit: .kph, now: expired).value == "--")
    assert(values.display(.heartRate, unit: .kph, now: now.addingTimeInterval(30)).value == "148")
    assert(values.display(.cadence, unit: .kph, now: now.addingTimeInterval(30)).value == "150")
    assert(values.display(.heartRate, unit: .kph, now: now.addingTimeInterval(31)).value == "--")
    assert(values.display(.cadence, unit: .kph, now: now.addingTimeInterval(31)).value == "--")
    assert(values.display(.speed, unit: .kph, now: now.addingTimeInterval(-1)).value == "--")
    values.active = false
    values.pausedAt = now
    let later = now.addingTimeInterval(90)
    assert(values.display(.speed, unit: .kph, now: later).value == "14.4")
    assert(values.display(.currentPace, unit: .kph, now: later).value == "4'10\"")
    assert(values.display(.cadence, unit: .kph, now: later).value == "150")
    assert(values.display(.heartRate, unit: .kph, now: later).value == "148")
    assert(values.display(.averagePace, unit: .mph, now: now).value == "10'00\"")
    values.pausedAt = expired
    assert(values.display(.speed, unit: .kph, now: later).value == "--")
    values.active = true
    values.speed = WatchLiveSample(value: 0, timestamp: now)
    values.cadence = WatchLiveSample.cadence(stepsPerSecond: 0, timestamp: now)
    assert(values.display(.speed, unit: .kph, now: now).value == "0.0")
    assert(values.display(.currentPace, unit: .kph, now: now).value == "--")
    assert(values.display(.cadence, unit: .kph, now: now).value == "0")
    values.speed = WatchLiveSample(value: .infinity, timestamp: now)
    values.heartRate = WatchLiveSample(value: 0, timestamp: now)
    values.distanceMeters = .nan
    values.calories = nil
    assert(values.display(.speed, unit: .mph, now: now).value == "--")
    assert(values.display(.heartRate, unit: .kph, now: now).value == "--")
    assert(values.display(.distance, unit: .mph, now: now).value == "--")
    assert(values.display(.averagePace, unit: .mph, now: now).value == "--")
    assert(values.display(.calories, unit: .kph, now: now).value == "--")
    assert(WatchLiveSample.cadence(stepsPerSecond: nil, timestamp: now) == nil)
    assert(WatchLiveSample.cadence(stepsPerSecond: -1, timestamp: now) == nil)
    values.elapsed = 3601
    assert(values.display(.duration, unit: .mph, now: now).value == "1:00:01")
  }
  static func displayPreferencesDoNotChangeRecordedWire() throws {
    let legacy = """
    {"schemaVersion":1,"sessionId":"b4008e58-e49c-4cae-8fac-590b0582e7d4","ownerUserId":7,"source":"APPLE_WATCH","startTimestamp":1000,"endTimestamp":1600,"distance":1609,"distanceMeasured":true,"durationSec":600,"cadence":170,"heartRate":140,"calorie":284,"gpsPoints":[],"activeSeconds":600}
    """
    let record = try JSONDecoder().decode(RunCheckpoint.self, from: Data(legacy.utf8))
    let before = try JSONSerialization.jsonObject(with: record.completedData()) as! NSDictionary
    var settings = WatchDisplaySettings()
    settings.unit = .mph
    settings.cycle(.top)
    let values = WatchMetricValues(elapsed: record.durationSec, distanceMeters: Double(record.distance), active: false, calories: Double(record.calorie))
    assert(values.display(.distance, unit: settings.unit, now: Date()).value == "1.00")
    let after = try JSONSerialization.jsonObject(with: record.completedData()) as! NSDictionary
    assert(before == after)
    assert(after["distance"] as? Int == 1609 && after["durationSec"] as? Int == 600)
    assert(after["heartRate"] as? Int == 140 && after["cadence"] as? Int == 170)
  }
}
