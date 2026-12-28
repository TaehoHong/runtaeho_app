#!/usr/bin/env bash
#
# 스토어 배포 — 이 맥에서 네이티브를 빌드해 App Store Connect / Google Play에 올린다.
#
# Android 운영 업로드는 EAS Submit, iOS는 API key 기반 fastlane을 사용한다.
#
# 버전과 빌드번호는 배포 브랜치를 만들기 전에 main에서 올린다. 이 스크립트는 소스를 바꾸지 않는다.
#
#   bash scripts/deploy-store.sh --platform ios
#   bash scripts/deploy-store.sh --platform android --no-submit
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PLATFORM="all"
PROFILE="production"
SUBMIT=1
ALLOW_DIRTY=0
RUN_PODS=0
PREFLIGHT_ONLY=0
RESUME=0
SUBMIT_REVIEW=0
LOCK_HELD=0
LOCK_DIR="$ROOT/build/deploy.lock"

OUT_DIR="$ROOT/build/release"

STEP="시작"
die() { echo "오류: $*" >&2; exit 1; }
info() { echo "▸ $*"; }
step() { STEP="$1"; echo ""; echo "=== $1 ==="; }
finish() {
  local code=$?
  trap - EXIT
  if [[ $LOCK_HELD -eq 1 ]]; then
    rmdir "$LOCK_DIR" || { echo "배포 잠금 해제 실패: $LOCK_DIR" >&2; code=1; }
  fi
  if [[ $code -ne 0 ]]; then echo "실패한 단계: $STEP" >&2; fi
  exit "$code"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

usage() {
  cat <<'EOF'
사용법: bash scripts/deploy-store.sh [옵션]

  --profile <name>      develop | production (기본: production)
  --platform <name>     all | ios | android      (기본: all)
  --no-submit           빌드만 하고 스토어 업로드는 하지 않는다
  --pods                빌드 전 pod install 실행
  --allow-dirty         커밋되지 않은 변경이 있어도 빌드 (--no-submit 전용)
  --preflight-only      사전 조건만 확인하고 종료
  --resume              실패한 빌드 재시도 (소스 동일 여부 확인)
  --submit-review       iOS 업로드 후 해당 버전/빌드를 심사에 제출 (승인 후 수동 출시)

업로드는 운영 release/<버전>, 개발 develop 브랜치에서만 한다.
사전 준비는 docs/deployment.md 참고.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile) PROFILE="${2:-}"; shift 2 ;;
    --platform) PLATFORM="${2:-}"; shift 2 ;;
    --no-submit) SUBMIT=0; shift ;;
    --pods) RUN_PODS=1; shift ;;
    --allow-dirty) ALLOW_DIRTY=1; shift ;;
    --preflight-only) PREFLIGHT_ONLY=1; shift ;;
    --resume) RESUME=1; shift ;;
    --submit-review) SUBMIT_REVIEW=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage; die "알 수 없는 인자: $1" ;;
  esac
done

case "$PLATFORM" in
  all|ios|android) ;;
  *) die "지원하지 않는 플랫폼: $PLATFORM (all | ios | android)" ;;
esac

case "$PROFILE" in
  production) ;;
  develop) OUT_DIR="$ROOT/build/develop" ;;
  *) die "지원하지 않는 배포 프로파일: $PROFILE (develop | production)" ;;
esac
[[ "$PROFILE" == production || $SUBMIT_REVIEW -eq 0 ]] || die "개발 앱은 운영 심사에 제출하지 않는다."
source "$ROOT/scripts/deployment-config.sh"
IOS_CONFIGURATION="$(node scripts/app-profile.cjs get "$PROFILE" iosConfiguration)"
IOS_SCHEME="$(node scripts/app-profile.cjs get "$PROFILE" iosScheme)"

want_ios() { [[ "$PLATFORM" == "all" || "$PLATFORM" == "ios" ]]; }
want_android() { [[ "$PLATFORM" == "all" || "$PLATFORM" == "android" ]]; }

[[ $SUBMIT -eq 0 || $ALLOW_DIRTY -eq 0 ]] || die "--allow-dirty는 업로드하지 않는 --no-submit 빌드에서만 사용한다."
if [[ $SUBMIT_REVIEW -eq 1 ]]; then
  want_ios && [[ $SUBMIT -eq 1 ]] || die "--submit-review는 iOS 업로드와 함께 사용한다."
  command -v fastlane >/dev/null || die "설치된 fastlane이 필요하다."
  check_asc_api_key || exit 1
  FASTLANE_SKIP_UPDATE_CHECK=1 FASTLANE_HIDE_CHANGELOG=1 fastlane production_preflight || die "운영 App Store Connect 앱과 API key 접근 권한을 확인한다."
fi

# gradle 프로퍼티가 ~/.gradle/gradle.properties 또는 ORG_GRADLE_PROJECT_* 로 있는지 확인
has_gradle_property() {
  local key="$1"
  local env_name="ORG_GRADLE_PROJECT_${key}"
  [[ -n "${!env_name:-}" ]] && return 0
  [[ -f "$HOME/.gradle/gradle.properties" ]] && grep -q "^${key}=" "$HOME/.gradle/gradle.properties"
}

# ---------------------------------------------------------------- 프리플라이트

step "프리플라이트"

[[ $SUBMIT -eq 0 ]] || node scripts/release-branch.cjs store "$PROFILE" "$PLATFORM"

if [[ $RESUME -eq 1 ]]; then
  node scripts/release-state.cjs check "$PLATFORM" "$PROFILE"
elif [[ $ALLOW_DIRTY -eq 0 ]] && [[ -n "$(git status --porcelain)" ]]; then
  git status --short
  die "커밋되지 않은 변경이 있다. 어떤 커밋이 스토어에 올라갔는지 추적할 수 없다."
fi

# 빌드와 OTA에서 앱 모드를 명시한다. 선택한 환경의 API 주소를 검증한다.
PROFILE_EXPORTS="$(node scripts/app-profile.cjs shell "$PROFILE")"
eval "$PROFILE_EXPORTS"
node scripts/check-env.cjs remote "$PROFILE"
[[ -n "${SENTRY_AUTH_TOKEN:-}" ]] || die "SENTRY_AUTH_TOKEN을 셸 환경변수로 주입한다 (저장소에 저장하지 않음)."

if want_ios; then
  command -v xcodebuild >/dev/null 2>&1 || die "xcodebuild를 찾을 수 없다."
  python3 scripts/sign-ios.py preflight "$PROFILE"
  [[ -f "$ROOT/scripts/ExportOptions.plist" ]] || die "scripts/ExportOptions.plist가 없다."
  xcodebuild -workspace ios/app.xcworkspace -scheme "$IOS_SCHEME" -configuration "$IOS_CONFIGURATION" \
    -destination 'generic/platform=iOS' -showBuildSettings >/dev/null 2>&1 || \
    die "Xcode의 iOS 플랫폼 설치와 선택한 스킴·구성을 확인한다 (Xcode > Settings > Components)."

fi

if want_android; then
  if [[ "$PROFILE" == develop ]]; then
    [[ -f "$CREDENTIALS_DIR/android-development.properties" ]] || die "npm run signing:dev:android로 개발 서명키를 먼저 준비한다."
  else
  for key in RUNTAEHO_UPLOAD_STORE_FILE RUNTAEHO_UPLOAD_STORE_PASSWORD \
             RUNTAEHO_UPLOAD_KEY_ALIAS RUNTAEHO_UPLOAD_KEY_PASSWORD; do
    has_gradle_property "$key" || die "업로드 키 서명 설정이 없다: $key
~/.gradle/gradle.properties에 4개 값을 넣어야 한다. docs/deployment.md 참고.
이 설정 없이 빌드하면 debug 키로 서명되어 Play가 거부한다."
  done
  info "업로드 키 서명 프로퍼티  확인됨"
  fi
fi

if [[ $SUBMIT -eq 1 ]]; then
  if want_ios; then bash scripts/submit-store.sh --profile "$PROFILE" --platform ios --preflight-only; fi
  if want_android; then bash scripts/submit-store.sh --profile "$PROFILE" --platform android --preflight-only; fi
fi

if [[ $PREFLIGHT_ONLY -eq 1 ]]; then
  echo ""
  info "프리플라이트 통과"
  exit 0
fi

mkdir -p "$ROOT/build"
mkdir "$LOCK_DIR" 2>/dev/null || die "다른 배포가 실행 중이다. 종료된 작업이라면 build/deploy.lock을 확인한다."
LOCK_HELD=1

# ---------------------------------------------------------------- 버전

step "버전 확인"

node scripts/version.js status "$PLATFORM"
# 빌드한 소스 상태를 기록하여 실패 시 같은 소스로만 재시도한다.
node scripts/release-state.cjs save "$PLATFORM" "$PROFILE"

IOS_VERSION="$(node scripts/version.js get ios nativeVersion)"
ANDROID_VERSION="$(node scripts/version.js get android nativeVersion)"
IOS_BUILD="$(sed -n 's/.*CURRENT_PROJECT_VERSION = \([^;]*\);.*/\1/p' \
  ios/app.xcodeproj/project.pbxproj | head -1 | tr -d ' ' || true)"
ANDROID_CODE="$(sed -n 's/.*versionCode \([0-9]*\).*/\1/p' android/app/build.gradle | head -1 || true)"

mkdir -p "$OUT_DIR/ios" "$OUT_DIR/android"

# 서버 환경은 앞에서 선택한 프로파일을 유지한다. 개발 앱도 Release 번들을 사용한다.
export EXPO_PUBLIC_ENV="$PROFILE"

# ---------------------------------------------------------------- iOS

IPA_PATH=""
if want_ios; then
  export RUNTAEHO_PLATFORM=ios
  step "iOS 빌드 ($IOS_VERSION build $IOS_BUILD)"

  if [[ $RUN_PODS -eq 1 ]]; then
    info "pod install"
    (cd ios && pod install)
  fi

  ARCHIVE_PATH="$OUT_DIR/ios/app-$IOS_VERSION-$IOS_BUILD.xcarchive"
  EXPORT_PATH="$OUT_DIR/ios/export-$IOS_VERSION-$IOS_BUILD"
  rm -rf "$ARCHIVE_PATH" "$EXPORT_PATH"

  info "iOS 아카이브"
  xcodebuild \
    -workspace ios/app.xcworkspace \
    -scheme "$IOS_SCHEME" \
    -configuration "$IOS_CONFIGURATION" \
    -destination 'generic/platform=iOS' \
    -archivePath "$ARCHIVE_PATH" \
    CODE_SIGNING_ALLOWED=NO \
    archive

  if [[ "$PROFILE" == develop ]]; then
    WATCH_ARCHIVE="$OUT_DIR/ios/watch-$IOS_VERSION-$IOS_BUILD.xcarchive"
    xcodebuild -project watchos/RunTaehoWatch.xcodeproj -scheme WatchDevelopment \
      -configuration Development -destination 'generic/platform=watchOS' -archivePath "$WATCH_ARCHIVE" \
      SKIP_INSTALL=NO CODE_SIGNING_ALLOWED=NO archive
    ditto "$WATCH_ARCHIVE/Products/Applications/RunTaehoWatch.app" \
      "$ARCHIVE_PATH/Products/Applications/RunTaeho.app/Watch/RunTaehoWatch.app"
    ditto "$WATCH_ARCHIVE/dSYMs" "$ARCHIVE_PATH/dSYMs"
  fi

  info "IPA 내보내기"
  python3 scripts/sign-ios.py export "$PROFILE" "$ARCHIVE_PATH" "$EXPORT_PATH"

  IPA_PATH="$(find "$EXPORT_PATH" -maxdepth 1 -name '*.ipa' 2>/dev/null | head -1 || true)"
  [[ -n "$IPA_PATH" ]] || die "IPA를 찾지 못했다: $EXPORT_PATH"
  info "IPA  $IPA_PATH"
fi

# ---------------------------------------------------------------- Android

ANDROID_PATH=""
WEAR_PATH=""
if want_android; then
  export RUNTAEHO_PLATFORM=android
  step "Android 빌드 ($ANDROID_VERSION versionCode $ANDROID_CODE)"

  if [[ "$PROFILE" == develop ]]; then
    (cd android && ./gradlew :app:assembleDevelopmentRelease)
    BUILT_ANDROID="$ROOT/android/app/build/outputs/apk/development/release/app-development-release.apk"
    ANDROID_PATH="$OUT_DIR/android/app-$ANDROID_VERSION-$ANDROID_CODE.apk"
    (cd wearos && ./gradlew :app:assembleDevelopmentRelease -PphoneVersion="$ANDROID_VERSION" -PphoneCode="$ANDROID_CODE")
    WEAR_PATH="$OUT_DIR/android/wear-$ANDROID_VERSION-$ANDROID_CODE.apk"
    cp "$ROOT/wearos/app/build/outputs/apk/development/release/app-development-release.apk" "$WEAR_PATH"
    info "Wear OS  $WEAR_PATH"
  else
    (cd android && ./gradlew :app:bundleProductionRelease)
    BUILT_ANDROID="$ROOT/android/app/build/outputs/bundle/productionRelease/app-production-release.aab"
    ANDROID_PATH="$OUT_DIR/android/app-$ANDROID_VERSION-$ANDROID_CODE.aab"
    bash scripts/verify-aab.sh "$BUILT_ANDROID"
  fi
  [[ -f "$BUILT_ANDROID" ]] || die "Android 산출물을 찾지 못했다: $BUILT_ANDROID"
  cp "$BUILT_ANDROID" "$ANDROID_PATH"
  info "Android  $ANDROID_PATH"
fi

# ---------------------------------------------------------------- 제출

if [[ $SUBMIT -eq 1 ]]; then
  if [[ -n "$IPA_PATH" ]]; then
    step "App Store Connect 업로드"
    bash scripts/submit-store.sh --profile "$PROFILE" --platform ios --path "$IPA_PATH"
  fi

  if [[ -n "$ANDROID_PATH" ]]; then
    if [[ "$PROFILE" == develop ]]; then step "Firebase App Distribution 업로드"; else step "Google Play 업로드"; fi
    if [[ -n "$WEAR_PATH" ]]; then
      bash scripts/submit-store.sh --profile develop --platform android --path "$WEAR_PATH"
    fi
    bash scripts/submit-store.sh --profile "$PROFILE" --platform android --path "$ANDROID_PATH"
  fi
  if [[ -n "$IPA_PATH" && $SUBMIT_REVIEW -eq 1 ]]; then
    step "iOS 심사 제출"
    bash scripts/submit-review.sh "$IOS_VERSION" "$IOS_BUILD"
  fi
fi

# ---------------------------------------------------------------- 요약

step "완료"
if [[ -n "$IPA_PATH" ]]; then
  echo "iOS         $IOS_VERSION build $IOS_BUILD  →  $IPA_PATH"
fi
if [[ -n "$ANDROID_PATH" ]]; then
  echo "Android     $ANDROID_VERSION versionCode $ANDROID_CODE  →  $ANDROID_PATH"
fi
echo ""

if [[ $SUBMIT -eq 1 && "$PROFILE" == develop ]]; then
  [[ -z "$IPA_PATH" ]] || echo "iOS 개발 앱: TestFlight 내부 그룹 배포 완료"
  [[ -z "$ANDROID_PATH" ]] || echo "Android 개발 앱: Firebase 테스터 그룹 배포 완료"
elif [[ $SUBMIT -eq 1 ]]; then
  echo "남은 수동 단계:"
  if [[ -n "$IPA_PATH" ]]; then
    if [[ $SUBMIT_REVIEW -eq 1 ]]; then
      echo "  - iOS: 심사 제출 완료. 승인 후 App Store Connect에서 수동 출시한다."
    else
      echo "  - iOS: Apple 처리 후 npm run submit:review:ios -- $IOS_VERSION $IOS_BUILD 로 심사에 제출한다."
    fi
  fi
  if [[ -n "$ANDROID_PATH" ]]; then
    node -e 'const s=require("./eas.json").submit.production.android; console.log(`  - Android: ${s.track} / ${s.releaseStatus}. 실제 공개 시점은 Play 심사 및 게시 설정에 따른다.`)'
  fi
fi
