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
