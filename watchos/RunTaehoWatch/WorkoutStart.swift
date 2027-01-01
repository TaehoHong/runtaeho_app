import CoreLocation
import Foundation

// HealthKit can wake the app before WatchConnectivity supplies the request ID.
// The activity and collection callbacks also arrive independently.
struct WorkoutStart {
  private(set) var sessionID: String?
  let isLocal: Bool
  private(set) var isCommitted = false
  private var countedDown = false
  private var prepared = false
  private var running = false
  private var collecting = false

  init(local: Bool = false) { isLocal = local }

  var readyID: String? { prepared && !isCommitted ? sessionID : nil }
  var isActive: Bool { running && collecting }
  var pendingMetrics: Bool { (countedDown || isCommitted) && !isActive }
  var confirmOnWatch: Bool { isLocal && isActive }

  mutating func bind(_ id: String) -> Bool {
    guard !isLocal, !isCommitted, sessionID == nil || sessionID == id else { return false }
    sessionID = id
    return true
  }

  @discardableResult mutating func didPrepare() -> Bool {
    prepared = true
    return commitLocalIfReady()
  }

  mutating func finishCountdown() -> Bool {
    guard isLocal else { return false }
    countedDown = true
    return commitLocalIfReady()
  }

  private mutating func commitLocalIfReady() -> Bool {
    guard countedDown, prepared, !isCommitted else { return false }
    isCommitted = true
    return true
  }

  mutating func commit(_ id: String) -> Bool {
    guard readyID == id else { return false }
    isCommitted = true
    return true
  }

  mutating func didStartActivity() { if isCommitted { running = true } }
  mutating func didStartCollection() { if isCommitted { collecting = true } }
}

// Development-only timestamps. These observations never gate a workout or become part of a run.
struct WatchStartTiming {
  enum Event: String {
    case appInit, watchEntry, gpsRequest, firstFix, workoutStart, confirmed, firstRoute
  }
  var sessionID: String?
  private var times: [String: Int64] = [:]
  private var waitingSince: Date?
  private var copiesLeft = 0

  mutating func mark(_ event: Event, at date: Date = Date()) {
    guard times[event.rawValue] == nil else { return }
    times[event.rawValue] = Int64(date.timeIntervalSince1970 * 1000)
    if event == .gpsRequest { waitingSince = date }
    copiesLeft = 3
  }

  mutating func receive(_ locations: [CLLocation], at now: Date = Date()) {
    guard let request = waitingSince, locations.contains(where: { point in
      point.timestamp >= request && point.timestamp <= now && now.timeIntervalSince(point.timestamp) < 30 &&
        (0...50).contains(point.horizontalAccuracy) && CLLocationCoordinate2DIsValid(point.coordinate) &&
        point.altitude.isFinite
    }) else { return }
    waitingSince = nil
    mark(.firstFix, at: now)
  }

  // Repeat changed snapshots on existing live replies to tolerate a dropped message.
  mutating func payload(for id: String) -> [String: Int64]? {
    guard sessionID == id, copiesLeft > 0 else { return nil }
    copiesLeft -= 1
    return times
  }
}
