import Foundation
import HealthKit
import ImageIO
import OSLog
import React
import WatchConnectivity

// Owned by the inbox queue. Only the current phone request can supply a baseline.
private struct PhoneStartTrace {
  private static let log = Logger(subsystem: "com.runtaeho.runtaeho.dev", category: "RunStart")
  private static let watchKeys = ["appInit", "watchEntry", "gpsRequest", "firstFix", "workoutStart", "confirmed", "firstRoute"]
  let id: String
  private var times: [String: Int64] = [:]

  init(id: String, tapMs: Int64) {
    self.id = id
    record("tap", at: tapMs)
  }

  mutating func record(_ event: String, at ms: Int64 = Int64(Date().timeIntervalSince1970 * 1000),
                       watch: [String: NSNumber]? = nil) {
    let previousCount = times.count
    if times[event] == nil { times[event] = ms }
    if let watch {
      for key in Self.watchKeys where times[key] == nil {
        if let value = watch[key]?.int64Value, value > 0 && value < 10_000_000_000_000 { times[key] = value }
      }
    }
    guard times.count != previousCount else { return }
    let line = "[RunStart] id=\(id.prefix(8)) \(summary)"
    Self.log.notice("\(line, privacy: .public)")
  }

  var summary: String {
    let keys = ["tap", "prepare", "launch", "ready", "start", "running", "cancel", "unavailable", "cancelled"] + Self.watchKeys
    var fields = keys.compactMap { key in times[key].map { "\(key)Ms=\($0)" } }
    func delta(_ label: String, _ from: String, _ to: String) {
      if let start = times[from], let end = times[to] { fields.append("\(label)Ms=\(end - start)") }
    }
    // Only these two estimates span clocks.
    delta("estTapToEntry", "tap", "watchEntry")
    delta("estTapToWorkout", "tap", "workoutStart")
    delta("entryToGPS", "watchEntry", "gpsRequest")
    delta("gpsWait", "gpsRequest", "firstFix")
    delta("startToConfirmed", "workoutStart", "confirmed")
    delta("startToRoute", "workoutStart", "firstRoute")
    delta("tapToReady", "tap", "ready")
    delta("tapToStartCommand", "tap", "start")
    delta("tapToRunning", "tap", "running")
    return fields.joined(separator: " ")
  }
}

// Initialized before React: WatchConnectivity can deliver while JS is suspended.
final class PhoneWatchInbox: NSObject, WCSessionDelegate {
  static let shared = PhoneWatchInbox()
  private let queue = DispatchQueue(label: "com.runtaeho.watchInbox")
  private let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("WatchInbox")
  var onLive: (([String: Any]) -> Void)?
  var onReachable: (() -> Void)?
  var onStartSendFailure: ((String) -> Void)?
  var onPending: (() -> Void)?
  private override init() {
    super.init()
    do { try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true) }
    catch { NSLog("[WatchSync] Cannot initialize inbox") }
  }
  func activate() {
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }
  private func key(_ record: [String: Any]) throws -> String {
    guard let id = record["sessionId"] as? String, UUID(uuidString: id) != nil,
          record["source"] as? String == "APPLE_WATCH", let owner = record["ownerUserId"] as? NSNumber, owner.int64Value > 0 else {
      throw NSError(domain: "WatchSync", code: 1)
    }
    return "\(owner)-\(id.lowercased())"
  }
  func records() throws -> [[String: Any]] {
    try queue.sync {
      try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
        .filter { $0.pathExtension == "json" }.map { url in
          guard let value = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any] else { throw NSError(domain: "WatchSync", code: 2) }
          return value
        }
    }
  }
  func acknowledge(_ id: String, source: String, owner: String, serverId: String) throws {
    try queue.sync {
      let record: [String: Any] = ["sessionId": id, "source": source, "ownerUserId": NSNumber(value: Int64(owner) ?? 0)]
      let name = try key(record)
      guard let server = Int64(serverId), server > 0 else { throw NSError(domain: "WatchSync", code: 3) }
      let acknowledgement: [String: Any] = ["sessionId": id, "source": source, "ownerUserId": owner, "runningRecordId": serverId]
      // Persist acknowledgement before removing input. A lost delivery is retried on activation.
      try JSONSerialization.data(withJSONObject: acknowledgement).write(to: directory.appendingPathComponent(name + ".ack"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      let input = directory.appendingPathComponent(name + ".json")
      if FileManager.default.fileExists(atPath: input.path) { try FileManager.default.removeItem(at: input) }
      WCSession.default.transferUserInfo(acknowledgement)
    }
  }
  private var phoneRun: [String: Any]?
  private var launchPending = false
  private var pendingPrepare: [String: Any]?
  private var wakingSession: String?
  private var startTrace: PhoneStartTrace?

  func traceRunStart(_ id: String, tapMs: Int64) {
    guard Bundle.main.bundleIdentifier == "com.runtaeho.runtaeho.dev", UUID(uuidString: id) != nil,
          tapMs > 0, tapMs < 10_000_000_000_000 else { return }
    queue.async { self.startTrace = PhoneStartTrace(id: id, tapMs: tapMs) }
  }

  func sendCommand(_ command: [String: Any]) -> Bool {
    guard WCSession.isSupported() else { return false }
    return queue.sync {
      let session = WCSession.default
      guard let id = command["sessionId"] as? String, let action = command["action"] as? String else { return false }
      if startTrace?.id == id, ["prepare", "start", "cancel"].contains(action) { startTrace?.record(action) }
      if action == "cancel" || action == "start" {
        if pendingPrepare?["sessionId"] as? String == id { pendingPrepare = nil }
        if action == "cancel", wakingSession == id { wakingSession = nil }
      }
      guard session.activationState == .activated, session.isPaired, session.isWatchAppInstalled,
        let owner = command["ownerUserId"] as? String, !owner.isEmpty,
        ownerContext["ownerUserId"] as? String == owner else { return false }
      if session.isReachable {
        if action == "prepare" { pendingPrepare = nil }
        wakingSession = nil
        sendLive(command, via: session)
        return true
      }
      // Only preparation may be replayed. A start always needs a live phone request.
      if action == "prepare" { pendingPrepare = command }
      if (action == "prepare" || action == "start"), wakingSession != id {
        wakingSession = id
        if startTrace?.id == id { startTrace?.record("launch") }
        launchWatch(sessionId: id)
      }
      return false
    }
  }

  private func sendLive(_ command: [String: Any], via session: WCSession) {
    session.sendMessage(command, replyHandler: nil) { error in
      NSLog("[WatchSync] Live command failed (%ld)", (error as NSError).code)
      if command["action"] as? String == "start", let id = command["sessionId"] as? String {
        DispatchQueue.main.async { self.onStartSendFailure?(id) }
      }
    }
  }

  func sessionReachabilityDidChange(_ session: WCSession) {
    queue.async {
      guard session.activationState == .activated, session.isReachable else { return }
      self.wakingSession = nil
      guard let command = self.pendingPrepare else {
        DispatchQueue.main.async { self.onReachable?() }
        return
      }
      self.pendingPrepare = nil
      // Cover the gap before the phone's next retry without replaying a suspended request.
      guard let sent = command["updatedAtMs"] as? NSNumber,
            abs(Date().timeIntervalSince1970 * 1000 - sent.doubleValue) < 1000,
            command["ownerUserId"] as? String == self.ownerContext["ownerUserId"] as? String else { return }
      self.sendLive(command, via: session)
    }
  }

  private func launchWatch(sessionId: String? = nil) {
    guard HKHealthStore.isHealthDataAvailable() else { wakingSession = nil; return }
    let configuration = HKWorkoutConfiguration()
    configuration.activityType = .running
    configuration.locationType = .outdoor
    HKHealthStore().startWatchApp(with: configuration) { success, error in
      guard !success else { return }
      NSLog("[WatchSync] Workout launch failed (%ld)", (error as NSError?)?.code ?? 0)
      self.queue.async {
        if self.wakingSession == sessionId { self.wakingSession = nil }
      }
    }
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    guard let owner = message["ownerUserId"] as? String, !owner.isEmpty,
      ownerContext["ownerUserId"] as? String == owner else { return }
    var live = message
    let timing = live.removeValue(forKey: "startTiming") as? [String: NSNumber]
    if Bundle.main.bundleIdentifier == "com.runtaeho.runtaeho.dev",
       let id = live["sessionId"] as? String, let state = live["state"] as? String,
       ["ready", "running", "cancelled", "unavailable"].contains(state) {
      let received = Int64(Date().timeIntervalSince1970 * 1000)
      queue.async {
        guard self.startTrace?.id == id, self.ownerContext["ownerUserId"] as? String == owner else { return }
        self.startTrace?.record(state, at: received, watch: timing)
      }
    }
    DispatchQueue.main.async { [live] in self.onLive?(live) }
  }

  func showPhoneRun(_ snapshot: [String: Any], launch: Bool) throws {
    guard WCSession.isSupported() else { return }
    try queue.sync {
      guard let owner = snapshot["ownerUserId"] as? String, !owner.isEmpty,
        ownerContext["ownerUserId"] as? String == owner else { return }
      let session = WCSession.default
      let changed = phoneRun?["state"] as? String != snapshot["state"] as? String
      phoneRun = snapshot
      if session.activationState == .activated && session.isReachable {
        session.sendMessage(["phoneRun": snapshot, "ownerUserId": owner], replyHandler: nil) { _ in }
        if !changed && !launch { return }
      }
      launchPending = launch || (launchPending && snapshot["state"] as? String == "running")
      try publishContext(WCSession.default)
    }
  }

  private var ownerContext: [String: Any] {
    get { UserDefaults.standard.dictionary(forKey: "watchOwnerContext") ?? [:] }
    set { UserDefaults.standard.set(newValue, forKey: "watchOwnerContext") }
  }

  func setOwner(_ owner: String?) throws {
    guard WCSession.isSupported() else { return }
    try queue.sync {
      let value = owner ?? ""
      if ownerContext["ownerUserId"] as? String != value || value.isEmpty {
        phoneRun = nil
        launchPending = false
        pendingPrepare = nil
        wakingSession = nil
        startTrace = nil
        ownerContext = ["ownerUserId": value]
      }
      // A rejected previous outfit must not block setOwner → setAvatarSheet retries.
      if ownerContext["avatarPNG"] == nil { try publishContext(WCSession.default) }
    }
  }

  func setAvatarSheet(owner: String, pngBase64: String) throws {
    guard WCSession.isSupported() else { return }
    guard (Int64(owner) ?? 0) > 0, let png = Data(base64Encoded: pngBase64),
          let source = CGImageSourceCreateWithData(png as CFData, nil),
          CGImageSourceGetType(source) as String? == "public.png",
          let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
          properties[kCGImagePropertyPixelWidth] as? Int == 512,
          properties[kCGImagePropertyPixelHeight] as? Int == 1152,
          CGImageSourceGetStatus(source) == .statusComplete else {
      throw NSError(domain: "WatchSync", code: 5)
    }
    try queue.sync {
      guard ownerContext["ownerUserId"] as? String == owner else {
        throw NSError(domain: "WatchSync", code: 6)
      }
      if ownerContext["avatarPNG"] as? Data != png {
        ownerContext = ["ownerUserId": owner, "avatarPNG": png]
      }
      try publishContext(WCSession.default)
    }
  }

  // One replaceable snapshot keeps the PNG and owner together even while disconnected.
  private func publishContext(_ session: WCSession, force: Bool = false) throws {
    var context = ownerContext
    context["phoneRun"] = phoneRun
    guard session.activationState == .activated, session.isPaired, session.isWatchAppInstalled,
          !context.isEmpty, force || !(session.applicationContext as NSDictionary).isEqual(to: context) else { return }
    do {
      try session.updateApplicationContext(context)
    } catch let error as WCError where error.code == .payloadTooLarge {
      // Drop the rejected sheet, but still propagate the owner on a newly paired watch.
      context.removeValue(forKey: "avatarPNG")
      ownerContext = ["ownerUserId": context["ownerUserId"] as? String ?? ""]
      try session.updateApplicationContext(context)
      throw error
    }
    if launchPending && HKHealthStore.isHealthDataAvailable() {
      launchPending = false
      launchWatch()
    }
  }

  func sessionWatchStateDidChange(_ session: WCSession) {
    queue.async {
      do { try self.publishContext(session, force: true) }
      catch { NSLog("[WatchSync] Owner context deferred") }
    }
  }

  func session(_ session: WCSession, didReceive file: WCSessionFile) {
    do {
      try queue.sync {
        let data = try Data(contentsOf: file.fileURL)
        guard data.count <= 40_000_000, let record = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw NSError(domain: "WatchSync", code: 4) }
        let name = try key(record)
        let ack = directory.appendingPathComponent(name + ".ack")
        if FileManager.default.fileExists(atPath: ack.path), let value = try JSONSerialization.jsonObject(with: Data(contentsOf: ack)) as? [String: Any] {
          session.transferUserInfo(value)
        } else {
          let destination = directory.appendingPathComponent(name + ".json")
          if !FileManager.default.fileExists(atPath: destination.path) { try data.write(to: destination, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]) }
        }
      }
      DispatchQueue.main.async { self.onPending?() }
    } catch { NSLog("[WatchSync] Incoming record retained on watch; receipt failed") }
  }
  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    if error != nil { NSLog("[WatchSync] Activation deferred"); return }
    sessionWatchStateDidChange(session)
    queue.async {
      do {
        for url in try FileManager.default.contentsOfDirectory(at: self.directory, includingPropertiesForKeys: nil) where url.pathExtension == "ack" {
          if let ack = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any] { session.transferUserInfo(ack) }
        }
      } catch { NSLog("[WatchSync] Acknowledgement retry deferred") }
    }
  }
  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) { session.activate() }
}

@objc(RNWatchSyncBridge)
final class RNWatchSyncBridge: RCTEventEmitter {
  override static func requiresMainQueueSetup() -> Bool { true }
  override func supportedEvents() -> [String]! {
    ["watchSyncPendingRecords", "watchRunLive", "watchRunReachable", "watchRunStartSendFailure"]
  }
  override func startObserving() {
    PhoneWatchInbox.shared.onPending = { [weak self] in self?.sendEvent(withName: "watchSyncPendingRecords", body: nil) }
    PhoneWatchInbox.shared.onLive = { [weak self] in self?.sendEvent(withName: "watchRunLive", body: $0) }
    PhoneWatchInbox.shared.onReachable = { [weak self] in self?.sendEvent(withName: "watchRunReachable", body: nil) }
    PhoneWatchInbox.shared.onStartSendFailure = { [weak self] id in
      self?.sendEvent(withName: "watchRunStartSendFailure", body: id)
    }
  }
  override func stopObserving() {
    PhoneWatchInbox.shared.onPending = nil
    PhoneWatchInbox.shared.onLive = nil
    PhoneWatchInbox.shared.onReachable = nil
    PhoneWatchInbox.shared.onStartSendFailure = nil
  }
  @objc(hasWatch:rejecter:)
  func hasWatch(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    guard WCSession.isSupported() else { resolve(false); return }
    let session = WCSession.default
    // Pairing is meaningful only after activation, independent of reachability or app installation.
    guard session.activationState == .activated else { resolve(nil); return }
    resolve(session.isPaired)
  }
  @objc(traceRunStart:tapMs:)
  func traceRunStart(_ sessionId: String, tapMs: NSNumber) {
    PhoneWatchInbox.shared.traceRunStart(sessionId, tapMs: tapMs.int64Value)
  }
  @objc(sendRunCommand:resolver:rejecter:)
  func sendRunCommand(_ command: [String: Any], resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    resolve(PhoneWatchInbox.shared.sendCommand(command))
  }
  @objc(showPhoneRun:launch:resolver:rejecter:)
  func showPhoneRun(_ snapshot: [String: Any], launch: Bool, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do { try PhoneWatchInbox.shared.showPhoneRun(snapshot, launch: launch); resolve(nil) }
    catch { reject("watch_run_failed", "Watch live status unavailable", error) }
  }
  @objc(setOwnerUserId:resolver:rejecter:)
  func setOwnerUserId(_ owner: String?, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do { try PhoneWatchInbox.shared.setOwner(owner); resolve(nil) } catch { reject("watch_owner_failed", "Watch linkage deferred", nil) }
  }
  @objc(setAvatarSheet:pngBase64:resolver:rejecter:)
  func setAvatarSheet(_ owner: String, pngBase64: String, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do { try PhoneWatchInbox.shared.setAvatarSheet(owner: owner, pngBase64: pngBase64); resolve(nil) }
    catch { reject("watch_avatar_failed", "Watch avatar delivery deferred", error) }
  }
  @objc(getPendingRecords:rejecter:)
  func getPendingRecords(_ resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do { resolve(try PhoneWatchInbox.shared.records()) } catch { reject("watch_inbox_failed", "Watch inbox unavailable", nil) }
  }
  @objc(acknowledgeRecord:source:ownerUserId:runningRecordId:resolver:rejecter:)
  func acknowledgeRecord(_ id: String, source: String, ownerUserId: String, runningRecordId: String, resolve: RCTPromiseResolveBlock, reject: RCTPromiseRejectBlock) {
    do { try PhoneWatchInbox.shared.acknowledge(id, source: source, owner: ownerUserId, serverId: runningRecordId); resolve(nil) } catch { reject("watch_ack_failed", "Watch acknowledgement deferred", nil) }
  }
}
