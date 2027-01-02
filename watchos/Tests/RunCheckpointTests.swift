import Foundation

@main
struct RunCheckpointTests {
  static func main() throws {
    warmupPointsBeforeHealthKitStartAreExcluded()
    try routeAndWalkingRunningDistance()
    try interruptedSegmentClosesAtTheLastSnapshot()
    try onlyInterruptedActiveIntervalsBecomeRecoveryGaps()
    try finishingAnInterruptedRunPreservesBothEndTimes()
    try aSurvivingWorkoutAndManualPauseNeverAddGaps()
    try pausedWorkoutRecoveredBeforeRebootKeepsItsNewTotals()
    try recoveryKeepsOriginalRunAcrossPowerCycles()
    try completionSurvivesRestartUntilExactReceipt()
    let start = Date(timeIntervalSince1970: 1000)
    var run = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000, activeSince: start)
    assert(run.elapsed(at: start.addingTimeInterval(10)) == 10)
    run.pause(at: start.addingTimeInterval(10))
    assert(run.elapsed(at: start.addingTimeInterval(100)) == 10)
    run.activeSince = start.addingTimeInterval(100)
    run.pause(at: start.addingTimeInterval(105))
    assert(run.durationSec == 15)
    do {
      _ = try run.completedData()
      assertionFailure("Missing distance must not produce an upload payload")
    } catch RunCheckpoint.CompletionError.distanceUnavailable {}
    let unmeasured = try JSONDecoder().decode(RunCheckpoint.self, from: JSONEncoder().encode(run))
    assert(unmeasured.distanceMeasured == nil)
    do {
      _ = try unmeasured.completedData()
      assertionFailure("Restored missing distance must remain ineligible")
    } catch RunCheckpoint.CompletionError.distanceUnavailable {}
    run.endTimestamp = 1015
    run.distanceMeasured = true
    var invalid = run
    invalid.endTimestamp = 999
    assert(!invalid.hasValidCompletedTimeline)
    do { _ = try invalid.completedData(); assertionFailure("Clock rollback must not enter upload queue") }
    catch RunCheckpoint.CompletionError.invalidTimeline {}
    invalid = run
    invalid.durationSec = 16
    assert(!invalid.hasValidCompletedTimeline)
    invalid = run
    invalid.gpsPoints = [.init(latitude: 37, longitude: 127, timestampMs: 1016000, speed: 1, altitude: 2, accuracy: 5)]
    assert(!invalid.hasValidCompletedTimeline)
    invalid.gpsPoints = [.init(latitude: 37, longitude: 127, timestampMs: 1002000, speed: 1, altitude: 2, accuracy: 5), .init(latitude: 37, longitude: 127, timestampMs: 1001000, speed: 1, altitude: 2, accuracy: 5)]
    assert(!invalid.hasValidCompletedTimeline)
    assert(run.hasValidCompletedTimeline)
    let measuredZero = try JSONSerialization.jsonObject(with: run.completedData()) as! [String: Any]
    assert(measuredZero["distance"] as? Int == 0)
    run.gpsPoints = [.init(latitude: 37, longitude: 127, timestampMs: 1000000, speed: 1, altitude: 2, accuracy: nil)]
    assert(!run.accepts(.init(latitude: 37, longitude: 127, timestampMs: 999000, speed: 1, altitude: 2, accuracy: 5), nowMs: 1100000))
    assert(!run.accepts(run.gpsPoints[0], nowMs: 1100000))
    assert(!run.accepts(.init(latitude: .nan, longitude: 127, timestampMs: 1001000, speed: 1, altitude: 2, accuracy: 5), nowMs: 1100000))
    assert(!run.accepts(.init(latitude: 37, longitude: 127, timestampMs: 1200000, speed: 1, altitude: 2, accuracy: 5), nowMs: 1100000))
    assert(run.accepts(.init(latitude: 37, longitude: 127, timestampMs: 1001000, speed: 1, altitude: 2, accuracy: 5), nowMs: 1100000))
    let resumedAt = Date(timeIntervalSince1970: 1005)
    let pausedPoint = RunCheckpoint.Point(latitude: 37, longitude: 127, timestampMs: 1004999, speed: 1, altitude: 2, accuracy: 5)
    var resumedPoint = pausedPoint
    resumedPoint.timestampMs = 1005000
    assert(!run.accepts(pausedPoint, nowMs: 1006000, liveStartedAt: resumedAt))
    assert(run.accepts(resumedPoint, nowMs: 1006000, liveStartedAt: resumedAt))
    let wire = try JSONSerialization.jsonObject(with: run.completedData()) as! [String: Any]
    assert(Set(wire.keys) == Set(["schemaVersion", "sessionId", "ownerUserId", "source", "startTimestamp", "endTimestamp", "distance", "durationSec", "cadence", "heartRate", "calorie", "gpsPoints"]))
    let points = wire["gpsPoints"] as! [[String: Any]]
    assert(points[0]["accuracy"] is NSNull)
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: directory) }
    let file = directory.appendingPathComponent("active.json")
    assert(RunCheckpoint.canStart(at: file))
    assert(!RunCheckpoint.canStart(at: directory.appendingPathComponent("unavailable/active.json")))
    let unreadable = Data("{\"legacy\":true}".utf8)
    try unreadable.write(to: file)
    assert(!RunCheckpoint.canStart(at: file))
    do {
      _ = try RunCheckpoint.restore(from: file)
      assertionFailure("An unknown checkpoint must not become a new run")
    } catch is DecodingError {}
    assert(RunCheckpoint.canStart(at: file))
    let archived = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
    assert(archived.count == 1 && archived[0].pathExtension == "unreadable")
    try JSONEncoder().encode(run).write(to: file, options: .atomic)
    let preserved = try Data(contentsOf: archived[0])
    assert(preserved == unreadable)
    let original = try Data(contentsOf: file)
    try FileManager.default.setAttributes([.posixPermissions: 0], ofItemAtPath: file.path)
    do {
      _ = try RunCheckpoint.restore(from: file)
      assertionFailure("A temporarily inaccessible checkpoint must not be archived")
    } catch let error as CocoaError {
      assert(error.code == .fileReadNoPermission)
    }
    assert(!RunCheckpoint.canStart(at: file))
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
    let readable = try Data(contentsOf: file)
    assert(readable == original)
    let restored = try RunCheckpoint.restore(from: file)
    assert(restored.sessionId == run.sessionId && restored.ownerUserId == 7)
    assert(restored.elapsed(at: start.addingTimeInterval(10000)) == 15)
    assert(restored.activeSince == nil)
    var segmented = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000, activeSince: start)
    segmented.items = []; segmented.distanceMeasured = true
    segmented.addSensor(heartRate: 130, cadence: 160, at: start.addingTimeInterval(1))
    segmented.distance = 500
    segmented.captureSegment(at: start.addingTimeInterval(150))
    segmented.addSensor(heartRate: 150, cadence: 180, at: start.addingTimeInterval(151))
    segmented.distance = 1000
    segmented.captureSegment(at: start.addingTimeInterval(300), force: true)
    assert(segmented.items?.map { $0.heartRate } == [130, 150])
    assert(segmented.items?.map { $0.cadence } == [160, 180])
    let recovered = try JSONDecoder().decode(RunCheckpoint.self, from: JSONEncoder().encode(segmented))
    assert(recovered.items?.map { $0.distance } == [500, 500])
    segmented.pause(at: start.addingTimeInterval(300)); segmented.endTimestamp = 1300
    let segmentWire = try JSONSerialization.jsonObject(with: segmented.completedData()) as! [String: Any]
    assert((segmentWire["items"] as? [[String: Any]])?.count == 2)
    assert(segmentWire["segmentSamples"] == nil && segmentWire["segmentDuration"] == nil)

    var fractional = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000, activeSince: start.addingTimeInterval(0.2))
    fractional.items = []
    fractional.distanceMeasured = true
    fractional.distance = 25
    fractional.captureSegment(at: start.addingTimeInterval(11.1))
    fractional.distance = 45
    fractional.pause(at: start.addingTimeInterval(18.3))
    fractional.captureSegment(at: start.addingTimeInterval(18.3), force: true)
    fractional.activeSince = start.addingTimeInterval(30.3)
    fractional.pause(at: start.addingTimeInterval(34.4))
    fractional.endTimestamp = 1034
    fractional.distance = 57
    fractional.captureSegment(at: start.addingTimeInterval(34.4), force: true)
    let completed = try JSONSerialization.jsonObject(with: fractional.completedData()) as! [String: Any]
    let completedItems = completed["items"] as! [[String: Any]]
    assert(completed["durationSec"] as? Int == 22 && completed["distance"] as? Int == 57)
    assert(completedItems.map { $0["durationSec"] as? Int } == [10, 8, 4])
    assert(completedItems.map { $0["endTimestamp"] as? Int } == [1011, 1019, 1034])
    assert(completedItems.map { $0["startTimestamp"] as? Int } == [1000, 1011, 1019])
    assert(fractional.items?[1].endTimestamp == 1018)
    fractional.items?[1].endTimestamp = 1015
    fractional.items?[2].startTimestamp = 1015
    do { _ = try fractional.completedData(); assertionFailure("A larger time discrepancy must stay out of the upload queue") }
    catch RunCheckpoint.CompletionError.invalidTimeline {}
    print("RunCheckpointTests: route, distance, pause/resume, recovery and timeline passed")
  }
  static func interruptedSegmentClosesAtTheLastSnapshot() throws {
    let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: file) }
    let savedAt = Date(timeIntervalSince1970: 1007)
    var run = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000, activeSince: savedAt, activeSeconds: 7)
    run.distanceMeasured = true
    run.distance = 21
    run.durationSec = 7
    run.items = []
    run.addSensor(heartRate: 146, at: savedAt)
    try JSONEncoder().encode(run).write(to: file, options: .atomic)
    let restored = try RunCheckpoint.restore(from: file)
    assert(restored.items?.first?.durationSec == 7 && restored.items?.first?.endTimestamp == 1007)
    assert(restored.items?.first?.distance == 21 && restored.items?.first?.heartRate == 146)
    assert(restored.elapsed(at: savedAt.addingTimeInterval(100)) == 7)
  }
  static func onlyInterruptedActiveIntervalsBecomeRecoveryGaps() throws {
    let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: file) }
    let snapshot = Date(timeIntervalSince1970: 1010.125)
    let original = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000, distance: 30, distanceMeasured: true,
                                 durationSec: 10, activeSince: snapshot, activeSeconds: 10.125)
    try JSONEncoder().encode(original).write(to: file)
    var session = try RunCheckpoint.restore(from: file)
    precondition(!session.beginWorkout(at: snapshot.addingTimeInterval(-1), owner: 7))
    precondition(!session.beginWorkout(at: snapshot.addingTimeInterval(20), owner: 8))
    precondition(session.beginWorkout(at: Date(timeIntervalSince1970: 1020.25), owner: 7))
    session.setWorkoutDistance(15)
    session.pause(at: Date(timeIntervalSince1970: 1025.25))
    session.activeSince = Date(timeIntervalSince1970: 1025.25)
    try JSONEncoder().encode(session).write(to: file)
    var next = try RunCheckpoint.restore(from: file)
    precondition(next.beginWorkout(at: Date(timeIntervalSince1970: 1030.5), owner: 7))
    next.pause(at: Date(timeIntervalSince1970: 1034))
    next.endTimestamp = 1034
    let wire = try JSONSerialization.jsonObject(with: next.completedData()) as! [String: Any]
    let gaps = wire["recoveryGaps"] as? [[String: Int64]]
    assert(gaps == [["startMs": 1010125, "endMs": 1020250], ["startMs": 1025250, "endMs": 1030500]])
    assert(next.liveRecoveryFields["recoveryGaps"] as? [[String: Int64]] == gaps)
    assert(PropertyListSerialization.propertyList(next.liveRecoveryFields, isValidFor: .binary))
    assert(wire["interruptedAtMs"] == nil && wire["interruptedFinishMs"] == nil)
    assert(next.sessionId == original.sessionId && next.durationSec == 18 && next.distance == 45)
  }
  static func finishingAnInterruptedRunPreservesBothEndTimes() throws {
    let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: file) }
    let last = Date(timeIntervalSince1970: 1700000010.25)
    let active = RunCheckpoint(ownerUserId: 7, startTimestamp: 1700000000, distance: 24, distanceMeasured: true,
                               durationSec: 10, activeSince: last, activeSeconds: 10.25)
    try JSONEncoder().encode(active).write(to: file)
    var restored = try RunCheckpoint.restore(from: file)
    assert(restored.liveRecoveryFields["interruptedAtMs"] as? Int64 == 1700000010250)
    assert(restored.liveRecoveryFields["interruptedFinishMs"] == nil)
    restored.end(at: last, requestedAt: Date(timeIntervalSince1970: 1700000050.125))
    try JSONEncoder().encode(restored).write(to: file)
    var retry = try RunCheckpoint.restore(from: file)
    retry.end(at: last, requestedAt: Date(timeIntervalSince1970: 1700000060))
    let wire = try JSONSerialization.jsonObject(with: retry.completedData()) as! [String: Any]
    assert(wire["endTimestamp"] as? Int == 1700000010 && wire["durationSec"] as? Int == 10)
    assert(wire["interruptedAtMs"] as? Int64 == 1700000010250)
    assert(wire["interruptedFinishMs"] as? Int64 == 1700000050125)
    assert(retry.liveRecoveryFields["interruptedAtMs"] as? Int64 == 1700000010250)
    assert(retry.liveRecoveryFields["interruptedFinishMs"] as? Int64 == 1700000050125)
    assert(!retry.beginWorkout(at: last.addingTimeInterval(100), owner: 7))
  }
  static func aSurvivingWorkoutAndManualPauseNeverAddGaps() throws {
    let start = Date(timeIntervalSince1970: 1000)
    var run = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000)
    assert(run.liveRecoveryFields["distanceMeasured"] as? Bool == false)
    precondition(run.beginWorkout(at: start, owner: 7))
    run.setWorkoutDistance(0)
    assert(run.liveRecoveryFields["distanceMeasured"] == nil)
    run.interrupt(at: start.addingTimeInterval(10))
    precondition(!run.reattachWorkout(start: start, owner: 8))
    precondition(!run.reattachWorkout(start: start.addingTimeInterval(1), owner: 7))
    assert(run.interruptedAtMs == 1010000)
    precondition(run.reattachWorkout(start: start, owner: 7))
    assert(run.liveRecoveryFields.isEmpty)
    run.activeSince = start.addingTimeInterval(15)
    run.pause(at: start.addingTimeInterval(25))
    run.interrupt(at: start.addingTimeInterval(30))
    run.end(at: start.addingTimeInterval(25), requestedAt: start.addingTimeInterval(55))
    let wire = try JSONSerialization.jsonObject(with: run.completedData()) as! [String: Any]
    assert(wire["interruptedAtMs"] == nil && wire["interruptedFinishMs"] == nil && wire["recoveryGaps"] == nil)
  }
  static func pausedWorkoutRecoveredBeforeRebootKeepsItsNewTotals() throws {
    let start = Date(timeIntervalSince1970: 1000)
    let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: file) }
    var run = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000, items: [])
    precondition(run.beginWorkout(at: start, owner: 7))
    run.setWorkoutDistance(25)
    run.interrupt(at: start.addingTimeInterval(10))
    run.captureSegment(at: start.addingTimeInterval(10), force: true)
    precondition(run.reattachWorkout(start: start, owner: 7))
    run.setWorkoutElapsed(20, at: start.addingTimeInterval(22))
    run.setWorkoutDistance(50)
    try JSONEncoder().encode(run).write(to: file)
    var restored = try RunCheckpoint.restore(from: file)
    let end = restored.lastMeasuredAt!
    restored.end(at: end, requestedAt: start.addingTimeInterval(50))
    restored.captureSegment(at: end, force: true)
    let wire = try JSONSerialization.jsonObject(with: restored.completedData()) as! [String: Any]
    assert(wire["durationSec"] as? Int == 20 && wire["distance"] as? Int == 50)
    assert(wire["endTimestamp"] as? Int == 1022 && wire["interruptedAtMs"] == nil)
  }
  static func recoveryKeepsOriginalRunAcrossPowerCycles() throws {
    let start = Date(timeIntervalSince1970: 1000)
    var run = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000)
    run.items = []
    let id = run.sessionId
    precondition(run.beginWorkout(at: start, owner: 7))
    run.setWorkoutDistance(60)
    run.calorie = 5
    run.setWorkoutHeartRate(120, seconds: 20)
    run.gpsPoints = [.init(latitude: 37, longitude: 127, timestampMs: 1010000, speed: 3, altitude: 1, accuracy: 5)]
    run.pause(at: start.addingTimeInterval(20))
    run.captureSegment(at: start.addingTimeInterval(20), force: true)
    let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: file) }
    try JSONEncoder().encode(run).write(to: file, options: .atomic)
    var restored = try RunCheckpoint.restore(from: file)
    let next = start.addingTimeInterval(600)
    precondition(!restored.beginWorkout(at: next, owner: 8))
    precondition(!restored.beginWorkout(at: start, owner: 7))
    precondition(restored.beginWorkout(at: next, owner: 7))
    precondition(!restored.beginWorkout(at: next, owner: 7))
    restored.setWorkoutDistance(10)
    restored.setWorkoutDistance(30)
    restored.setWorkoutDistance(2)
    restored.setWorkoutHeartRate(150, seconds: 10)
    restored.pause(at: next.addingTimeInterval(10))
    restored.setWorkoutElapsed(10, at: next.addingTimeInterval(10))
    restored.setWorkoutElapsed(1, at: next.addingTimeInterval(11))
    assert(restored.distance == 90 && restored.durationSec == 30)
    restored.captureSegment(at: next.addingTimeInterval(10), force: true)
    assert(restored.workoutBase?.calorie == 5 && restored.heartRate == 130)
    try JSONEncoder().encode(restored).write(to: file, options: .atomic)
    var final = try RunCheckpoint.restore(from: file)
    assert(final.matchesWorkout(start: next))
    assert(!final.matchesWorkout(start: start))
    precondition(final.beginWorkout(at: next.addingTimeInterval(40), owner: 7))
    final.setWorkoutDistance(15)
    final.pause(at: next.addingTimeInterval(45))
    final.setWorkoutElapsed(5, at: next.addingTimeInterval(45))
    final.endTimestamp = 1645
    final.captureSegment(at: next.addingTimeInterval(45), force: true)
    assert(!final.canResume(owner: 7))
    assert(final.sessionId == id && final.startTimestamp == 1000 && final.gpsPoints.first?.timestampMs == 1010000)
    assert(final.distance == 105 && final.durationSec == 35)
    assert(final.items?.map { $0.durationSec } == [20, 10, 5])
    assert(final.items?.map { $0.distance } == [60, 30, 15])
    let wire = try JSONSerialization.jsonObject(with: final.completedData()) as! [String: Any]
    assert(wire["workoutBase"] == nil && wire["lastMeasuredAt"] == nil)
    assert(wire["interruptedAtMs"] == nil && wire["recoveryGaps"] == nil)
  }
  static func completionSurvivesRestartUntilExactReceipt() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: dir) }
    let file = dir.appendingPathComponent("active.json")
    var run = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000, endTimestamp: 1060, distance: 180, distanceMeasured: true, durationSec: 60)
    let pending = dir.appendingPathComponent(run.sessionId + ".json")
    let completed = try run.completedData()
    try completed.write(to: pending, options: .atomic)
    // A crash after writing the final HealthKit snapshot can leave an older active.json.
    run.distance = 176
    try JSONEncoder().encode(run).write(to: file, options: .atomic)
    let recovered = try RunCheckpoint.restore(from: file)
    let result = try recovered.stageCompletion(replacing: file)
    assert(result == nil && !FileManager.default.fileExists(atPath: file.path))
    let preserved = try Data(contentsOf: pending)
    assert(preserved == completed)
    var transfers = PendingWatchTransfers()
    assert(!transfers.canSend(pending, owner: 8))
    assert(!transfers.canSend(pending, owner: nil))
    assert(transfers.canSend(pending, owner: 7))
    let wrongFile = dir.appendingPathComponent(UUID().uuidString + ".json")
    try completed.write(to: wrongFile)
    assert(!transfers.canSend(wrongFile, owner: 7))
    let ack = ["sessionId": run.sessionId, "ownerUserId": "7", "source": "APPLE_WATCH", "runningRecordId": "12"]
    try RunCheckpoint.acknowledge(ack.merging(["ownerUserId": "8"]) { _, new in new }, in: dir)
    try RunCheckpoint.acknowledge(ack.merging(["source": "WEAR_OS"]) { _, new in new }, in: dir)
    try RunCheckpoint.acknowledge(ack.merging(["runningRecordId": "0"]) { _, new in new }, in: dir)
    try RunCheckpoint.acknowledge(ack.merging(["sessionId": UUID().uuidString]) { _, new in new }, in: dir)
    assert(FileManager.default.fileExists(atPath: pending.path))
    try RunCheckpoint.acknowledge(ack, in: dir)
    try RunCheckpoint.acknowledge(ack, in: dir)
    assert(!FileManager.default.fileExists(atPath: pending.path))
    assert(FileManager.default.fileExists(atPath: wrongFile.path))
  }
  static func warmupPointsBeforeHealthKitStartAreExcluded() {
    let started = Date(timeIntervalSince1970: 1000.75)
    let run = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000, activeSince: started)
    var point = RunCheckpoint.Point(latitude: 37, longitude: 127, timestampMs: 1000749, speed: 1, altitude: 2, accuracy: 5)
    assert(!run.accepts(point, nowMs: 1001500, liveStartedAt: started))
    point.timestampMs = 1000750
    assert(run.accepts(point, nowMs: 1001500, liveStartedAt: started))
    assert(run.elapsed(at: Date(timeIntervalSince1970: 1001.5)) == 0)
  }
  static func routeAndWalkingRunningDistance() throws {
    var run = RunCheckpoint(ownerUserId: 7, startTimestamp: 1000, endTimestamp: 1060, durationSec: 60)
    run.distanceMeasured = true
    run.distance = 123
    let withoutFix = try JSONSerialization.jsonObject(with: run.completedData()) as! [String: Any]
    assert(withoutFix["distance"] as? Int == 123)
    assert((withoutFix["gpsPoints"] as? [Any])?.isEmpty == true)
    var fix = RunCheckpoint.Point(latitude: 37, longitude: 127, timestampMs: 1059000, speed: 0, altitude: 42, accuracy: 50)
    let nowMs: Int64 = 1060000
    for invalid in [-1.0, 50.01, .nan, .infinity] {
      fix.accuracy = invalid
      assert(!run.accepts(fix, nowMs: nowMs))
    }
    fix.accuracy = 50
    assert(run.accepts(fix, nowMs: nowMs))
    run.gpsPoints.append(fix)
    let withFix = try JSONSerialization.jsonObject(with: run.completedData()) as! [String: Any]
    assert(withFix["distance"] as? Int == 123)
    assert((withFix["gpsPoints"] as? [[String: Any]])?.first?["altitude"] as? Int == 42)
    run.distanceMeasured = nil
    do { _ = try run.completedData(); assertionFailure("A GPS fix cannot replace HealthKit distance") }
    catch RunCheckpoint.CompletionError.distanceUnavailable {}
  }
}
