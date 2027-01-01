import CoreLocation
import Foundation

@main
struct WorkoutStartTests {
  static let id = "097978e3-e836-48db-a6b4-f323a19cb9c6"
  static let other = "7b4c4fd3-adaa-46c7-b241-f363e0181768"

  static func main() {
    phoneRequestBeforeHealthKitPreparation()
    backgroundPreparationBeforePhoneRequest()
    retriesCannotReplaceOrRestartAWorkout()
    callbacksBeforeCommitCannotConfirmAStart()
    localCountdownCompletionStillRequiresHealthKit()
    latePreparationNeverRestartsTheLocalCountdown()
    prewarmedFixSurvivesBindingAndRetries()
    invalidLocationsCannotHideALateFix()
    print("WorkoutStartTests: preparation, retries, identity, confirmation and start timing passed")
  }

  private static func location(_ seconds: Double, accuracy: Double = 10) -> CLLocation {
    CLLocation(coordinate: .init(latitude: 37, longitude: 127), altitude: 1,
               horizontalAccuracy: accuracy, verticalAccuracy: 10, timestamp: Date(timeIntervalSince1970: seconds))
  }

  static func prewarmedFixSurvivesBindingAndRetries() {
    var timing = WatchStartTiming()
    timing.mark(.gpsRequest, at: Date(timeIntervalSince1970: 100))
    timing.receive([location(101)], at: Date(timeIntervalSince1970: 102))
    timing.mark(.watchEntry, at: Date(timeIntervalSince1970: 105))
    timing.mark(.watchEntry, at: Date(timeIntervalSince1970: 106))
    assert(timing.payload(for: id) == nil)
    timing.sessionID = id
    assert(timing.payload(for: other) == nil)
    let expected: [String: Int64] = ["gpsRequest": 100000, "firstFix": 102000, "watchEntry": 105000]
    for _ in 0..<3 {
      guard let payload = timing.payload(for: id) else { preconditionFailure("Missing timing reply") }
      assert(payload == expected)
      assert(PropertyListSerialization.propertyList(["startTiming": payload], isValidFor: .binary))
    }
    assert(timing.payload(for: id) == nil)
    timing.mark(.workoutStart, at: Date(timeIntervalSince1970: 108))
    assert(timing.payload(for: id)?["firstFix"] == 102000)
  }

  static func invalidLocationsCannotHideALateFix() {
    var timing = WatchStartTiming()
    timing.sessionID = id
    timing.mark(.gpsRequest, at: Date(timeIntervalSince1970: 100))
    timing.mark(.workoutStart, at: Date(timeIntervalSince1970: 103))
    timing.receive([location(99), location(105, accuracy: -1), location(106, accuracy: 51), location(111)],
                   at: Date(timeIntervalSince1970: 110))
    timing.receive([location(101)], at: Date(timeIntervalSince1970: 131))
    assert(timing.payload(for: id)?["firstFix"] == nil)
    timing.receive([location(131, accuracy: 50)], at: Date(timeIntervalSince1970: 132))
    timing.receive([location(133)], at: Date(timeIntervalSince1970: 134))
    let snapshot = timing.payload(for: id)
    assert(snapshot?["workoutStart"] == 103000 && snapshot?["firstFix"] == 132000)
    assert(snapshot?["firstRoute"] == nil)
  }

  static func phoneRequestBeforeHealthKitPreparation() {
    var start = WorkoutStart()
    precondition(start.bind(id))
    assert(start.readyID == nil)
    precondition(!start.commit(id))
    start.didPrepare()
    assert(start.readyID == id)
    precondition(start.commit(id))
    assert(start.isCommitted && !start.isActive)
    start.didStartActivity()
    assert(!start.isActive)
    start.didStartCollection()
    assert(start.isActive)
    assert(!start.confirmOnWatch)
  }

  static func backgroundPreparationBeforePhoneRequest() {
    var start = WorkoutStart()
    start.didPrepare()
    assert(start.readyID == nil)
    precondition(!start.commit(id))
    precondition(start.bind(id))
    assert(start.readyID == id)
    precondition(start.commit(id))
    start.didStartCollection()
    assert(!start.isActive)
    start.didStartActivity()
    assert(start.isActive)
  }

  static func retriesCannotReplaceOrRestartAWorkout() {
    var start = WorkoutStart()
    precondition(start.bind(id))
    start.didPrepare()
    precondition(start.bind(id))
    precondition(!start.bind(other))
    precondition(!start.commit(other))
    assert(start.readyID == id)
    precondition(start.commit(id))
    start.didPrepare()
    assert(start.readyID == nil)
    precondition(!start.bind(id))
    precondition(!start.commit(id))
    start.didStartActivity()
    start.didStartActivity()
    assert(!start.isActive)
    start.didStartCollection()
    assert(start.isActive)
    precondition(!start.commit(id))
  }

  static func callbacksBeforeCommitCannotConfirmAStart() {
    var start = WorkoutStart()
    precondition(start.bind(id))
    start.didPrepare()
    start.didStartActivity()
    start.didStartCollection()
    assert(!start.isActive)
    precondition(start.commit(id))
    assert(!start.isActive)
    start.didStartCollection()
    assert(!start.isActive)
  }

  static func localCountdownCompletionStillRequiresHealthKit() {
    var start = WorkoutStart(local: true)
    assert(!start.isCommitted && !start.isActive)
    precondition(!start.bind(id))
    precondition(!start.didPrepare())
    assert(!start.isCommitted && !start.pendingMetrics)
    precondition(start.finishCountdown())
    assert(start.pendingMetrics && !start.confirmOnWatch)
    precondition(!start.finishCountdown())
    start.didStartActivity()
    assert(start.pendingMetrics && !start.confirmOnWatch)
    start.didStartCollection()
    assert(start.isActive && start.confirmOnWatch && !start.pendingMetrics)
  }

  static func latePreparationNeverRestartsTheLocalCountdown() {
    var start = WorkoutStart(local: true)
    precondition(!start.finishCountdown())
    assert(start.pendingMetrics && !start.isCommitted)
    precondition(!start.bind(other))
    precondition(start.didPrepare())
    precondition(!start.didPrepare())
    start.didStartCollection()
    assert(!start.confirmOnWatch)
    start.didStartActivity()
    assert(start.confirmOnWatch && !start.pendingMetrics)
  }
}
