import Foundation
import HealthKit
import CoreLocation
import CoreMotion
import WatchConnectivity
import WatchKit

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
  private enum LocalStart: Equatable {
    case health(UUID), location, countdown(WatchStartCountdown)
  }
  @Published private var localStart: LocalStart?
  var countdown: WatchStartCountdown? {
    if case .countdown(let value) = localStart { return value }
    return nil
  }
  var isStarting: Bool { localStart != nil || workoutStart != nil }
  var pendingMetrics: Bool { workoutStart?.pendingMetrics == true }
  private let health = HKHealthStore()
  private let location = CLLocationManager()
  private let recorderInit = Date()
  private let traceStarts = Bundle.main.bundleIdentifier == "com.runtaeho.runtaeho.dev.watchkitapp"
  private var startTiming: WatchStartTiming?
  private var homeWarmup: Timer?
  private var startingLocations: [CLLocation] = []
  private var workout: HKWorkoutSession?
  private var builder: HKLiveWorkoutBuilder?
  private var route: HKWorkoutRouteBuilder?
  private var timer: Timer?
  private var liveTimer: Timer?
  private static let prepareSeconds = 5
  private static let startConfirmationSeconds: TimeInterval = 8
  @Published private var workoutStart: WorkoutStart?
  @Published private var recoveringWorkout = false
  private var pendingRecoveryStop: (session: String, owner: Int64, receivedAt: Date)?
  private var startTimeout: Timer?
  private var awaitingOwner: (deadline: ContinuousClock.Instant, entry: Date)?
  private var retiredStart: String?
  private var lastCommand = 0.0
  private var latestPhoneTime = 0.0
  private let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Runs")
  private var pendingTransfers = PendingWatchTransfers()
  private var checkpoint: URL { directory.appendingPathComponent("active.json") }
  var canStart: Bool { !isStarting && record == nil && phoneRun == nil && result == nil && owner != nil && RunCheckpoint.canStart(at: checkpoint) }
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
        var saved = try RunCheckpoint.restore(from: checkpoint)
        if saved.endTimestamp > 0 {
          // The end request was durable even if the app stopped before queuing the file.
          saved.captureSegment(at: Date(timeIntervalSince1970: Double(saved.endTimestamp)), force: true)
          record = saved
          finalizeRecord()
        } else {
          record = saved
        }
      }
    } catch { errorMessage = "저장된 기록을 읽지 못했습니다." }
    if let context = UserDefaults.standard.dictionary(forKey: "watchOwnerContext") {
      updateOwner(context)
    } else {
      owner = UserDefaults.standard.object(forKey: "ownerUserId") as? Int64
    }
    // Resolve an active checkpoint before the first connectivity callback can publish a gap.
    if record?.interruptedAtMs != nil { recoverActiveWorkout() }
    if WCSession.isSupported() { WCSession.default.delegate = self; WCSession.default.activate() }
    timer = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
      guard let self else { return }
      if let run = self.phoneRun, Date().timeIntervalSince(run.updatedAt) > 60 { self.phoneRun = nil }
      if self.record?.activeSince != nil { self.persist() }
      if self.record != nil && self.workout == nil { self.publishCurrent() }
      self.transferPending()
    }
  }
  // After a process crash HealthKit can still be recording. A reboot has no surviving session.
  func recoverActiveWorkout() {
    guard let saved = record, saved.canResume(owner: owner), workout == nil, !recoveringWorkout else { return }
    recoveringWorkout = true
    health.recoverActiveWorkoutSession { [weak self] session, _ in
      DispatchQueue.main.async {
        guard let self else { return }
        defer {
          self.recoveringWorkout = false
          if let stop = self.pendingRecoveryStop {
            self.pendingRecoveryStop = nil
            if stop.owner == self.owner && stop.session == self.record?.sessionId {
              self.finish(requestedAt: stop.receivedAt)
            }
          }
          self.publishCurrent()
        }
        guard let session, let start = session.startDate, session.state == .running || session.state == .paused,
              self.record?.sessionId == saved.sessionId, saved.ownerUserId == self.owner,
              self.workout == nil, self.record?.reattachWorkout(start: start, owner: saved.ownerUserId) == true else { return }
        let builder = session.associatedWorkoutBuilder()
        builder.dataSource = HKLiveWorkoutDataSource(healthStore: self.health, workoutConfiguration: session.workoutConfiguration)
        self.workout = session; self.builder = builder
        session.delegate = self; builder.delegate = self
        self.errorMessage = nil
        self.route = HKWorkoutRouteBuilder(healthStore: self.health, device: .local())
        let now = Date()
        self.record?.setWorkoutElapsed(builder.elapsedTime(at: now), at: now)
        if session.state == .running {
          self.record?.activeSince = now
          self.startLiveMetrics(at: now)
          self.location.startUpdatingLocation()
        }
        self.updateMetrics(builder)
        if session.state == .paused, let measured = self.record?.lastMeasuredAt {
          self.record?.captureSegment(at: measured, force: true)
        }
        self.persist()
        self.beginPublishing()
      }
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
  private var healthAuthorized: Bool {
    health.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized
  }
  private var missingPermission: WatchRunPermission? {
    let status = location.authorizationStatus
    return .missing(health: healthAuthorized, location: status == .authorizedAlways || status == .authorizedWhenInUse)
  }
  func warmLocation() {
    guard homeWarmup == nil, canStart, missingPermission == nil else { return }
    if traceStarts { startTiming = WatchStartTiming() }
    startTiming?.mark(.gpsRequest)
    location.startUpdatingLocation()
    homeWarmup = Timer.scheduledTimer(withTimeInterval: 10, repeats: false) { [weak self] _ in
      self?.stopHomeWarmup()
    }
  }
  func stopHomeWarmup() {
    guard let homeWarmup else { return }
    homeWarmup.invalidate()
    self.homeWarmup = nil
    startTiming = nil
    location.stopUpdatingLocation()
  }
  func start() {
    guard canStart, let owner, owner > 0 else { return }
    let request = UUID()
    localStart = .health(request)
    errorMessage = nil
    let types: Set<HKSampleType> = [HKObjectType.workoutType(), HKSeriesType.workoutRoute(), HKQuantityType(.distanceWalkingRunning)]
    health.requestAuthorization(toShare: types, read: [HKQuantityType(.distanceWalkingRunning)]) { [weak self] success, error in
      DispatchQueue.main.async {
        guard let self, self.localStart == .health(request), self.owner == owner else { return }
        guard success, error == nil, self.healthAuthorized else {
          self.localStart = nil
          self.errorMessage = WatchRunPermission.health.rawValue
          return
        }
        self.localStart = .location
        if self.location.authorizationStatus == .notDetermined { self.location.requestWhenInUseAuthorization() }
        else { self.locationManagerDidChangeAuthorization(self.location) }
      }
    }
  }
  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    if missingPermission != nil {
      stopHomeWarmup()
      if workoutStart != nil { discardStart(failed: true) }
    }
    guard localStart == .location, manager.authorizationStatus != .notDetermined else { return }
    if let missingPermission {
      localStart = nil
      errorMessage = missingPermission.rawValue
      return
    }
    guard configureWorkout(local: true) else { localStart = nil; return }
    localStart = .countdown(WatchStartCountdown(start: .now))
  }
  func cancelLocalStart() {
    localStart = nil
    if let pending = workoutStart, pending.isLocal && !pending.isCommitted { discardStart() }
  }
  func completeCountdown(_ value: WatchStartCountdown) {
    guard countdown == value, ContinuousClock.now >= value.deadline else { return }
    localStart = nil
    if workoutStart?.finishCountdown() == true { beginWorkout() }
  }
  func preparePhoneWorkout(configuration: HKWorkoutConfiguration, receivedAt: Date) {
    if WCSession.isSupported(), WCSession.default.activationState == .activated {
      updateOwner(WCSession.default.receivedApplicationContext)
    }
    guard configuration.activityType == .running, configuration.locationType == .outdoor else { return }
    // On first login, the workout launch can precede delivery of the owner context.
    guard owner != nil else {
      awaitingOwner = (.now.advanced(by: .seconds(Self.prepareSeconds)), receivedAt)
      return
    }
    prepareRemote(configuration: configuration, receivedAt: receivedAt)
  }
  private func prepareRemote(id: String? = nil, configuration: HKWorkoutConfiguration? = nil, receivedAt: Date) {
    guard record == nil, owner != nil, localStart == nil, phoneRun == nil, missingPermission == nil,
          RunCheckpoint.canStart(at: checkpoint) else {
      if let id { sendLive(id, "unavailable") }
      return
    }
    if workoutStart == nil {
      if traceStarts {
        if homeWarmup == nil { startTiming = WatchStartTiming() }
        startTiming?.mark(.appInit, at: recorderInit)
        startTiming?.mark(.watchEntry, at: receivedAt)
      }
      guard configureWorkout(configuration, local: false) else {
        if let id { sendLive(id, "unavailable") }
        return
      }
    }
    guard let id else { return }
    let alreadyReady = workoutStart?.readyID != nil
    if workoutStart?.bind(id) == true {
      startTiming?.sessionID = id
      sendReadiness(repeated: alreadyReady)
    } else if workoutStart?.sessionID != id {
      sendLive(id, "unavailable")
    }
  }
  private func sendReadiness(repeated: Bool) {
    guard let id = workoutStart?.readyID else { return }
    // Waiting for HealthKit must not use up the phone's countdown or start retries.
    if !repeated { limitStartTime(seconds: 3 + Self.startConfirmationSeconds) }
    sendLive(id, "ready")
  }
  private func configureWorkout(_ requested: HKWorkoutConfiguration? = nil, local: Bool) -> Bool {
    do {
      let configuration = requested ?? HKWorkoutConfiguration()
      configuration.activityType = .running
      configuration.locationType = .outdoor
      let workout = try HKWorkoutSession(healthStore: health, configuration: configuration)
      let builder = workout.associatedWorkoutBuilder()
      builder.dataSource = HKLiveWorkoutDataSource(healthStore: health, workoutConfiguration: configuration)
      workout.delegate = self; builder.delegate = self
      self.workout = workout; self.builder = builder
      workoutStart = WorkoutStart(local: local)
      if local { startTiming = nil }
      // Transfer the location subscription before the home view disappears.
      if let homeWarmup {
        homeWarmup.invalidate()
        self.homeWarmup = nil
      } else {
        startTiming?.mark(.gpsRequest)
        location.startUpdatingLocation()
      }
      workout.prepare()
      limitStartTime(seconds: TimeInterval(Self.prepareSeconds))
      return true
    } catch { errorMessage = "운동 측정을 시작하지 못했습니다."; return false }
  }
  private func limitStartTime(seconds: TimeInterval) {
    startTimeout?.invalidate()
    startTimeout = Timer.scheduledTimer(withTimeInterval: seconds, repeats: false) { [weak self] _ in
      self?.discardStart(failed: true)
    }
  }
  private func discardStart(failed: Bool = false) {
    guard let pending = workoutStart else { return }
    startTimeout?.invalidate(); startTimeout = nil
    workoutStart = nil
    if pending.isLocal { localStart = nil }
    location.stopUpdatingLocation()
    startingLocations.removeAll()
    workout?.end()
    builder?.discardWorkout()
    workout = nil; builder = nil
    if let id = pending.sessionID {
      retiredStart = id
      if failed { sendLive(id, "cancelled") }
    }
    startTiming = nil
    if failed && (pending.isLocal || pending.isCommitted) { errorMessage = "운동 측정 시작 실패" }
  }
  private func beginWorkout() {
    guard let workout, let builder, missingPermission == nil, phoneRun == nil, owner != nil else {
      discardStart(failed: true); return
    }
    limitStartTime(seconds: Self.startConfirmationSeconds)
    result = nil
    errorMessage = nil
    let now = Date()
    workout.startActivity(with: now)
    builder.beginCollection(withStart: now) { [weak self, weak workout] success, _ in
      DispatchQueue.main.async {
        guard let self, let workout, self.workout === workout, self.workoutStart != nil else { return }
        guard success else { self.discardStart(failed: true); return }
        self.workoutStart?.didStartCollection()
        self.confirmStart()
      }
    }
  }
  private func confirmStart() {
    guard let pending = workoutStart, pending.isActive, let workout, let builder, let owner else { return }
    guard let date = workout.startDate, workout.state == .running else { discardStart(failed: true); return }
    startTiming?.mark(.workoutStart, at: date)
    startTiming?.mark(.confirmed)
    measuredCalories = nil
    completedAt = nil
    let previous = record
    var next = previous ?? RunCheckpoint(ownerUserId: owner, startTimestamp: Int(date.timeIntervalSince1970), items: [])
    guard next.beginWorkout(at: date, owner: owner) else { discardStart(failed: true); return }
    if let id = pending.sessionID { next.sessionId = id }
    record = next
    guard persist() else { record = previous; discardStart(failed: true); return }
    startTimeout?.invalidate(); startTimeout = nil
    workoutStart = nil
    route = HKWorkoutRouteBuilder(healthStore: health, device: .local())
    startLiveMetrics(at: date)
    if previous == nil && pending.confirmOnWatch { WKInterfaceDevice.current().play(.start) }
    if !startingLocations.isEmpty {
      appendRoute(startingLocations)
      startingLocations.removeAll()
    }
    updateMetrics(builder)
    beginPublishing()
  }
  private func beginPublishing() {
    liveTimer?.invalidate()
    liveTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.publishCurrent() }
    publishCurrent()
  }
  func metricValues(at now: Date) -> WatchMetricValues {
    if pendingMetrics { return .awaitingStart }
    if let phoneRun, record == nil { return phoneRun.values(at: now) }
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
  var isPaused: Bool { phoneRun.map { $0.state == "paused" } ?? (record?.activeSince == nil) }
  var otherOwner: Bool { record.map { $0.ownerUserId != owner } ?? false }
  var canControl: Bool { !otherOwner && !finishing && !isStarting && !recoveringWorkout && (record != nil || phoneRun != nil) }
  var canTogglePause: Bool { canControl && (phoneRun != nil || record?.endTimestamp == 0) }
  var awaitingResume: Bool { workout == nil && record?.canResume(owner: owner) == true }
  func togglePause() {
    guard canTogglePause else { return }
    if let phoneRun { sendLive(phoneRun.sessionId, "control", ["action": isPaused ? "resume" : "pause"]); return }
    if workout == nil {
      guard record?.canResume(owner: owner) == true else { return }
      if let missingPermission { errorMessage = missingPermission.rawValue; return }
      guard configureWorkout(local: true) else { return }
      // A resumed run waits for HealthKit preparation but skips the new-run countdown.
      if workoutStart?.finishCountdown() == true { beginWorkout() }
      return
    }
    if record?.activeSince != nil { workout?.pause() }
    else { workout?.resume() }
  }
  func finish() {
    finish(requestedAt: Date())
  }
  private func finish(requestedAt: Date) {
    guard canControl else { return }
    if let phoneRun { sendLive(phoneRun.sessionId, "control", ["action": "stop"]); return }
    finishing = true
    if let end = record?.endTimestamp, end > 0 && workout == nil {
      record?.captureSegment(at: Date(timeIntervalSince1970: Double(end)), force: true)
      finalizeRecord()
      return
    }
    let endedAt = workout == nil ? record?.lastMeasuredAt ?? Date() : Date()
    clearLiveMetrics()
    record?.end(at: endedAt, requestedAt: requestedAt)
    guard persist() else { finishing = false; return }
    location.stopUpdatingLocation()
    let completedBuilder = builder
    let completedRoute = route
    workout?.end()
    guard let completedBuilder else { record?.captureSegment(at: endedAt, force: true); finalizeRecord(); return }
    completedBuilder.endCollection(withEnd: endedAt) { success, _ in
      DispatchQueue.main.async {
        self.detachWorkout()
        guard success else { self.finishing = false; self.errorMessage = "운동 종료 실패. 다시 종료하세요."; return }
        self.updateMetrics(completedBuilder)
        self.record?.setWorkoutElapsed(completedBuilder.elapsedTime(at: endedAt), at: endedAt)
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
      let issue = try value.stageCompletion(replacing: checkpoint)
      let saved = issue == nil
      if let issue {
        errorMessage = issue == .distanceUnavailable
          ? "거리를 측정하지 못했습니다. 기록은 기기에 보관되며 서버에 전송되지 않습니다."
          : "시계 변경으로 기록 시간을 확인해야 합니다. 기록은 기기에 보관되며 서버에 전송되지 않습니다."
      }
      if errorMessage == Self.gpsWarning { errorMessage = nil }
      if value.ownerUserId == owner && saved {
        completedAt = Date()
        result = WatchMetricValues(elapsed: value.durationSec, distanceMeters: Double(value.distance), active: false)
      }
      liveTimer?.invalidate(); liveTimer = nil
      if owner == value.ownerUserId {
        if saved { publish(value, state: "finished") } else { sendLive(value.sessionId, "cancelled") }
      }
      retiredStart = value.sessionId
      startTiming = nil
      record = nil; workout = nil; builder = nil; route = nil; finishing = false
      transferPending()
      return true
    } catch { finishing = false; errorMessage = "기록 저장 실패. 다시 종료하세요."; return false }
  }
  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    startTiming?.receive(locations)
    if workoutStart?.isCommitted == true {
      // Confirmation may trail HealthKit's start date. Replay only after validating that date.
      startingLocations.append(contentsOf: locations)
      return
    }
    appendRoute(locations)
  }
  private func appendRoute(_ locations: [CLLocation]) {
    guard record?.activeSince != nil else { return }
    let valid = locations.filter { $0.timestamp >= liveStartedAt && $0.horizontalAccuracy >= 0 && $0.horizontalAccuracy <= 50 && abs($0.timestamp.timeIntervalSinceNow) < 30 }
    var accepted: [CLLocation] = []
    for point in valid {
      let speed = WatchLiveSample.gpsSpeed(point.speed, accuracy: point.speedAccuracy, timestamp: point.timestamp)
      // The route format requires a numeric speed even when Core Location has no valid velocity.
      let sample = RunCheckpoint.Point(latitude: point.coordinate.latitude, longitude: point.coordinate.longitude, timestampMs: Int64(point.timestamp.timeIntervalSince1970 * 1000), speed: speed?.value ?? 0, altitude: point.altitude, accuracy: point.horizontalAccuracy)
      guard record?.accepts(sample, nowMs: Int64(Date().timeIntervalSince1970 * 1000), liveStartedAt: liveStartedAt) == true else { continue }
      guard (record?.gpsPoints.count ?? 0) < 100_000 else { errorMessage = "GPS 저장 한도에 도달했습니다. 기록을 종료하세요."; togglePause(); return }
      liveSpeed = speed
      if record?.gpsPoints.isEmpty == true { startTiming?.mark(.firstRoute) }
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
      guard self.workout === workoutSession else { return }
      if self.workoutStart != nil {
        switch toState {
        case .prepared:
          let alreadyReady = self.workoutStart?.readyID != nil
          if self.workoutStart?.didPrepare() == true { self.beginWorkout() }
          else { self.sendReadiness(repeated: alreadyReady) }
        case .running:
          self.workoutStart?.didStartActivity()
          self.confirmStart()
        case .paused, .ended, .stopped:
          self.discardStart(failed: true)
        default: break
        }
        return
      }
      guard self.record != nil else { return }
      if self.finishing { return } // finish() owns the final boundary.
      if toState == .paused || toState == .ended || toState == .stopped {
        var frozen = self.metricValues(at: date)
        frozen.active = false
        frozen.pausedAt = date
        self.clearLiveMetrics()
        if toState == .paused { self.record?.pause(at: date) }
        else { self.record?.interrupt(at: date) }
        if let builder = self.builder { self.record?.setWorkoutElapsed(builder.elapsedTime(at: date), at: date) }
        frozen.elapsed = self.record?.durationSec ?? frozen.elapsed
        self.pausedValues = frozen
        let segmentEnd = self.record?.lastMeasuredAt ?? date
        self.record?.captureSegment(at: segmentEnd, force: true)
        // A fix acquired after a resume would include paused time in the initial wait.
        self.startTiming = nil
        self.location.stopUpdatingLocation()
        if toState != .paused { self.detachWorkout() }
      }
      if toState == .running && !self.finishing { if self.record?.activeSince == nil { self.record?.activeSince = date }; self.startLiveMetrics(at: date); self.location.startUpdatingLocation() }
      self.persist()
      self.publishCurrent()
    }
  }
  private func detachWorkout() {
    workout = nil; builder = nil; route = nil
    liveTimer?.invalidate(); liveTimer = nil
  }
  func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
    DispatchQueue.main.async {
      guard self.workout === workoutSession else { return }
      if self.workoutStart != nil { self.discardStart(failed: true); return }
      self.startTiming = nil
      self.clearLiveMetrics()
      if let measured = self.record?.activeSince {
        self.record?.interrupt(at: measured)
        self.record?.captureSegment(at: measured, force: true)
      }
      self.location.stopUpdatingLocation()
      self.detachWorkout()
      self.persist()
      self.errorMessage = "측정이 중단됐어요. 이어 달리거나 종료할 수 있어요."
    }
  }
  func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
  func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
    DispatchQueue.main.async {
      guard self.record != nil, self.builder === workoutBuilder, self.workoutStart == nil, !self.finishing else { return }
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
      if calories.isFinite && calories >= 0 {
        let total = Double(record?.workoutBase?.calorie ?? 0) + calories
        let cumulative = max(total, Double(record?.calorie ?? 0))
        measuredCalories = cumulative
        record?.calorie = Int(cumulative)
      }
    }
    if let average = builder.statistics(for: HKQuantityType(.heartRate))?.averageQuantity() {
      record?.setWorkoutHeartRate(average.doubleValue(for: .count().unitDivided(by: .minute())), seconds: builder.elapsedTime(at: Date()))
    }
    if let quantity = builder.statistics(for: HKQuantityType(.distanceWalkingRunning))?.sumQuantity() {
      record?.setWorkoutDistance(quantity.doubleValue(for: .meter()))
    }
  }
  private func sendLive(_ id: String, _ state: String, _ metrics: [String: Any] = [:]) {
    let session = WCSession.default
    guard let owner, session.activationState == .activated, session.isReachable else {
      if state == "control" { errorMessage = "휴대폰 연결을 확인하세요." }
      return
    }
    var message = metrics
    message["ownerUserId"] = String(owner)
    message["sessionId"] = id
    message["state"] = state
    message["updatedAtMs"] = Date().timeIntervalSince1970 * 1000
    if let timing = startTiming?.payload(for: id) { message["startTiming"] = timing }
    session.sendMessage(message, replyHandler: nil) { [weak self] _ in
      if state == "control" { DispatchQueue.main.async { self?.errorMessage = "휴대폰 연결을 확인하세요." } }
    }
  }

  private func publishCurrent() {
    guard let record, canTogglePause else { return }
    publish(record, state: isPaused ? "paused" : "running")
  }
  private func publish(_ value: RunCheckpoint, state: String) {
    let now = Date()
    let metrics = metricValues(at: now)
    let time = metrics.pausedAt ?? now
    var data: [String: Any] = ["source": value.source, "startTimestamp": value.startTimestamp,
      "distanceMeters": value.distance, "elapsedSec": state == "finished" ? value.durationSec : metrics.elapsed]
    data.merge(value.liveRecoveryFields) { _, new in new }
    data["speed"] = metrics.currentSpeed(at: now)
    data["heartRate"] = metrics.heartRate?.value(at: time)
    data["cadence"] = metrics.cadence?.value(at: time)
    data["calories"] = metrics.calories
    if state == "finished" {
      if value.heartRate > 0 { data["heartRate"] = value.heartRate }
      if value.cadence > 0 { data["cadence"] = value.cadence }
    }
    sendLive(value.sessionId, state, data)
  }
  func sessionReachabilityDidChange(_ session: WCSession) {
    DispatchQueue.main.async {
      if let id = self.workoutStart?.readyID { self.sendLive(id, "ready") }
      else { self.publishCurrent() }
    }
  }
  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    let receivedAt = Date()
    DispatchQueue.main.async {
      guard let owner = self.owner, message["ownerUserId"] as? String == String(owner) else { return }
      if let phone = message["phoneRun"] as? [String: Any] { self.receivePhone(phone); return }
      guard let id = message["sessionId"] as? String, UUID(uuidString: id) != nil,
        let action = message["action"] as? String, let sent = (message["updatedAtMs"] as? NSNumber)?.doubleValue,
        abs(Date().timeIntervalSince1970 * 1000 - sent) < 10000, sent > self.lastCommand else { return }
      self.lastCommand = sent
      if action == "cancel" {
        if self.workoutStart?.sessionID == id, self.workoutStart?.isCommitted == false {
          self.discardStart()
        }
      } else if action == "prepare" || action == "start" {
        if self.record != nil {
          if self.canTogglePause { self.publishCurrent() }
          else { self.sendLive(id, "unavailable") }
          return
        }
        guard id != self.retiredStart else { self.sendLive(id, "cancelled"); return }
        if action == "prepare" { self.prepareRemote(id: id, receivedAt: receivedAt) }
        else if self.workoutStart?.commit(id) == true { self.beginWorkout() }
        else if self.workoutStart?.isCommitted != true { self.sendLive(id, "needsPrepare") }
      } else if self.record?.sessionId == id, self.record?.ownerUserId == owner, !self.finishing {
        if action == "stop" {
          if self.recoveringWorkout {
            if self.pendingRecoveryStop == nil { self.pendingRecoveryStop = (id, owner, receivedAt) }
          } else {
            if self.workoutStart != nil { self.discardStart() }
            self.finish(requestedAt: receivedAt)
          }
        }
        else if action == "pause" && !self.isPaused { self.workout?.pause() }
        else if action == "resume" && self.isPaused { self.togglePause() }
        else { self.publishCurrent() }
      }
    }
  }

  private func transferPending() {
    let session = WCSession.default
    guard session.activationState == .activated else { return }
    let linkedOwner = (session.receivedApplicationContext["ownerUserId"] as? String).flatMap(Int64.init)
    let recipient = owner == linkedOwner ? owner : nil
    do {
      var inFlight = Set<String>()
      for transfer in session.outstandingFileTransfers {
        let name = transfer.file.fileURL.lastPathComponent
        guard UUID(uuidString: transfer.file.fileURL.deletingPathExtension().lastPathComponent) != nil else { continue }
        if pendingTransfers.canSend(directory.appendingPathComponent(name), owner: recipient) { inFlight.insert(name) }
        else { transfer.cancel() }
      }
      guard let recipient else { return }
      for url in try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil) where url.lastPathComponent != "active.json" && url.pathExtension == "json" && !inFlight.contains(url.lastPathComponent) {
        guard url.deletingPathExtension().lastPathComponent != record?.sessionId,
              pendingTransfers.canSend(url, owner: recipient) else { continue }
        session.transferFile(url, metadata: nil)
      }
    } catch { errorMessage = "전송 대기 기록을 읽지 못했습니다." }
  }
  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    DispatchQueue.main.async {
      if error != nil { NSLog("[WatchSync] Phone connection deferred") }
      self.updateOwner(session.receivedApplicationContext); self.transferPending()
      self.publishCurrent()
    }
  }
  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) { DispatchQueue.main.async { self.updateOwner(applicationContext) } }
  private func receivePhone(_ data: [String: Any]) {
    guard record == nil, workoutStart?.isCommitted != true, let owner, data["ownerUserId"] as? String == String(owner),
      let time = (data["updatedAtMs"] as? NSNumber)?.doubleValue, time > latestPhoneTime,
      abs(Date().timeIntervalSince1970 * 1000 - time) <= 60000 else { return }
    latestPhoneTime = time
    if let next = PhoneRun(data, owner: owner, now: Date()) {
      if next.state == "finished" {
        if phoneRun?.sessionId == next.sessionId {
          completedAt = Date()
          result = next.values(at: Date())
          phoneRun = nil
        }
      } else if next.updatedAt >= (phoneRun?.updatedAt ?? .distantPast) {
        stopHomeWarmup()
        cancelLocalStart()
        discardStart()
        result = nil
        phoneRun = next
      }
    } else if data["state"] as? String == "cleared", data["sessionId"] as? String == phoneRun?.sessionId {
      phoneRun = nil
    }
  }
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
    if owner != nextOwner {
      stopHomeWarmup()
      cancelLocalStart()
      if let record, record.ownerUserId != nextOwner, record.activeSince != nil { workout?.pause() }
      // An unbound warm-up has no command or recording to transfer between users.
      if nextOwner == nil || workoutStart?.sessionID != nil || workoutStart?.isCommitted == true { discardStart() }
      result = nil; phoneRun = nil; latestPhoneTime = 0; owner = nextOwner
      pendingRecoveryStop = nil
      if record?.interruptedAtMs != nil { recoverActiveWorkout() }
      if WCSession.isSupported() { transferPending() }
    }
    if let data = context["phoneRun"] as? [String: Any] { receivePhone(data) }
    if let pending = awaitingOwner, owner != nil {
      awaitingOwner = nil
      if .now < pending.deadline { prepareRemote(receivedAt: pending.entry) }
    }
    if previous?["ownerUserId"] as? String == value && previous?["avatarPNG"] as? Data == png { return }
    var cached: [String: Any] = ["ownerUserId": value]
    cached["avatarPNG"] = png
    defaults.set(cached, forKey: "watchOwnerContext")
    defaults.removeObject(forKey: "ownerUserId")
  }
  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    DispatchQueue.main.async {
      do {
        try RunCheckpoint.acknowledge(userInfo, in: self.directory)
        if let id = userInfo["sessionId"] as? String { self.pendingTransfers.forget(id) }
      }
      catch { self.errorMessage = "동기화 확인 저장 실패" }
    }
  }
}
