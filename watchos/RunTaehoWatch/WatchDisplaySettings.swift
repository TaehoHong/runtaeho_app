import Foundation

enum WatchRunPermission: String {
  case health = "건강 권한을 확인하세요."
  case location = "위치 권한을 확인하세요."

  static func missing(health: Bool, location: Bool) -> Self? {
    if !health { return .health }
    return location ? nil : .location
  }
}

struct WatchStartCountdown: Equatable {
  let start: ContinuousClock.Instant
  var deadline: ContinuousClock.Instant { start + .seconds(3) }

  func frame(at now: ContinuousClock.Instant, reduceMotion: Bool) -> (digit: Int, scale: Double)? {
    guard now < deadline else { return nil }
    let elapsed = max(0, (now - start) / .seconds(1))
    let digit = 3 - Int(elapsed)
    if reduceMotion { return (digit, 1) }
    let t = elapsed - floor(elapsed)
    let zoom = 0.12 * pow(max(0, 1 - t / 0.23), 3)
    let shrink = 0.10 * pow(max(0, (t - 0.86) / 0.14), 2)
    return (digit, 1 + zoom - shrink)
  }
}

enum WatchFinishHold: Equatable {
  case idle, holding(until: ContinuousClock.Instant), cancelled

  mutating func update(inside: Bool, at now: ContinuousClock.Instant) {
    guard inside else { self = .cancelled; return }
    if self == .idle { self = .holding(until: now + .seconds(3)) }
  }

  func remaining(at now: ContinuousClock.Instant) -> Int? {
    guard case .holding(let deadline) = self else { return nil }
    return max(0, Int(ceil((deadline - now) / .seconds(1))))
  }
}

enum WatchMetric: String, CaseIterable, Codable {
  case distance, duration, currentPace, averagePace, heartRate, cadence, speed, calories
  var label: String {
    switch self {
    case .distance: return "거리"
    case .duration: return "시간"
    case .currentPace: return "현재 페이스"
    case .averagePace: return "평균 페이스"
    case .heartRate: return "심박"
    case .cadence: return "케이던스"
    case .speed: return "속도"
    case .calories: return "칼로리"
    }
  }
}
enum WatchMetricSlot: String, CaseIterable, Codable, Identifiable {
  case top, middle, bottomLeft, bottomRight
  var id: String { rawValue }
  var defaults: [WatchMetric] {
    switch self {
    case .top: return [.currentPace, .averagePace, .speed]
    case .middle: return [.duration, .distance]
    case .bottomLeft: return [.heartRate, .calories]
    case .bottomRight: return [.cadence, .averagePace]
    }
  }
}
enum WatchDisplayUnit: String, CaseIterable, Codable {
  case kph = "KPH", mph = "MPH"
  var metersPerDistance: Double { self == .kph ? 1000 : 1609.344 }
  var distance: String { self == .kph ? "km" : "mi" }
  var pace: String { self == .kph ? "min/km" : "min/mi" }
  var speed: String { self == .kph ? "km/h" : "mph" }
}

struct WatchDisplaySettings: Codable, Equatable {
  private struct Selection: Codable, Equatable { var favorites: [WatchMetric]; var active: WatchMetric }
  var unit = WatchDisplayUnit.kph
  private var slots: [String: Selection] = [:]
  init() {}
  private static let storageKey = "watchDisplaySettings.v1"
  func favorites(for slot: WatchMetricSlot) -> [WatchMetric] {
    let saved = slots[slot.rawValue]?.favorites ?? slot.defaults
    let ordered = WatchMetric.allCases.filter { saved.contains($0) }
    return ordered.isEmpty ? WatchMetric.allCases.filter { slot.defaults.contains($0) } : Array(ordered.prefix(3))
  }
  func active(for slot: WatchMetricSlot) -> WatchMetric {
    let selected = favorites(for: slot)
    let active = slots[slot.rawValue]?.active ?? slot.defaults[0]
    return selected.contains(active) ? active : selected[0]
  }
  mutating func cycle(_ slot: WatchMetricSlot) {
    let selected = favorites(for: slot)
    let index = selected.firstIndex(of: active(for: slot)) ?? 0
    slots[slot.rawValue] = Selection(favorites: selected, active: selected[(index + 1) % selected.count])
  }
  @discardableResult mutating func toggle(_ metric: WatchMetric, in slot: WatchMetricSlot) -> Bool {
    var selected = favorites(for: slot)
    let current = active(for: slot)
    if selected.contains(metric) {
      guard selected.count > 1 else { return false }
      selected.removeAll { $0 == metric }
    } else {
      guard selected.count < 3 else { return false }
      selected.append(metric)
    }
    selected = WatchMetric.allCases.filter { selected.contains($0) }
    slots[slot.rawValue] = Selection(favorites: selected, active: selected.contains(current) ? current : selected[0])
    return true
  }
  static func load(from defaults: UserDefaults = .standard) -> Self {
    guard let data = defaults.data(forKey: storageKey),
      let decoded = try? JSONDecoder().decode(Self.self, from: data) else { return Self() }
    // Accessors normalize duplicate/empty/oversized selections and invalid active values.
    return decoded
  }
  func save(to defaults: UserDefaults = .standard) {
    if let data = try? JSONEncoder().encode(self) { defaults.set(data, forKey: Self.storageKey) }
  }
}

struct WatchLiveSample {
  let value: Double
  let timestamp: Date
  static func gpsSpeed(_ metersPerSecond: Double, accuracy: Double, timestamp: Date) -> Self? {
    guard metersPerSecond.isFinite, metersPerSecond >= 0, accuracy.isFinite, accuracy >= 0 else { return nil }
    return Self(value: metersPerSecond, timestamp: timestamp)
  }
  static func cadence(stepsPerSecond: Double?, timestamp: Date) -> Self? {
    guard let value = stepsPerSecond, value.isFinite, value >= 0, (value * 60).isFinite else { return nil }
    return Self(value: value * 60, timestamp: timestamp)
  }
  func value(at now: Date) -> Double? {
    let age = now.timeIntervalSince(timestamp)
    return value.isFinite && value >= 0 && age >= 0 && age <= 30 ? value : nil
  }
}
struct WatchMetricValues {
  static let awaitingStart = WatchMetricValues(elapsed: 0, distanceMeters: nil, active: false, pending: true)
  private static let speedExpirySeconds: TimeInterval = 5
  private static let maxRunningMetersPerSecond = 10.0
  var elapsed: Int
  var distanceMeters: Double?
  var active: Bool
  var pausedAt: Date?
  var speed: WatchLiveSample?
  var heartRate: WatchLiveSample?
  var cadence: WatchLiveSample?
  var calories: Double?
  var pending = false
  func currentSpeed(at now: Date) -> Double? {
    guard let time = active ? now : pausedAt, let speed,
      time.timeIntervalSince(speed.timestamp) < Self.speedExpirySeconds,
      speed.value <= Self.maxRunningMetersPerSecond else { return nil }
    return speed.value(at: time)
  }
  struct Display { let value: String; let unit: String }
  func display(_ metric: WatchMetric, unit: WatchDisplayUnit, now: Date) -> Display {
    func number(_ value: Double?, digits: Int = 0, suffix: String) -> Display {
      guard let value, value.isFinite, value >= 0 else { return Display(value: "--", unit: suffix) }
      return Display(value: String(format: "%.*f", digits, value), unit: suffix)
    }
    func pace(_ seconds: Double?) -> Display {
      guard let seconds, seconds.isFinite, seconds > 0, seconds <= Double(Int32.max) else { return Display(value: "--", unit: unit.pace) }
      let rounded = Int(seconds.rounded())
      return Display(value: String(format: "%d'%02d\"", rounded / 60, rounded % 60), unit: unit.pace)
    }
    func reading(_ sample: WatchLiveSample?) -> Double? {
      guard let time = active ? now : pausedAt else { return nil }
      return sample?.value(at: time)
    }
    let currentSpeed = currentSpeed(at: now)
    switch metric {
    case .distance: return number(distanceMeters.map { $0 / unit.metersPerDistance }, digits: 2, suffix: unit.distance)
    case .duration:
      if pending { return Display(value: "--", unit: "") }
      let seconds = max(0, elapsed)
      return Display(value: seconds >= 3600 ? String(format: "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60) : String(format: "%02d:%02d", seconds / 60, seconds % 60), unit: "")
    case .currentPace: return pace(currentSpeed.flatMap { $0 > 0 ? unit.metersPerDistance / $0 : nil })
    case .averagePace: return pace(distanceMeters.flatMap { $0 > 0 && elapsed > 0 ? Double(elapsed) * unit.metersPerDistance / $0 : nil })
    case .speed: return number(currentSpeed.map { $0 * 3600 / unit.metersPerDistance }, digits: 1, suffix: unit.speed)
    case .heartRate: return number(reading(heartRate).flatMap { $0 > 0 ? $0 : nil }, suffix: "bpm")
    case .cadence: return number(reading(cadence), suffix: "spm")
    case .calories: return number(calories, suffix: "kcal")
    }
  }
}

// A phone-owned run uses the same tiles without creating a second checkpoint.
struct PhoneRun {
  let sessionId: String
  let state: String
  let updatedAt: Date
  let distance: Double
  let elapsed: Int
  private let metrics: WatchMetricValues

  init?(_ data: [String: Any], owner: Int64?, now: Date) {
    guard let owner, data["ownerUserId"] as? String == String(owner),
      let id = data["sessionId"] as? String, !id.isEmpty,
      let state = data["state"] as? String, ["running", "paused", "finished"].contains(state),
      let timestamp = data["updatedAtMs"] as? NSNumber,
      let meters = data["distanceMeters"] as? NSNumber, meters.doubleValue >= 0,
      let seconds = data["elapsedSec"] as? NSNumber, seconds.intValue >= 0 else { return nil }
    let date = Date(timeIntervalSince1970: timestamp.doubleValue / 1000)
    guard (-5...60).contains(now.timeIntervalSince(date)) else { return nil }
    sessionId = id
    self.state = state
    updatedAt = date
    distance = meters.doubleValue
    elapsed = seconds.intValue
    func sample(_ key: String) -> WatchLiveSample? {
      (data[key] as? NSNumber).map { WatchLiveSample(value: $0.doubleValue, timestamp: date) }
    }
    metrics = WatchMetricValues(elapsed: seconds.intValue, distanceMeters: meters.doubleValue,
      active: state == "running", pausedAt: state == "paused" ? date : nil,
      speed: sample("speed"), heartRate: sample("heartRate"), cadence: sample("cadence"),
      calories: (data["calories"] as? NSNumber)?.doubleValue)
  }

  func values(at now: Date) -> WatchMetricValues {
    let delta = state == "running" ? max(0, Int(now.timeIntervalSince(updatedAt))) : 0
    var values = metrics
    values.elapsed += delta
    return values
  }
}
