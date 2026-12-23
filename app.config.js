// Environment-specific configuration
// 앱 프로파일은 app-profiles.json, 서버 값은 app-profile.cjs에서 선택한다.
const ENV = process.env.EXPO_PUBLIC_ENV || 'develop';
const { getProfile } = require('./scripts/app-profile.cjs');
const profile = getProfile(ENV);
const local = process.env.RUNTAEHO_LOCAL === '1';
if ((process.env.EAS_BUILD_PROFILE && process.env.EAS_BUILD_PROFILE !== ENV) ||
    (process.env.EXPO_PUBLIC_API_BASE_URL && process.env.EXPO_PUBLIC_API_BASE_URL !== profile.apiBaseUrl) ||
    (process.env.RUNTAEHO_OTA_CHANNEL && process.env.RUNTAEHO_OTA_CHANNEL !== profile.channel) ||
    (local && ENV !== 'develop')) {
  throw new Error('앱 프로파일, API 주소, OTA 채널을 확인하세요.');
}

// Platform app versions and OTA compatibility are independent of the npm package version.
const packageJson = require('./package.json');
const appVersions = require('./scripts/app-versions.json');
const targetPlatform = process.env.RUNTAEHO_PLATFORM;
if (targetPlatform && !['ios', 'android'].includes(targetPlatform)) {
  throw new Error('RUNTAEHO_PLATFORM은 ios 또는 android여야 한다.');
}
const appVersion = targetPlatform ? appVersions[targetPlatform].version : packageJson.version;
const googleMapsAndroidApiKey =
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY ||
  process.env.GOOGLE_MAPS_ANDROID_API_KEY;

export default {
  expo: {
    name: local ? profile.localName : profile.name,
    slug: "runtaeho",
    version: appVersion,
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: profile.scheme,
    userInterfaceStyle: "automatic",
    assetBundlePatterns: ["**/*"],
    // EAS Update 설정
    updates: {
      enabled: !local,
      checkAutomatically: "ON_LOAD",
      fallbackToCacheTimeout: 0,
      url: "https://u.expo.dev/daaffe2d-52cf-427d-ad87-2b05cde55f58",
      requestHeaders: { 'expo-channel-name': profile.channel },
    },
    ios: {
      version: appVersions.ios.version,
      runtimeVersion: appVersions.ios.runtimeVersion,
      icon: "./ios/app/Images.xcassets/AppIcon.appiconset/1024-ios.png",
      supportsTablet: true,
      bundleIdentifier: profile.applicationId,
      usesAppleSignIn: true,
      appleTeamId: "3F893P33SC",
      infoPlist: {
        CFBundleLocalizations: ["ko", "ja"],
        NSLocationWhenInUseUsageDescription: "달려라 태호군은 러닝 중 실시간으로 GPS 경로를 추적하고, 이동 거리와 페이스를 계산합니다.",
        NSMotionUsageDescription: "걸음 수 측정 및 러닝 페이스 분석을 위해 동작 및 피트니스 데이터를 사용합니다.",
        NSSupportsLiveActivities: true,
        UIBackgroundModes: ["location"],
        GIDClientID: profile.iosClientId
      }
    },
    android: {
      version: appVersions.android.version,
      runtimeVersion: appVersions.android.runtimeVersion,
      adaptiveIcon: {
        foregroundImage: "./assets/images/android-icon-foreground.png",
        backgroundImage: "./assets/images/android-icon-background.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png",
        backgroundColor: "#59EC3A"
      },
      predictiveBackGestureEnabled: false,
      package: profile.applicationId,
      googleServicesFile: './android/app/google-services.json',
      permissions: [
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "ACTIVITY_RECOGNITION", // 동작 및 피트니스 (걸음 수)
        "FOREGROUND_SERVICE",
        "FOREGROUND_SERVICE_LOCATION", // Foreground Service (위치)
        "POST_NOTIFICATIONS",
        "POST_PROMOTED_NOTIFICATIONS"
      ],
      ...(googleMapsAndroidApiKey
        ? {
            config: {
              googleMaps: {
                apiKey: googleMapsAndroidApiKey
              }
            }
          }
        : {})
    },
    web: {
      output: "static",
      favicon: "./assets/images/favicon.png"
    },
    plugins: [
      "expo-notifications",
      "expo-router",
      [
        "expo-image-picker",
        {
          "cameraPermission": "프로필 사진 및 러닝 기록 공유 배경 촬영을 위해 카메라 접근 권한이 필요합니다.",
          "photosPermission": "프로필 사진 및 러닝 기록 공유 배경 이미지 선택을 위해 사진 라이브러리 접근 권한이 필요합니다."
        }
      ],
      [
        "expo-location",
        {
          locationAlwaysAndWhenInUsePermission: false,
          locationAlwaysPermission: false,
          locationWhenInUsePermission: "달려라 태호군은 러닝 중 실시간으로 GPS 경로를 추적하고, 이동 거리와 페이스를 계산합니다. 예를 들어, 5km 러닝 시 정확한 경로와 거리, 평균 페이스가 기록됩니다.",
          isIosBackgroundLocationEnabled: true,
          isAndroidBackgroundLocationEnabled: false,
          isAndroidForegroundServiceEnabled: true
        }
      ],
      [
        "expo-sensors",
        {
          motionPermission: "걸음 수 측정 및 러닝 페이스 분석을 위해 동작 및 피트니스 데이터를 사용합니다."
        }
      ],
      [
        "expo-splash-screen",
        {
          image: "./assets/images/splash.png",
          resizeMode: "cover",
          backgroundColor: "#59EC3A",
          android: {
            image: "./assets/images/splash-android.png",
            imageWidth: 160,
            resizeMode: "contain",
            backgroundColor: "#FFFFFF",
            dark: { backgroundColor: "#FFFFFF" }
          }
        }
      ],
      [
        "@react-native-google-signin/google-signin",
        {
          iosUrlScheme: profile.iosClientId.split('.').reverse().join('.')
        }
      ],
      [
        "expo-font",
        {
          fonts: [
            "./assets/fonts/Cafe24PROUP.ttf",
            "./assets/fonts/Pretendard-Black.ttf",
            "./assets/fonts/Pretendard-Bold.ttf",
            "./assets/fonts/Pretendard-ExtraBold.ttf",
            "./assets/fonts/Pretendard-ExtraLight.ttf",
            "./assets/fonts/Pretendard-Light.ttf",
            "./assets/fonts/Pretendard-Medium.ttf",
            "./assets/fonts/Pretendard-Regular.ttf",
            "./assets/fonts/Pretendard-SemiBold.ttf",
            "./assets/fonts/Pretendard-Thin.ttf"
          ]
        }
      ],
      [
        "@sentry/react-native/expo",
        {
          "url": "https://sentry.io/",
          "project": "runtaeho",
          "organization": "runtaeho-i9"
        }
      ]
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true
    },
    extra: {
      // 앱에서 접근 가능한 환경변수
      env: ENV,
      local,
      apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL,
      googleIosClientId: profile.iosClientId,
      googleServerClientId: process.env.EXPO_PUBLIC_GOOGLE_SERVER_CLIENT_ID,
      googleAndroidClientId: profile.androidClientId,
      enableDebug: process.env.EXPO_PUBLIC_ENABLE_DEBUG === 'true',
      enableLogging: process.env.EXPO_PUBLIC_ENABLE_LOGGING === 'true',
      eas: {
        projectId: "daaffe2d-52cf-427d-ad87-2b05cde55f58"
      }
    }
  }
};
