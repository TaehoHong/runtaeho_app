import AppIntents
import Foundation

let runningLiveStatusPendingCommandKey = "running_live_status_pending_command"
let runningLiveStatusCommandNotification = Notification.Name("runningLiveStatusCommand")

private func storeRunningLiveStatusCommand(_ action: String, recordId: Int) {
  let command: [String: Any] = [
    "id": UUID().uuidString,
    "action": action,
    "recordId": recordId,
    "createdAtMs": Int(Date().timeIntervalSince1970 * 1000),
  ]
  UserDefaults.standard.set(command, forKey: runningLiveStatusPendingCommandKey)
  NotificationCenter.default.post(name: runningLiveStatusCommandNotification, object: nil, userInfo: command)
}

@available(iOS 17.0, *)
struct PauseRunningIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "일시정지"
  static var openAppWhenRun: Bool = false

  @Parameter(title: "운동 ID") var recordId: Int

  init() {}
  init(recordId: Int) { self.recordId = recordId }

  func perform() async throws -> some IntentResult {
    storeRunningLiveStatusCommand("pause", recordId: recordId)
    return .result()
  }
}

@available(iOS 17.0, *)
struct ResumeRunningIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "재개"
  static var openAppWhenRun: Bool = false

  @Parameter(title: "운동 ID") var recordId: Int

  init() {}
  init(recordId: Int) { self.recordId = recordId }

  func perform() async throws -> some IntentResult {
    storeRunningLiveStatusCommand("resume", recordId: recordId)
    return .result()
  }
}

@available(iOS 17.0, *)
struct OpenRunningIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "러닝 열기"
  static var openAppWhenRun: Bool = true

  @Parameter(title: "운동 ID") var recordId: Int

  init() {}
  init(recordId: Int) { self.recordId = recordId }

  func perform() async throws -> some IntentResult {
    storeRunningLiveStatusCommand("open", recordId: recordId)
    return .result()
  }
}
