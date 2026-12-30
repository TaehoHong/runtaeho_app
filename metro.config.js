const { getSentryExpoConfig } = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);

// Expo's virtual env can override the selected develop profile with .env.development.
if (process.env.RUNTAEHO_LOCAL === "1" && process.env.EXPO_PUBLIC_UI_QA === "1") {
  config.resolver.blockList.push(/(?:^|[\\/])\.env(?:\.[^\\/]*)?$/);
}

module.exports = config;
