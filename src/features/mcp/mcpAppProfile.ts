import Constants from 'expo-constants';
import { Platform } from 'react-native';

export function getMcpPairingScheme(): 'app' | 'runtaeho-dev' | null {
  const config = Constants.expoConfig;
  const environment = config?.extra?.env;
  if (environment === 'production' && config?.scheme === 'app') return 'app';
  if (
    (environment === 'development' || environment === 'local') &&
    config?.scheme === 'runtaeho-dev'
  ) {
    return 'runtaeho-dev';
  }
  return null;
}

export function canResumeMcpInstall(): boolean {
  return Platform.OS === 'android' && getMcpPairingScheme() === 'app';
}
