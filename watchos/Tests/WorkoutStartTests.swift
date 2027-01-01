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
    print("WorkoutStartTests: preparation order, retries, session identity and HealthKit confirmation passed")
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
