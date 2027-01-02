import Foundation

struct RunCheckpoint: Codable {
  var schemaVersion = 1
  var sessionId = UUID().uuidString.lowercased()
  var ownerUserId: Int64
  var source = "APPLE_WATCH"
  var startTimestamp: Int
  var endTimestamp = 0
  var distance = 0
  var distanceMeasured: Bool? = nil
  var durationSec = 0
  var cadence = 0
  var heartRate = 0
  var calorie = 0
  var gpsPoints: [Point] = []
  var items: [Segment]?
  var segmentDistance: Int?
  var segmentDuration: Int?
  var segmentSamples: [SensorSample]?
  var lastHeartSampleTime: Int64?
  var lastCadenceSampleTime: Int64?
  var activeSince: Date?
  var activeSeconds: Double = 0
  var lastMeasuredAt: Date?
  private(set) var interruptedAtMs: Int64?
  private(set) var interruptedFinishMs: Int64?
  private(set) var recoveryGaps: [RecoveryGap]?
  struct RecoveryGap: Codable {
    let startMs: Int64
    let endMs: Int64
  }
  // HealthKit restarts cumulative statistics at zero after a power cycle.
  private(set) var workoutBase: WorkoutBase?
  struct WorkoutBase: Codable {
    let start: Date
    let seconds: TimeInterval
    let distance: Int
    let calorie: Int
    let heartRate: Int
  }
  func canResume(owner: Int64?) -> Bool {
    ownerUserId == owner && ownerUserId > 0 && endTimestamp == 0 && activeSince == nil
  }
  func matchesWorkout(start: Date) -> Bool {
    if let workoutBase { return abs(workoutBase.start.timeIntervalSince(start)) < 0.001 }
    return Int(start.timeIntervalSince1970) == startTimestamp
  }
  mutating func reattachWorkout(start: Date, owner: Int64) -> Bool {
    guard canResume(owner: owner), matchesWorkout(start: start) else { return false }
    // HealthKit kept measuring through an app restart, even if the session is paused now.
    interruptedAtMs = nil
    return true
  }
  mutating func interrupt(at date: Date) {
    guard activeSince != nil, endTimestamp == 0 else { return }
    pause(at: date)
    interruptedAtMs = Int64(date.timeIntervalSince1970 * 1000)
  }
  mutating func beginWorkout(at date: Date, owner: Int64) -> Bool {
    guard canResume(owner: owner), date >= (lastMeasuredAt ?? Date(timeIntervalSince1970: Double(startTimestamp))) else { return false }
    if let startMs = interruptedAtMs {
      let endMs = Int64(date.timeIntervalSince1970 * 1000)
      guard endMs >= startMs else { return false }
      if endMs > startMs { recoveryGaps = (recoveryGaps ?? []) + [RecoveryGap(startMs: startMs, endMs: endMs)] }
      interruptedAtMs = nil
    }
    workoutBase = WorkoutBase(start: date, seconds: activeSeconds, distance: distance, calorie: calorie, heartRate: heartRate)
    activeSince = date
    return true
  }
  mutating func end(at measuredEnd: Date, requestedAt: Date) {
    guard endTimestamp == 0 else { return }
    pause(at: measuredEnd)
    endTimestamp = Int(measuredEnd.timeIntervalSince1970)
    if let start = interruptedAtMs {
      let finish = Int64(requestedAt.timeIntervalSince1970 * 1000)
      if finish >= start { interruptedFinishMs = finish }
    }
  }
  // WatchConnectivity accepts property lists, while the outbox uses the same fields via Codable.
  var liveRecoveryFields: [String: Any] {
    var fields: [String: Any] = [:]
    if distanceMeasured != true { fields["distanceMeasured"] = false }
    if let interruptedAtMs { fields["interruptedAtMs"] = interruptedAtMs }
    if let interruptedFinishMs { fields["interruptedFinishMs"] = interruptedFinishMs }
    if let recoveryGaps { fields["recoveryGaps"] = recoveryGaps.map { ["startMs": $0.startMs, "endMs": $0.endMs] } }
    return fields
  }
  mutating func setWorkoutElapsed(_ seconds: TimeInterval, at date: Date) {
    guard seconds.isFinite && seconds >= 0 else { return }
    let elapsed = (workoutBase?.seconds ?? 0) + seconds
    guard elapsed > activeSeconds else { return }
    activeSeconds = elapsed
    lastMeasuredAt = date
    durationSec = Int(activeSeconds)
  }
  mutating func setWorkoutDistance(_ meters: Double) {
    guard meters.isFinite && meters >= 0 else { return }
    distance = max(distance, (workoutBase?.distance ?? 0) + Int(meters.rounded()))
    distanceMeasured = true
  }
  mutating func setWorkoutHeartRate(_ bpm: Double, seconds: TimeInterval) {
    guard bpm.isFinite, bpm > 0, seconds.isFinite, seconds > 0 else { return }
    let previous = workoutBase?.heartRate ?? 0
    let priorSeconds = previous > 0 ? workoutBase?.seconds ?? 0 : 0
    heartRate = min(255, Int((Double(previous) * priorSeconds + bpm * seconds) / (priorSeconds + seconds)))
  }
  struct Point: Codable {
    var latitude: Double; var longitude: Double; var timestampMs: Int64
    var speed: Double; var altitude: Double; var accuracy: Double?
  }
  struct Segment: Codable {
    var distance: Int; var durationSec: Int; var cadence: Int; var heartRate: Int
    var minHeartRate = 0; var maxHeartRate = 0; var orderIndex: Int
    var startTimestamp: Int; var endTimestamp: Int
    var gpsPoints: [Point] = []
  }
  struct SensorSample: Codable {
    var timestampMs: Int64; var heartRate: Double?; var cadence: Double?
  }
  mutating func addSensor(heartRate: Double? = nil, cadence: Double? = nil, at date: Date) {
    guard items != nil, activeSince != nil else { return }
    let time = Int64(date.timeIntervalSince1970 * 1000)
    var heart: Double?, steps: Double?
    if let value = heartRate, value.isFinite, value > 0, value <= 255, time > (lastHeartSampleTime ?? 0) {
      heart = value; lastHeartSampleTime = time
    }
    if let value = cadence, value.isFinite, value >= 0, value <= 255, time > (lastCadenceSampleTime ?? 0) {
      steps = value; lastCadenceSampleTime = time
    }
    if heart != nil || steps != nil { segmentSamples = (segmentSamples ?? []) + [SensorSample(timestampMs: time, heartRate: heart, cadence: steps)] }
  }
  mutating func captureSegment(at date: Date, force: Bool = false) {
    guard distanceMeasured == true, var segments = items else { return }
    let duration = elapsed(at: date), seconds = duration - (segmentDuration ?? 0)
    let meters = distance - (segmentDistance ?? 0), end = Int(date.timeIntervalSince1970)
    guard meters >= 0, seconds >= 0, force || seconds >= 10 else { return }
    if seconds == 0 {
      guard !segments.isEmpty else { return }
      segments[segments.count - 1].distance += meters; segments[segments.count - 1].endTimestamp = end
    } else {
      let samples = segmentSamples ?? []
      func average(_ read: (SensorSample) -> Double?) -> Int {
        let values = samples.compactMap(read)
        return values.isEmpty ? 0 : Int((values.reduce(0, +) / Double(values.count)).rounded())
      }
      segments.append(Segment(distance: meters, durationSec: seconds, cadence: average { $0.cadence },
        heartRate: average { $0.heartRate }, orderIndex: segments.count,
        startTimestamp: segments.last?.endTimestamp ?? startTimestamp, endTimestamp: end))
    }
    items = segments; segmentDistance = distance; segmentDuration = duration; segmentSamples = []
  }
  static func canStart(at file: URL) -> Bool {
    let entries = try? FileManager.default.contentsOfDirectory(atPath: file.deletingLastPathComponent().path)
    return entries?.contains(file.lastPathComponent) == false
  }

  static func restore(from file: URL) throws -> RunCheckpoint {
    let data = try Data(contentsOf: file)
    do {
      var saved = try JSONDecoder().decode(Self.self, from: data)
      if let interruptedAt = saved.activeSince {
        saved.interrupt(at: interruptedAt)
        saved.captureSegment(at: interruptedAt, force: true)
      }
      return saved
    } catch {
      let archive = file.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + ".unreadable")
      try FileManager.default.moveItem(at: file, to: archive)
      throw error
    }
  }

  func accepts(_ point: Point, nowMs: Int64, liveStartedAt: Date = .distantPast) -> Bool {
    point.timestampMs >= Int64(liveStartedAt.timeIntervalSince1970 * 1000) &&
    point.latitude.isFinite && point.longitude.isFinite && point.altitude.isFinite && point.speed.isFinite &&
      (-90...90).contains(point.latitude) && (-180...180).contains(point.longitude) &&
      point.timestampMs >= Int64(startTimestamp) * 1000 && point.timestampMs <= nowMs &&
      point.timestampMs > (gpsPoints.last?.timestampMs ?? 0) &&
      (point.accuracy.map { $0.isFinite && $0 >= 0 && $0 <= 50 } ?? true)
  }
  var hasValidCompletedTimeline: Bool {
    guard endTimestamp >= startTimestamp, durationSec >= 0, durationSec <= endTimestamp - startTimestamp else { return false }
    if let items, !items.isEmpty {
      guard items.count <= 10000, items.reduce(0, { $0 + $1.distance }) == distance,
        items.reduce(0, { $0 + $1.durationSec }) == durationSec else { return false }
      var previousEnd = startTimestamp
      for (index, item) in items.enumerated() {
        guard item.orderIndex == index, item.startTimestamp >= previousEnd, item.endTimestamp <= endTimestamp,
          item.durationSec >= 0, item.durationSec <= item.endTimestamp - item.startTimestamp,
          item.distance >= 0, item.distance == 0 || item.durationSec > 0 else { return false }
        previousEnd = item.endTimestamp
      }
    }
    var previous: Int64 = -1
    for point in gpsPoints {
      guard point.timestampMs >= Int64(startTimestamp) * 1000,
        point.timestampMs <= Int64(endTimestamp) * 1000 + 999,
        point.timestampMs > previous else { return false }
      previous = point.timestampMs
    }
    return true
  }
  enum CompletionError: Error { case distanceUnavailable, invalidTimeline }
  static func completedOwner(_ file: URL, id: String) throws -> Int64? {
    guard UUID(uuidString: id) != nil, let saved = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any],
          saved["source"] as? String == "APPLE_WATCH", saved["sessionId"] as? String == id,
          let owner = saved["ownerUserId"] as? Int64, owner > 0 else { return nil }
    return owner
  }
  func stageCompletion(replacing checkpoint: URL) throws -> CompletionError? {
    guard UUID(uuidString: sessionId) != nil, source == "APPLE_WATCH", ownerUserId > 0 else { throw CocoaError(.fileReadCorruptFile) }
    let directory = checkpoint.deletingLastPathComponent()
    let completed = directory.appendingPathComponent(sessionId + ".json")
    var issue: CompletionError?
    do {
      if FileManager.default.fileExists(atPath: completed.path) {
        // A restart between the two file operations must preserve the final builder totals.
        guard try Self.completedOwner(completed, id: sessionId) == ownerUserId else { throw CocoaError(.fileWriteFileExists) }
      } else {
        try completedData().write(to: completed, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      }
    } catch let error as CompletionError {
      issue = error
      let reason = error == .distanceUnavailable ? "unmeasured" : "invalidtimeline"
      try JSONEncoder().encode(self).write(to: directory.appendingPathComponent(sessionId + "." + reason),
                                          options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
    try FileManager.default.removeItem(at: checkpoint)
    return issue
  }
  static func acknowledge(_ receipt: [String: Any], in directory: URL) throws {
    guard let id = receipt["sessionId"] as? String, UUID(uuidString: id) != nil,
          receipt["source"] as? String == "APPLE_WATCH", let owner = receipt["ownerUserId"] as? String,
          let server = receipt["runningRecordId"] as? String, (Int64(server) ?? 0) > 0 else { return }
    let url = directory.appendingPathComponent(id.lowercased() + ".json")
    guard FileManager.default.fileExists(atPath: url.path), let saved = try completedOwner(url, id: id),
          String(saved) == owner else { return }
    try FileManager.default.removeItem(at: url)
  }
  func completedData() throws -> Data {
    guard distanceMeasured == true else { throw CompletionError.distanceUnavailable }
    var completed = self
    try completed.alignSegmentSeconds()
    guard completed.hasValidCompletedTimeline else { throw CompletionError.invalidTimeline }
    var object = try JSONSerialization.jsonObject(with: JSONEncoder().encode(completed)) as? [String: Any] ?? [:]
    object.removeValue(forKey: "distanceMeasured")
    object.removeValue(forKey: "activeSeconds")
    object.removeValue(forKey: "activeSince")
    object.removeValue(forKey: "lastMeasuredAt")
    object.removeValue(forKey: "workoutBase")
    for key in ["segmentDistance", "segmentDuration", "segmentSamples", "lastHeartSampleTime", "lastCadenceSampleTime"] { object.removeValue(forKey: key) }
    object["gpsPoints"] = gpsPoints.map { point -> [String: Any] in
      ["latitude": point.latitude, "longitude": point.longitude, "timestampMs": point.timestampMs,
       "speed": point.speed, "altitude": point.altitude, "accuracy": point.accuracy.map { $0 as Any } ?? NSNull()]
    }
    return try JSONSerialization.data(withJSONObject: object)
  }
  private mutating func alignSegmentSeconds() throws {
    guard let original = items, !original.isEmpty, !hasValidCompletedTimeline else { return }
    guard endTimestamp >= startTimestamp, durationSec >= 0, durationSec <= endTimestamp - startTimestamp,
      original.allSatisfy({ $0.durationSec >= 0 }),
      original.reduce(0, { $0 + $1.durationSec }) == durationSec else { throw CompletionError.invalidTimeline }

    // Activity totals and epoch boundaries truncate independently. Move only
    // internal boundaries by up to one second to accommodate the rounding carry.
    var aligned = original
    var remaining = durationSec
    var previousEnd = startTimestamp
    var previousOriginalEnd = startTimestamp
    for (index, segment) in original.enumerated() {
      guard segment.startTimestamp >= previousOriginalEnd, segment.endTimestamp >= segment.startTimestamp,
        segment.endTimestamp <= endTimestamp else { throw CompletionError.invalidTimeline }
      let contiguous = segment.startTimestamp == previousOriginalEnd
      remaining -= segment.durationSec
      let latestEnd = endTimestamp - remaining
      let start = contiguous ? previousEnd : min(max(segment.startTimestamp, previousEnd), latestEnd - segment.durationSec)
      let end = min(max(segment.endTimestamp, start + segment.durationSec), latestEnd)
      guard abs(start - segment.startTimestamp) <= 1, abs(end - segment.endTimestamp) <= 1 else {
        throw CompletionError.invalidTimeline
      }
      aligned[index].startTimestamp = start
      aligned[index].endTimestamp = end
      previousEnd = end
      previousOriginalEnd = segment.endTimestamp
    }
    items = aligned
  }
  mutating func pause(at now: Date) {
    if let since = activeSince {
      activeSeconds += max(0, now.timeIntervalSince(since))
      lastMeasuredAt = now
    }
    activeSince = nil
    durationSec = Int(activeSeconds)
  }
  func elapsed(at now: Date) -> Int { Int(activeSeconds + (activeSince.map { max(0, now.timeIntervalSince($0)) } ?? 0)) }
}

// Completed files are immutable until acknowledged. Cache only their owners between retries.
struct PendingWatchTransfers {
  private var owners: [String: Int64] = [:]
  mutating func canSend(_ file: URL, owner: Int64?) -> Bool {
    guard let owner, owner > 0 else { return false }
    let id = file.deletingPathExtension().lastPathComponent
    if owners[id] == nil {
      do { owners[id] = try RunCheckpoint.completedOwner(file, id: id) ?? 0 }
      catch { return false }
    }
    return owners[id] == owner
  }
  mutating func forget(_ id: String) { owners[id] = nil }
}

