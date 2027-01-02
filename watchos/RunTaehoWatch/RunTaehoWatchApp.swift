import SwiftUI
import WatchKit
import CoreMotion

@main
struct RunTaehoWatchApp: App {
  @WKExtensionDelegateAdaptor(WatchAppDelegate.self) private var delegate
  var body: some Scene { WindowGroup { RunView().environmentObject(delegate.recorder) } }
}

// Native counterparts of PRIMARY[500]/GREY[900] in shared/styles/colors.ts,
// with the approved watch Figma text colors.
enum WatchPalette {
  static let primary = Color(red: 89 / 255, green: 236 / 255, blue: 58 / 255)
  static let background = Color(red: 32 / 255, green: 32 / 255, blue: 32 / 255)
  static let text = Color(red: 248 / 255, green: 248 / 255, blue: 248 / 255)
  static let secondary = Color(red: 180 / 255, green: 180 / 255, blue: 180 / 255)
  static let control = Color(red: 65 / 255, green: 65 / 255, blue: 67 / 255)
}

struct RunView: View {
  @EnvironmentObject var recorder: RunRecorder
  @Environment(\.scenePhase) private var phase
  @State private var settings = WatchDisplaySettings.load()
  @State private var highlighted: WatchMetricSlot?
  var body: some View {
    ZStack {
      if let countdown = recorder.countdown {
        WatchCountdownView(countdown: countdown)
          .task(id: countdown) {
            do { try await Task.sleep(until: countdown.deadline, clock: .continuous) }
            catch { return }
            guard !Task.isCancelled else { return }
            recorder.completeCountdown(countdown)
          }
          .accessibilityAction(.escape) { recorder.cancelLocalStart() }
      } else { controls }
    }
    .onAppear { if phase == .active { recorder.warmLocation() } }
    .onChange(of: phase) { state in
      if state != .active { recorder.stopHomeWarmup() }
      // Lowering the wrist can leave the app frontmost but inactive.
      if state == .background { recorder.cancelLocalStart() }
    }
    .onDisappear { recorder.stopHomeWarmup(); recorder.cancelLocalStart() }
    .onChange(of: settings) { value in value.save() }
  }
  private var controls: some View {
    let pending = recorder.pendingMetrics
    let showMetrics = !recorder.otherOwner && (pending || recorder.record != nil || recorder.phoneRun != nil)
    return NavigationStack {
      VStack(spacing: 0) {
        HStack(spacing: 4) {
          if showMetrics {
            let paused = !pending && recorder.isPaused
            if !pending { Circle().fill(paused ? Color.orange : WatchPalette.primary).frame(width: 6, height: 6) }
            let pausedLabel = recorder.awaitingResume ? "복구 · 일시정지" : "일시정지"
            Text(paused ? pausedLabel : recorder.errorMessage == RunRecorder.gpsWarning ? "GPS 없음" : settings.active(for: .top).label)
              .font(.system(size: 11, weight: .medium)).foregroundStyle(paused ? .orange : WatchPalette.text)
          } else if recorder.result != nil {
            Text("러닝 완료")
              .font(.system(size: 11, weight: .medium)).foregroundStyle(WatchPalette.primary)
          }
        }.frame(maxWidth: .infinity, minHeight: 27, alignment: .leading).padding(.leading, 16)
        VStack(spacing: 0) {
          if showMetrics {
            TimelineView(.periodic(from: .now, by: 1)) { context in
              WatchMetricGrid(settings: settings, values: recorder.metricValues(at: context.date), now: context.date,
                highlighted: highlighted, avatar: recorder.record == nil || recorder.record?.ownerUserId == recorder.owner ? recorder.avatar : nil,
                motion: recorder.isPaused ? .idle : .move) { slot in
                settings.cycle(slot)
                WKInterfaceDevice.current().play(.click)
                highlighted = slot
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { if highlighted == slot { highlighted = nil } }
              }.disabled(pending)
            }
          } else if recorder.otherOwner {
            Text("기록을 이어가려면 원래 계정으로 로그인하세요.").font(.caption).multilineTextAlignment(.center)
          } else if let result = recorder.result {
            summary(result)
          } else {
            if let error = recorder.errorMessage {
              Text(error).font(.system(size: 10.5)).foregroundStyle(.orange).multilineTextAlignment(.center)
            }
            home
              .onChange(of: phase) { if $0 == .active { recorder.warmLocation() } }
              .onChange(of: recorder.owner) { _ in if phase == .active { recorder.warmLocation() } }
              .onDisappear { recorder.stopHomeWarmup() }
          }
        }.frame(maxWidth: .infinity, maxHeight: .infinity).padding(.horizontal, 6)
        HStack(spacing: 7) {
          if showMetrics {
            let paused = !pending && recorder.isPaused
            Button { recorder.togglePause() } label: {
              Image(systemName: paused ? "play.fill" : "pause.fill").font(.system(size: 19, weight: .bold))
                .frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(WatchPalette.background)
                .background(WatchPalette.primary, in: Capsule())
            }.accessibilityLabel(paused ? "계속 달리기" : "일시정지")
              .disabled(!recorder.canTogglePause)
            WatchFinishButton(finish: recorder.finish)
              .disabled(!recorder.canControl || phase != .active)
              .id(recorder.canControl && phase == .active)
          } else if recorder.result != nil {
            Button { recorder.result = nil } label: {
              Text("확인").font(.system(size: 16, weight: .bold)).frame(maxWidth: .infinity, minHeight: 44)
                .foregroundStyle(WatchPalette.background).background(WatchPalette.primary, in: Capsule())
            }
          } else if !recorder.otherOwner {
            Button { recorder.start() } label: {
              HStack(spacing: 3) { Image(systemName: "play.fill"); Text("시작") }
                .font(.system(size: 16, weight: .bold)).frame(maxWidth: .infinity, minHeight: 44)
                .foregroundStyle(WatchPalette.background).background(WatchPalette.primary, in: Capsule())
            }.disabled(!recorder.canStart)
            settingsLink.disabled(recorder.isStarting)
          }
        }.padding(.horizontal, 10).padding(.bottom, 16)
      }
      .buttonStyle(.plain).foregroundStyle(WatchPalette.text)
      .background(WatchPalette.background).ignoresSafeArea()
      .alert("러닝", isPresented: Binding(get: { (recorder.record != nil || recorder.phoneRun != nil) && recorder.errorMessage != nil && recorder.errorMessage != RunRecorder.gpsWarning },
        set: { if !$0 { recorder.errorMessage = nil } })) {
        Button("확인") { recorder.errorMessage = nil }
      } message: { Text(recorder.errorMessage ?? "") }
    }.id(recorder.record?.sessionId ?? recorder.phoneRun?.sessionId)
  }
  private func summary(_ values: WatchMetricValues) -> some View {
    VStack(spacing: 5) {
      let distance = values.display(.distance, unit: settings.unit, now: Date())
      HStack(spacing: 3) {
        if let avatar = recorder.avatar {
          AnimatedAvatar(avatar: avatar, motion: recorder.completedAt.map(WatchAvatar.Motion.completed) ?? .idle).frame(width: 34, height: 34)
        }
        Text("\(distance.value) \(distance.unit)").font(.system(size: 27, weight: .bold, design: .rounded))
      }
      HStack(spacing: 8) {
        ForEach([WatchMetric.duration, .averagePace], id: \.self) { metric in
          let display = values.display(metric, unit: settings.unit, now: Date())
          VStack(spacing: 2) {
            Text(metric.label).font(.system(size: 10.5)).foregroundStyle(WatchPalette.secondary)
            Text(display.value).font(.system(size: 16, weight: .bold, design: .rounded))
          }.frame(maxWidth: .infinity)
        }
      }
    }.monospacedDigit().lineLimit(1).minimumScaleFactor(0.55)
  }
  private var home: some View {
    let size: CGFloat = recorder.errorMessage != nil ? 46 : 68
    return VStack(spacing: 4) {
      if let avatar = recorder.avatar {
        AnimatedAvatar(avatar: avatar, motion: recorder.completedAt.map(WatchAvatar.Motion.completed) ?? .idle)
          .frame(width: size, height: size)
      }
      Text("야외 러닝").font(.system(size: 18, weight: .bold))
      if recorder.owner == nil { Text("휴대폰에서 로그인하여 연결하세요.").font(.caption).multilineTextAlignment(.center) }
    }
  }
  private var settingsLink: some View {
    NavigationLink { WatchSettingsView(settings: $settings) } label: {
      Image(systemName: "gearshape.fill").font(.system(size: 19)).frame(width: 44, height: 44)
        .background(WatchPalette.control, in: Circle())
    }.buttonStyle(.plain).accessibilityLabel("설정")
  }
}

private struct WatchFinishButton: View {
  let finish: () -> Void
  @Environment(\.isEnabled) private var enabled
  @GestureState private var hold = WatchFinishHold.idle
  @State private var finishedHold = WatchFinishHold.idle

  private func finishIfReady() {
    guard enabled, hold != finishedHold, hold.remaining(at: .now) == 0 else { return }
    finishedHold = hold
    finish()
  }

  var body: some View {
    let frame = CGRect(x: 0, y: 0, width: 63, height: 44)
    TimelineView(.animation(minimumInterval: 0.1, paused: hold == .idle)) { _ in
      let seconds = hold.remaining(at: .now)
      Text(seconds.map { "\($0)초" } ?? "종료 3초")
        .font(.system(size: 14, weight: .bold)).monospacedDigit()
        .frame(width: frame.width, height: frame.height)
        .background(WatchPalette.control, in: Capsule())
    }
    .frame(width: frame.width, height: frame.height)
    .contentShape(Capsule())
    .gesture(DragGesture(minimumDistance: 0).updating($hold) { value, state, _ in
      state.update(inside: Capsule().path(in: frame).contains(value.location), at: .now)
    }.onEnded { value in
      if Capsule().path(in: frame).contains(value.location) { finishIfReady() }
    })
    .task(id: hold) {
      guard case .holding(let deadline) = hold else { return }
      do { try await Task.sleep(until: deadline, clock: .continuous) } catch { return }
      if !Task.isCancelled { finishIfReady() }
    }
    .accessibilityAddTraits(.isButton)
    .accessibilityLabel("러닝 종료")
    .accessibilityHint("3초간 길게 누르세요")
  }
}

private struct WatchCountdownView: View {
  let countdown: WatchStartCountdown
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  // Centered Cafe24PROUP outlines from the approved 3–2–1 artwork.
  private static let digits: [Path] = {
    let outlines: [[(CGFloat, CGFloat)]] = [
      [
        (312, 794), (-138, 844), (-138, -364), (-312, -344), (-312, -744), (312, -844)
      ],
      [
        (118, -149), (118, -457), (-152, -427), (-152, -263), (-602, -213), (-602, -635),
        (-326, -665), (-326, -783), (202, -841), (202, -707), (560, -745), (560, -73),
        (272, -41), (272, 217), (-152, 265), (-152, 427), (602, 343), (602, 707),
        (-602, 841), (-602, 173), (-294, 141), (-294, -103)
      ],
      [
        (139, -209), (139, -457), (-131, -427), (-131, -283), (-581, -233), (-581, -635),
        (-305, -665), (-305, -783), (223, -841), (223, -707), (581, -745), (581, -125),
        (293, -93), (293, 43), (581, 13), (581, 635), (245, 671), (245, 783),
        (-283, 841), (-283, 711), (-581, 745), (-581, 365), (-131, 315), (-131, 449),
        (131, 419), (131, 175), (-273, 221), (-273, -163)
      ]
    ]
    return outlines.map { points in
      Path { path in
        path.addLines(points.map { CGPoint(x: $0.0, y: $0.1) })
        path.closeSubpath()
      }
    }
  }()

  var body: some View {
    GeometryReader { screen in
      TimelineView(.animation(minimumInterval: 1.0 / 30)) { _ in
        if let frame = countdown.frame(at: .now, reduceMotion: reduceMotion) {
          let digit = Self.digits[frame.digit - 1]
          let scale = screen.size.width * 0.73 * frame.scale / digit.boundingRect.height
          let bounds = digit.boundingRect
          digit.applying(CGAffineTransform(scaleX: scale, y: scale).translatedBy(x: -bounds.minX, y: -bounds.minY))
            .fill(LinearGradient(stops: [
              .init(color: WatchPalette.primary, location: 0),
              .init(color: Color(red: 119 / 255, green: 1, blue: 173 / 255), location: 0.53),
              .init(color: Color(red: 196 / 255, green: 1, blue: 132 / 255), location: 1),
            ], startPoint: .bottomLeading, endPoint: UnitPoint(x: 0.93, y: 0)))
            .frame(width: bounds.width * scale, height: bounds.height * scale)
            .position(x: screen.size.width / 2, y: screen.size.height / 2)
            .accessibilityLabel("\(frame.digit)초")
        }
      }
    }
    .background(Color(red: 3 / 255, green: 4 / 255, blue: 4 / 255))
    .ignoresSafeArea()
    .persistentSystemOverlays(.hidden)
  }
}

private struct AnimatedAvatar: View {
  let avatar: WatchAvatar
  let motion: WatchAvatar.Motion
  @Environment(\.scenePhase) private var phase
  @Environment(\.isLuminanceReduced) private var dimmed
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    let paused = phase != .active || dimmed || reduceMotion
    TimelineView(.animation(minimumInterval: 1.0 / 15, paused: paused)) { context in
      let frame = paused ? 0 : motion.frame(at: context.date)
      Image(decorative: avatar.frames[frame], scale: 1)
        .interpolation(.none).resizable().scaledToFit()
    }.accessibilityHidden(true)
  }
}

struct WatchMetricGrid: View {
  let settings: WatchDisplaySettings
  let values: WatchMetricValues
  let now: Date
  var highlighted: WatchMetricSlot? = nil
  var preview = false
  var avatar: WatchAvatar?
  var motion: WatchAvatar.Motion = .idle
  let tapped: (WatchMetricSlot) -> Void
  var body: some View {
    VStack(spacing: 0) {
      cell(.top, size: preview ? 28 : 36)
      HStack(spacing: 0) {
        cell(.middle, size: 16)
        Divider().frame(height: 26)
        cell(.bottomLeft, size: 18)
        Divider().frame(height: 26)
        cell(.bottomRight, size: 18)
      }
    }
  }
  private func cell(_ slot: WatchMetricSlot, size: CGFloat) -> some View {
    let metric = settings.active(for: slot)
    let display = values.display(metric, unit: settings.unit, now: now)
    let selected = highlighted == slot
    let pace = metric == .currentPace || metric == .averagePace
    let unit = display.unit
    let value = pace ? display.value.replacingOccurrences(of: "'", with: "′").replacingOccurrences(of: "\"", with: "″") : display.value
    return Button { tapped(slot) } label: {
      VStack(spacing: 2) {
        if slot != .top || preview {
          HStack(spacing: 2) {
            if metric == .heartRate { Image(systemName: "heart.fill").font(.system(size: 8)).foregroundStyle(.pink) }
            Text(metric.label + (slot != .top && (metric == .distance || metric == .speed) ? " " + unit : ""))
              .font(.system(size: 10.5)).foregroundStyle(WatchPalette.secondary).lineLimit(1).minimumScaleFactor(0.7)
          }
        }
        HStack(spacing: 0) {
          if slot == .top, let avatar {
            AnimatedAvatar(avatar: avatar, motion: motion).frame(width: 45, height: 45)
          }
          HStack(alignment: .firstTextBaseline, spacing: 1) {
            Text(value).font(.system(size: size, weight: .bold, design: .rounded)).monospacedDigit()
              .minimumScaleFactor(0.45).lineLimit(1)
            if slot == .top && !unit.isEmpty {
              Text(unit).font(.system(size: 11)).foregroundStyle(WatchPalette.secondary).fixedSize()
            }
          }
        }.foregroundStyle(selected ? WatchPalette.primary : WatchPalette.text)
      }.frame(maxWidth: .infinity, minHeight: 44)
        .background(selected ? WatchPalette.primary.opacity(0.12) : Color.clear)
        .contentShape(Rectangle())
        .clipShape(RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(preview || selected ? (selected ? WatchPalette.primary : WatchPalette.secondary.opacity(0.4)) : .clear, lineWidth: 1))
    }.buttonStyle(.plain)
      .accessibilityLabel("\(metric.label), \(display.value) \(display.unit)")
      .accessibilityHint(preview ? "전환할 지표 선택" : "다음 선택 지표로 전환")
      .animation(.easeOut(duration: 0.15), value: selected)
  }
}

struct WatchSettingsView: View {
  @EnvironmentObject var recorder: RunRecorder
  @Binding var settings: WatchDisplaySettings
  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        NavigationLink { WatchUnitSettingsView(settings: $settings) } label: {
          HStack { Text("단위"); Spacer(); Text(settings.unit.rawValue).foregroundStyle(WatchPalette.secondary); Image(systemName: "chevron.right") }
            .frame(minHeight: 44)
        }
        NavigationLink { WatchLayoutSettingsView(settings: $settings) } label: {
          HStack { Text("러닝 화면"); Spacer(); Image(systemName: "chevron.right") }.frame(minHeight: 44)
        }
        Button("심박·칼로리 연동") { recorder.requestExtraMetrics() }.frame(minHeight: 44)
        if CMPedometer.isCadenceAvailable() && CMPedometer.authorizationStatus() == .notDetermined {
          Button("케이던스 측정 허용") { recorder.requestCadence() }.frame(minHeight: 44)
        }
      }.font(.system(size: 14))
    }.navigationTitle("설정").background(WatchPalette.background)
  }
}
struct WatchUnitSettingsView: View {
  @Binding var settings: WatchDisplaySettings
  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        ForEach(WatchDisplayUnit.allCases, id: \.self) { unit in
          Button { settings.unit = unit } label: {
            HStack {
              VStack(alignment: .leading, spacing: 4) {
                Text(unit.rawValue).font(.system(size: 15, weight: .semibold))
                Text("\(unit.distance) · \(unit.pace) · \(unit.speed)").font(.system(size: 10)).foregroundStyle(WatchPalette.secondary)
              }
              Spacer()
              if settings.unit == unit { Image(systemName: "checkmark").foregroundStyle(WatchPalette.primary) }
            }.frame(maxWidth: .infinity, minHeight: 44)
          }.tint(settings.unit == unit ? WatchPalette.primary : .gray)
            .accessibilityAddTraits(settings.unit == unit ? .isSelected : [])
        }
      }
    }.navigationTitle("단위").background(WatchPalette.background)
  }
}
struct WatchLayoutSettingsView: View {
  @Binding var settings: WatchDisplaySettings
  @State private var editing: WatchMetricSlot?
  // Illustrative settings preview, separate from the live recorder.
  private let now = Date(timeIntervalSince1970: 1000)
  var body: some View {
    ScrollView {
      WatchMetricGrid(settings: settings,
        values: WatchMetricValues(elapsed: 1404, distanceMeters: 2660, active: true,
          speed: WatchLiveSample(value: 3, timestamp: now), heartRate: WatchLiveSample(value: 148, timestamp: now),
          cadence: WatchLiveSample(value: 172, timestamp: now), calories: 284), now: now, preview: true) { editing = $0 }
        .accessibilityLabel("러닝 화면 미리보기")
    }.navigationTitle("러닝 화면").background(WatchPalette.background)
      .navigationDestination(isPresented: Binding(get: { editing != nil }, set: { if !$0 { editing = nil } })) {
        if let slot = editing { WatchMetricPicker(settings: $settings, slot: slot) }
      }
  }
}
struct WatchMetricPicker: View {
  @Binding var settings: WatchDisplaySettings
  let slot: WatchMetricSlot
  var body: some View {
    ScrollView {
      VStack(spacing: 6) {
        WatchSlotMap(selected: slot).frame(width: 32, height: 24).accessibilityHidden(true)
        Text("전환할 지표").font(.system(size: 16, weight: .semibold)).padding(.bottom, 4)
        ForEach(WatchMetric.allCases, id: \.self) { metric in
          let selected = settings.favorites(for: slot).contains(metric)
          let count = settings.favorites(for: slot).count
          Button { if settings.toggle(metric, in: slot) { WKInterfaceDevice.current().play(.click) } } label: {
            HStack {
              Text(metric.label).font(.system(size: 14))
              Spacer()
              Image(systemName: selected ? "checkmark.square.fill" : "square")
                .foregroundStyle(selected ? WatchPalette.primary : WatchPalette.secondary)
            }.frame(maxWidth: .infinity, minHeight: 44)
          }.tint(selected ? WatchPalette.primary : .gray)
            .disabled(selected ? count == 1 : count >= 3)
            .accessibilityLabel(metric.label)
            .accessibilityValue(selected ? "선택됨" : "선택 안 됨")
        }
      }.padding(.horizontal, 2)
    }.background(WatchPalette.background)
  }
}
struct WatchSlotMap: View {
  let selected: WatchMetricSlot
  var body: some View {
    VStack(spacing: 2) {
      block(.top)
      HStack(spacing: 2) { block(.middle); block(.bottomLeft); block(.bottomRight) }
    }
  }
  private func block(_ slot: WatchMetricSlot) -> some View {
    RoundedRectangle(cornerRadius: 1)
      .fill(selected == slot ? WatchPalette.primary : .clear)
      .overlay(RoundedRectangle(cornerRadius: 1).stroke(selected == slot ? WatchPalette.primary : WatchPalette.secondary, lineWidth: 1))
  }
}
