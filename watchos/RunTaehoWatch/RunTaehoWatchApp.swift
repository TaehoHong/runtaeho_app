import SwiftUI
import WatchKit
import CoreMotion

@main
struct RunTaehoWatchApp: App {
  @WKExtensionDelegateAdaptor(WatchAppDelegate.self) private var delegate
  @StateObject private var recorder = RunRecorder()
  var body: some Scene { WindowGroup { RunView().environmentObject(recorder) } }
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
  @State private var settings = WatchDisplaySettings.load()
  @State private var highlighted: WatchMetricSlot?
  var body: some View {
    NavigationStack {
      VStack(spacing: 0) {
        HStack(spacing: 4) {
          if let record = recorder.record {
            let paused = record.activeSince == nil
            Circle().fill(paused ? Color.orange : WatchPalette.primary).frame(width: 6, height: 6)
            Text(paused ? "일시정지" : recorder.errorMessage == RunRecorder.gpsWarning ? "GPS 없음" : settings.active(for: .top).label)
              .font(.system(size: 11, weight: .medium)).foregroundStyle(paused ? .orange : WatchPalette.text)
          } else if recorder.result != nil || recorder.phoneRun != nil {
            Text(recorder.result != nil ? "러닝 완료" : recorder.phoneRun?.state == "paused" ? "일시정지" : "휴대폰 러닝")
              .font(.system(size: 11, weight: .medium)).foregroundStyle(WatchPalette.primary)
          }
        }.frame(maxWidth: .infinity, minHeight: 27, alignment: .leading).padding(.leading, 16)
        VStack(spacing: 0) {
          if let record = recorder.record {
            TimelineView(.periodic(from: .now, by: 1)) { context in
              WatchMetricGrid(settings: settings, values: recorder.metricValues(at: context.date), now: context.date,
                highlighted: highlighted, avatar: record.ownerUserId == recorder.owner ? recorder.avatar : nil,
                motion: record.activeSince == nil ? .idle : .move) { slot in
                settings.cycle(slot)
                WKInterfaceDevice.current().play(.click)
                highlighted = slot
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { if highlighted == slot { highlighted = nil } }
              }
            }
          } else if let result = recorder.result {
            summary(result)
          } else if let run = recorder.phoneRun {
            TimelineView(.periodic(from: .now, by: 1)) { context in summary(run.values(at: context.date)) }
          } else {
            if let error = recorder.errorMessage {
              Text(error).font(.system(size: 10.5)).foregroundStyle(.orange).multilineTextAlignment(.center)
            }
            home
          }
        }.frame(maxWidth: .infinity, maxHeight: .infinity).padding(.horizontal, 6)
        HStack(spacing: 7) {
          if let record = recorder.record {
            let paused = record.activeSince == nil
            Button { recorder.togglePause() } label: {
              Image(systemName: paused ? "play.fill" : "pause.fill").font(.system(size: 19, weight: .bold))
                .frame(maxWidth: .infinity, minHeight: 44).foregroundStyle(WatchPalette.background)
                .background(WatchPalette.primary, in: Capsule())
            }.accessibilityLabel(paused ? "계속 달리기" : "일시정지")
              .disabled(!recorder.hasLiveSession || recorder.finishing)
            Button { recorder.finish() } label: {
              Text("종료").font(.system(size: 14, weight: .bold)).frame(width: 63, height: 44)
                .background(WatchPalette.control, in: Capsule())
            }.disabled(recorder.finishing)
          } else if recorder.result != nil {
            Button { recorder.result = nil } label: {
              Text("확인").font(.system(size: 16, weight: .bold)).frame(maxWidth: .infinity, minHeight: 44)
                .foregroundStyle(WatchPalette.background).background(WatchPalette.primary, in: Capsule())
            }
          } else if recorder.phoneRun == nil {
            Button { recorder.start() } label: {
              HStack(spacing: 3) { Image(systemName: "play.fill"); Text("시작") }
                .font(.system(size: 16, weight: .bold)).frame(maxWidth: .infinity, minHeight: 44)
                .foregroundStyle(WatchPalette.background).background(WatchPalette.primary, in: Capsule())
            }.disabled(!recorder.canStart)
            settingsLink
          }
        }.padding(.horizontal, 10).padding(.bottom, 16)
      }
      .buttonStyle(.plain).foregroundStyle(WatchPalette.text)
      .background(WatchPalette.background).ignoresSafeArea()
      .id(recorder.record?.sessionId)
      .alert("러닝", isPresented: Binding(get: { recorder.record != nil && recorder.errorMessage != nil && recorder.errorMessage != RunRecorder.gpsWarning },
        set: { if !$0 { recorder.errorMessage = nil } })) {
        Button("확인") { recorder.errorMessage = nil }
      } message: { Text(recorder.errorMessage ?? "") }
    }.id(recorder.phoneRun?.sessionId)
    .onReceive(NotificationCenter.default.publisher(for: WatchAppDelegate.phoneRunRequested)) { _ in
      recorder.refreshPhoneRun()
    }.onChange(of: settings) { value in value.save() }
  }
  private func summary(_ values: WatchMetricValues) -> some View {
    VStack(spacing: 5) {
      let distance = values.display(.distance, unit: settings.unit, now: Date())
      HStack(spacing: 3) {
        if let avatar = recorder.avatar {
          AnimatedAvatar(avatar: avatar, motion: recorder.phoneRun == nil
            ? recorder.completedAt.map(WatchAvatar.Motion.completed) ?? .idle
            : recorder.phoneRun?.state == "running" ? .move : .idle).frame(width: 34, height: 34)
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
