import Foundation
import HealthKit
import CoreLocation
import CoreMotion
import WatchConnectivity

final class RunRecorder: NSObject, ObservableObject, HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate, CLLocationManagerDelegate, WCSessionDelegate {
  static let gpsWarning = "GPS 수신을 확인하세요."
  @Published var record: RunCheckpoint?
  @Published var owner: Int64?
  @Published private(set) var avatar: WatchAvatar?
  @Published private(set) var completedAt: Date?
  @Published var errorMessage: String?
  @Published var finishing = false
  @Published private(set) var phoneRun: PhoneRun?
  @Published var result: WatchMetricValues?
  private var pausedValues: WatchMetricValues?
  @Published private var liveSpeed: WatchLiveSample?
  @Published private var liveHeartRate: WatchLiveSample?
  @Published private var liveCadence: WatchLiveSample?
  @Published private var measuredCalories: Double?
  private let pedometer = CMPedometer()
  private var liveGeneration = 0
  private var liveStartedAt = Date.distantFuture
  private var starting = false
  private let health = HKHealthStore()
  private let location = CLLocationManager()
  private var workout: HKWorkoutSession?
  private var builder: HKLiveWorkoutBuilder?
  private var route: HKWorkoutRouteBuilder?
  private var timer: Timer?
  private let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Runs")
  private var checkpoint: URL { directory.appendingPathComponent("active.json") }
  var canStart: Bool { phoneRun == nil && result == nil && owner != nil && RunCheckpoint.canStart(at: checkpoint) }
  override init() {
    super.init()
    location.delegate = self
    location.activityType = .fitness
    location.desiredAccuracy = kCLLocationAccuracyBest
    do {
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      if try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil).contains(where: { $0.pathExtension == "unmeasured" }) {
        errorMessage = "거리 측정이 없는 기록은 기기에 보관되어 있습니다. 서버에 전송되지 않습니다."
      }
      if try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil).contains(where: { $0.pathExtension == "invalidtimeline" }) {
        errorMessage = "시계 변경으로 확인이 필요한 기록은 기기에 보관되어 있습니다. 서버에 전송되지 않습니다."
      }
      if FileManager.default.fileExists(atPath: checkpoint.path) {
        record = try RunCheckpoint.restore(from: checkpoint)
        errorMessage = "기록이 복구되었습니다. 종료하여 저장하세요."
      }
    } catch { errorMessage = "저장된 기록을 읽지 못했습니다." }
    if let context = UserDefaults.standard.dictionary(forKey: "watchOwnerContext") {
      updateOwner(context)
    } else {
      owner = UserDefaults.standard.object(forKey: "ownerUserId") as? Int64
    }
    if WCSession.isSupported() { WCSession.default.delegate = self; WCSession.default.activate() }
    timer = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
      guard let self else { return }
      if let run = self.phoneRun, Date().timeIntervalSince(run.updatedAt) > 60 { self.phoneRun = nil }
      if self.record != nil { self.persist() }
      self.transferPending()
    }
  }
  @discardableResult private func persist() -> Bool {
    guard var value = record else { return false }
    let now = Date()
    if value.activeSince != nil { value.captureSegment(at: now) }
    if value.activeSince != nil { value.pause(at: now); value.activeSince = now }
    do { try JSONEncoder().encode(value).write(to: checkpoint, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]); record = value; return true }
    catch { errorMessage = "기록 저장 실패. 저장 공간을 확인하세요."; return false }
  }
  func requestExtraMetrics() {
    let calories = HKQuantityType(.activeEnergyBurned)
    health.requestAuthorization(toShare: [calories], read: [calories, HKQuantityType(.heartRate)]) { success, _ in
      if !success { DispatchQueue.main.async { self.errorMessage = "건강 권한을 확인하세요." } }
    }
  }
  func requestCadence() {
    guard CMPedometer.isCadenceAvailable() else { return }
    let now = Date()
    pedometer.queryPedometerData(from: now.addingTimeInterval(-1), to: now) { _, _ in
      DispatchQueue.main.async { self.objectWillChange.send() }
    }
  }
  func start() {
    guard record == nil, !starting, canStart, let owner, owner > 0 else { return }
    starting = true
    clearLiveMetrics()
    measuredCalories = nil
    errorMessage = nil
    let types: Set<HKSampleType> = [HKObjectType.workoutType(), HKSeriesType.workoutRoute(), HKQuantityType(.distanceWalkingRunning)]
    health.requestAuthorization(toShare: types, read: [HKQuantityType(.distanceWalkingRunning)]) { [weak self] success, error in
      DispatchQueue.main.async {
        guard let self else { return }
        self.starting = false
        guard success, error == nil else { self.errorMessage = "건강 권한을 확인하세요."; return }
        guard self.canStart, self.owner == owner else { return }
        do {
          let configuration = HKWorkoutConfiguration(); configuration.activityType = .running; configuration.locationType = .outdoor
          let workout = try HKWorkoutSession(healthStore: self.health, configuration: configuration)
          let builder = workout.associatedWorkoutBuilder()
          builder.dataSource = HKLiveWorkoutDataSource(healthStore: self.health, workoutConfiguration: configuration)
          workout.delegate = self; builder.delegate = self
          self.workout = workout; self.builder = builder
          self.route = HKWorkoutRouteBuilder(healthStore: self.health, device: .local())
          let now = Date()
          self.completedAt = nil
          self.record = RunCheckpoint(ownerUserId: owner, startTimestamp: Int(now.timeIntervalSince1970), activeSince: now)
          self.record?.items = []
          guard self.persist() else { self.record = nil; return }
          workout.startActivity(with: now)
          builder.beginCollection(withStart: now) { success, _ in if !success { DispatchQueue.main.async { self.errorMessage = "운동 측정 시작 실패" } } }
          if self.location.authorizationStatus == .notDetermined { self.location.requestWhenInUseAuthorization() }
          self.location.startUpdatingLocation()
        } catch { self.errorMessage = "운동 측정을 시작하지 못했습니다." }
      }
    }
  }
  func metricValues(at now: Date) -> WatchMetricValues {
    if let pausedValues { return pausedValues }
    let active = record?.activeSince != nil && !finishing && workout != nil
    return WatchMetricValues(elapsed: record?.elapsed(at: now) ?? 0,
      distanceMeters: record?.distanceMeasured == true ? record.map { Double($0.distance) } : nil,
      active: active, speed: liveSpeed, heartRate: liveHeartRate, cadence: liveCadence,
      calories: measuredCalories)
  }
  private func clearLiveMetrics() {
    pausedValues = nil
    liveGeneration += 1
    liveSpeed = nil; liveHeartRate = nil; liveCadence = nil
    liveStartedAt = .distantFuture
    pedometer.stopUpdates()
  }
  private func startLiveMetrics(at date: Date) {
    clearLiveMetrics()
    liveStartedAt = date
    guard CMPedometer.isCadenceAvailable(), CMPedometer.authorizationStatus() == .authorized else { return }
    let generation = liveGeneration
    pedometer.startUpdates(from: date) { [weak self] data, error in
      DispatchQueue.main.async {
        guard let self, self.liveGeneration == generation, self.record?.activeSince != nil else { return }
        guard error == nil, let data, let cadence = data.currentCadence?.doubleValue,
          cadence.isFinite, cadence >= 0, data.endDate >= self.liveStartedAt else {
          self.liveCadence = nil
          return
        }
        self.liveCadence = WatchLiveSample.cadence(stepsPerSecond: cadence, timestamp: data.endDate)
        self.record?.addSensor(cadence: cadence * 60, at: data.endDate)
      }
    }
  }
  var hasLiveSession: Bool { workout != nil }
  func togglePause() {
    guard workout != nil, !finishing else { return }
    if record?.activeSince != nil { workout?.pause() }
    else { workout?.resume() }
  }
  func finish() {
    guard !finishing, record != nil else { return }
    finishing = true
    let endedAt = Date()
    clearLiveMetrics()
    record?.pause(at: endedAt); record?.endTimestamp = Int(endedAt.timeIntervalSince1970)
    guard persist() else { finishing = false; return }
    location.stopUpdatingLocation()
    let completedBuilder = builder
    let completedRoute = route
    workout?.end()
    guard let completedBuilder else { record?.captureSegment(at: endedAt, force: true); finalizeRecord(); return }
    completedBuilder.endCollection(withEnd: endedAt) { success, _ in
      DispatchQueue.main.async {
        guard success else { self.finishing = false; self.errorMessage = "운동 종료 실패. 다시 종료하세요."; return }
        self.updateMetrics(completedBuilder)
        self.record?.activeSeconds = completedBuilder.elapsedTime(at: endedAt)
        self.record?.durationSec = max(0, Int(completedBuilder.elapsedTime(at: endedAt)))
        self.record?.captureSegment(at: endedAt, force: true)
        guard let id = self.record?.sessionId, self.finalizeRecord() else { return }
        completedBuilder.addMetadata(["com.runtaeho.watchSessionId": id]) { success, _ in
          guard success else { DispatchQueue.main.async { self.errorMessage = "건강 기록 저장 실패. 러닝 기록은 동기화 대기 중입니다." }; return }
          completedBuilder.finishWorkout { saved, error in
            guard let saved, error == nil else { DispatchQueue.main.async { self.errorMessage = "건강 기록 저장 실패" }; return }
            completedRoute?.finishRoute(with: saved, metadata: ["com.runtaeho.watchSessionId": id]) { _, error in if error != nil { NSLog("[WatchSync] Health route save failed") } }
          }
        }
      }
    }
  }
  @discardableResult private func finalizeRecord() -> Bool {
    guard let value = record else { finishing = false; return false }
    do {
      var saved = false
      do {
        try value.completedData().write(to: directory.appendingPathComponent(value.sessionId + ".json"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        saved = true
      } catch let error as RunCheckpoint.CompletionError {
        let reason = error == .distanceUnavailable ? "unmeasured" : "invalidtimeline"
        try JSONEncoder().encode(value).write(to: directory.appendingPathComponent(value.sessionId + "." + reason), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        errorMessage = reason == "unmeasured"
          ? "거리를 측정하지 못했습니다. 기록은 기기에 보관되며 서버에 전송되지 않습니다."
          : "시계 변경으로 기록 시간을 확인해야 합니다. 기록은 기기에 보관되며 서버에 전송되지 않습니다."
      }
      try FileManager.default.removeItem(at: checkpoint)
      if errorMessage == Self.gpsWarning { errorMessage = nil }
      if value.ownerUserId == owner && saved {
        completedAt = Date()
        result = WatchMetricValues(elapsed: value.durationSec, distanceMeters: Double(value.distance), active: false)
      }
      record = nil; workout = nil; builder = nil; route = nil; finishing = false
      transferPending()
      return true
    } catch { finishing = false; errorMessage = "기록 저장 실패. 다시 종료하세요."; return false }
  }
  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard record?.activeSince != nil else { return }
    let valid = locations.filter { $0.horizontalAccuracy >= 0 && $0.horizontalAccuracy <= 50 && abs($0.timestamp.timeIntervalSinceNow) < 30 }
    var accepted: [CLLocation] = []
    for point in valid {
      let sample = RunCheckpoint.Point(latitude: point.coordinate.latitude, longitude: point.coordinate.longitude, timestampMs: Int64(point.timestamp.timeIntervalSince1970 * 1000), speed: point.speed.isFinite ? max(0, point.speed) : 0, altitude: point.altitude, accuracy: point.horizontalAccuracy)
      guard record?.accepts(sample, nowMs: Int64(Date().timeIntervalSince1970 * 1000), liveStartedAt: liveStartedAt) == true else { continue }
      guard (record?.gpsPoints.count ?? 0) < 100_000 else { errorMessage = "GPS 저장 한도에 도달했습니다. 기록을 종료하세요."; togglePause(); return }
      liveSpeed = point.speed.isFinite && point.speed >= 0 ? WatchLiveSample(value: point.speed, timestamp: point.timestamp) : nil
      record?.gpsPoints.append(sample)
      accepted.append(point)
    }
    guard !accepted.isEmpty else { return }
    if errorMessage == Self.gpsWarning { errorMessage = nil }
    route?.insertRouteData(accepted) { success, _ in if !success { NSLog("[WatchSync] Health route append failed") } }
    persist()
  }
  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    guard record?.activeSince != nil else { return }
    liveSpeed = nil
    if errorMessage == nil { errorMessage = Self.gpsWarning }
  }
  func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState, from fromState: HKWorkoutSessionState, date: Date) {
    DispatchQueue.main.async {
      guard self.record != nil, self.workout === workoutSession else { return }
      if self.finishing && toState == .ended { return } // finish() owns the final boundary.
      if toState == .paused || toState == .ended {
        var frozen = self.metricValues(at: date)
        frozen.active = false
        frozen.pausedAt = date
        self.clearLiveMetrics()
        self.record?.pause(at: date)
        if let builder = self.builder { self.record?.activeSeconds = builder.elapsedTime(at: date); self.record?.durationSec = max(0, Int(builder.elapsedTime(at: date))) }
        frozen.elapsed = self.record?.durationSec ?? frozen.elapsed
        self.pausedValues = frozen
        self.record?.captureSegment(at: date, force: true)
        self.location.stopUpdatingLocation()
      }
      if toState == .running && !self.finishing { if self.record?.activeSince == nil { self.record?.activeSince = date }; self.startLiveMetrics(at: date); self.location.startUpdatingLocation() }
      self.persist()
    }
  }
  func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) { DispatchQueue.main.async { guard self.workout === workoutSession else { return }; self.clearLiveMetrics(); self.record?.pause(at: Date()); self.location.stopUpdatingLocation(); self.persist(); self.errorMessage = "운동 측정이 중단되었습니다. 기록을 종료하세요." } }
  func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
  func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
    DispatchQueue.main.async {
      guard self.record != nil, self.builder === workoutBuilder else { return }
      self.updateMetrics(workoutBuilder)
      self.persist()
    }
  }
  private func updateMetrics(_ builder: HKLiveWorkoutBuilder) {
    if let stat = builder.statistics(for: HKQuantityType(.heartRate)), let latest = stat.mostRecentQuantity(),
      let interval = stat.mostRecentQuantityDateInterval(), interval.end >= liveStartedAt {
      liveHeartRate = WatchLiveSample(value: latest.doubleValue(for: .count().unitDivided(by: .minute())), timestamp: interval.end)
      record?.addSensor(heartRate: latest.doubleValue(for: .count().unitDivided(by: .minute())), at: interval.end)
    }
    if let quantity = builder.statistics(for: HKQuantityType(.activeEnergyBurned))?.sumQuantity() {
      let calories = quantity.doubleValue(for: .kilocalorie())
      measuredCalories = calories.isFinite && calories >= 0 ? calories : nil
    }
    if let stat = builder.statistics(for: HKQuantityType(.heartRate)) { record?.heartRate = min(255, max(0, Int(stat.averageQuantity()?.doubleValue(for: .count().unitDivided(by: .minute())) ?? 0))) }
    if let stat = builder.statistics(for: HKQuantityType(.activeEnergyBurned)) { record?.calorie = max(0, Int(stat.sumQuantity()?.doubleValue(for: .kilocalorie()) ?? 0)) }
    if let quantity = builder.statistics(for: HKQuantityType(.distanceWalkingRunning))?.sumQuantity() {
      let meters = quantity.doubleValue(for: .meter())
      if meters.isFinite && meters >= 0 {
        record?.distance = Int(meters.rounded())
        record?.distanceMeasured = true
      }
    }
  }
  private func transferPending() {
    let session = WCSession.default
    guard session.activationState == .activated else { return }
    do {
      let inFlight = Set(session.outstandingFileTransfers.map { $0.file.fileURL.lastPathComponent })
      for url in try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil) where url.lastPathComponent != "active.json" && url.pathExtension == "json" && !inFlight.contains(url.lastPathComponent) {
        session.transferFile(url, metadata: nil)
      }
    } catch { errorMessage = "전송 대기 기록을 읽지 못했습니다." }
  }
  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    DispatchQueue.main.async {
      if error != nil { NSLog("[WatchSync] Phone connection deferred") }
      self.updateOwner(session.receivedApplicationContext); self.transferPending()
    }
  }
  func refreshPhoneRun() {
    if WCSession.isSupported(), WCSession.default.activationState == .activated {
      updateOwner(WCSession.default.receivedApplicationContext)
    }
  }
  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) { DispatchQueue.main.async { self.updateOwner(applicationContext) } }
  private func updateOwner(_ context: [String: Any]) {
    guard let value = context["ownerUserId"] as? String else { return }
    let nextOwner = Int64(value).flatMap { $0 > 0 ? $0 : nil }
    let defaults = UserDefaults.standard
    let previous = defaults.dictionary(forKey: "watchOwnerContext")
    let png = nextOwner == nil ? nil : context["avatarPNG"] as? Data
    if owner != nextOwner || previous?["avatarPNG"] as? Data != png {
      completedAt = nil
      avatar = png.flatMap(WatchAvatar.init)
    }
    if owner != nextOwner { result = nil; phoneRun = nil; owner = nextOwner }
    if record == nil, let data = context["phoneRun"] as? [String: Any] {
      if let next = PhoneRun(data, owner: owner, now: Date()) {
        if next.state == "finished" {
          if phoneRun?.sessionId == next.sessionId {
            completedAt = Date()
            result = next.values(at: Date())
            phoneRun = nil
          }
        } else if next.updatedAt >= (phoneRun?.updatedAt ?? .distantPast) {
          result = nil
          phoneRun = next
        }
      } else if data["state"] as? String == "cleared", data["sessionId"] as? String == phoneRun?.sessionId {
        phoneRun = nil
      }
    }
    if previous?["ownerUserId"] as? String == value && previous?["avatarPNG"] as? Data == png { return }
    var cached: [String: Any] = ["ownerUserId": value]
    cached["avatarPNG"] = png
    defaults.set(cached, forKey: "watchOwnerContext")
    defaults.removeObject(forKey: "ownerUserId")
  }
  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    DispatchQueue.main.async {
      guard let id = userInfo["sessionId"] as? String, UUID(uuidString: id) != nil,
        userInfo["source"] as? String == "APPLE_WATCH", let owner = userInfo["ownerUserId"] as? String,
        let server = userInfo["runningRecordId"] as? String, (Int64(server) ?? 0) > 0 else { return }
      let url = self.directory.appendingPathComponent(id.lowercased() + ".json")
      do {
        if !FileManager.default.fileExists(atPath: url.path) { return }
        guard let saved = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any],
          (saved["ownerUserId"] as? NSNumber)?.stringValue == owner, saved["sessionId"] as? String == id else { return }
        try FileManager.default.removeItem(at: url)
      } catch { self.errorMessage = "동기화 확인 저장 실패" }
    }
  }
}
